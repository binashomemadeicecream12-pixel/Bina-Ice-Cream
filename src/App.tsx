import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  ActiveTab,
  ExtractPOResponse,
  POMetadata,
  POUDRow,
  PORYRow,
  SpreadsheetInfo,
} from './types';
import { createInitialPOUDRows } from './data/catalog';
import {
  computeBatchAndDates,
  isoToYYMMDD,
  parseFullBatchString,
} from './lib/batchDate';
import { COPY } from './lib/i18n';
import {
  createSheetTab,
  fetchSpreadsheetMetadata,
  parsePOUDFromSheetValues,
  readSheetValues,
  syncPOUDAndPORYToSheets,
  validateAppsScriptUrl,
} from './lib/googleSheets';
import { PhotoScannerView, QueuedPhoto } from './components/PhotoScannerView';
import { POUDSheetView } from './components/POUDSheetView';
import { PORYReadyView } from './components/PORYReadyView';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { SyncConfirmModal } from './components/SyncConfirmModal';

const STORAGE_SCRIPT_URL_KEY = 'bina_po_apps_script_url';
const AUTO_PULL_INTERVAL_MS = 15000;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function fileToCompressedBase64(
  file: File
): Promise<{ data: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image canvas.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const base64 = dataUrl.split(',')[1] ?? '';
      resolve({ data: base64, mimeType: 'image/jpeg' });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const base64 = result.split(',')[1] ?? '';
        resolve({ data: base64, mimeType: file.type || 'image/jpeg' });
      };
      reader.onerror = () => reject(new Error('Failed to read photo file.'));
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
}

export default function App() {
  const copy = COPY;

  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');

  const initialDate = useMemo(() => todayIso(), []);
  const initialDateCode = useMemo(() => isoToYYMMDD(initialDate), [initialDate]);

  const [meta, setMeta] = useState<POMetadata>({
    poNumber: `PO-${initialDateCode}`,
    poDate: initialDate,
    outletName: '',
    notes: '',
    defaultDateCode: initialDateCode,
    defaultMilkTank: '3',
    shelfLifeDays: 45,
  });

  const [poudRows, setPoudRows] = useState<POUDRow[]>(() =>
    createInitialPOUDRows(true, initialDateCode, '3', 45)
  );

  // Photo scanner state
  const [photos, setPhotos] = useState<QueuedPhoto[]>([]);
  const [extractionMode, setExtractionMode] = useState<'direct_po' | 'stock_par'>('direct_po');
  const [applyStrategy, setApplyStrategy] = useState<'merge' | 'replace'>('replace');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [lastScanResult, setLastScanResult] = useState<{
    summary: string;
    matchedCount: number;
    unmatchedCount: number;
    documentType?: string | null;
  } | null>(null);

  // Free 2-Way Google Sheets Sync via Apps Script Web App URL (zero Google Cloud / OAuth needed)
  const [scriptUrlInput, setScriptUrlInput] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SCRIPT_URL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [connectedScriptUrl, setConnectedScriptUrl] = useState<string | null>(null);
  const [spreadsheetInfo, setSpreadsheetInfo] = useState<SpreadsheetInfo | null>(null);
  const [poudTabName, setPoudTabName] = useState('');
  const [poryTabName, setPoryTabName] = useState('');
  const [autoPullEnabled, setAutoPullEnabled] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastPullTime, setLastPullTime] = useState<string | null>(null);
  const lastSheetFingerprintRef = useRef<string>('');
  const didAutoConnectRef = useRef(false);

  const [isLoadingTabs, setIsLoadingTabs] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isCreatingTab, setIsCreatingTab] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Automatically derived PO RY rows from PO UD whenever PO UD changes
  const poryRows = useMemo<PORYRow[]>(() => {
    return poudRows
      .filter((r) => r.orderQty > 0)
      .map((r, idx) => ({
        srNo: idx + 1,
        id: r.id,
        sizeCategory: r.sizeCategory,
        displayName: r.displayName,
        skuName: r.skuName,
        orderQty: r.orderQty,
        batchCode: r.batchCode,
        dateCode: r.dateCode,
        milkTank: r.milkTank,
        batchNumber: r.batchNumber,
        mfgDate: r.mfgDate,
        expiryDate: r.expiryDate,
        stockQty: r.stockQty,
      }));
  }, [poudRows]);

  const totals = useMemo(() => {
    let units600 = 0;
    let units125 = 0;
    let unitsExtras = 0;
    for (const r of poryRows) {
      if (r.sizeCategory === '600 ML') units600 += r.orderQty;
      else if (r.sizeCategory === '125 ML') units125 += r.orderQty;
      else unitsExtras += r.orderQty;
    }
    return {
      skus: poryRows.length,
      units600,
      units125,
      unitsExtras,
      grandTotal: units600 + units125 + unitsExtras,
    };
  }, [poryRows]);

  // Core Sheet -> App Pull function (rebuilds PO UD in the exact row order of Google Sheets)
  const pullSheetData = useCallback(
    async (
      targetScriptUrl: string,
      targetTabName: string,
      options?: { silent?: boolean }
    ) => {
      if (!options?.silent) {
        setIsImporting(true);
        setSheetError(null);
      }

      try {
        const values = await readSheetValues(targetScriptUrl, targetTabName);
        const parsed = parsePOUDFromSheetValues(values, meta.shelfLifeDays);

        const nowLabel = new Date().toLocaleTimeString('en-IN');
        setLastPullTime(nowLabel);

        // If silent auto-poll and nothing changed in the sheet, skip state update to avoid flicker
        if (options?.silent && parsed.fingerprint === lastSheetFingerprintRef.current) {
          return;
        }

        if (parsed.rows.length > 0) {
          lastSheetFingerprintRef.current = parsed.fingerprint;
          setPoudRows(parsed.rows);
          if (Object.keys(parsed.metaPatch).length > 0) {
            setMeta((prev) => ({ ...prev, ...parsed.metaPatch }));
          }
          setHasUnsavedChanges(false);
          if (!options?.silent) {
            setLastSyncMessage(
              `Pulled ${parsed.rows.length} rows in exact sheet order from "${targetTabName}" at ${nowLabel}.`
            );
          }
        } else if (!options?.silent) {
          setLastSyncMessage(
            `Connected to "${targetTabName}". Tab is currently empty — push your PO UD data to initialize it.`
          );
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to read from Google Sheet.';
        if (!options?.silent) {
          setSheetError(message);
        }
      } finally {
        if (!options?.silent) {
          setIsImporting(false);
        }
      }
    },
    [meta.shelfLifeDays]
  );

  const connectWithScriptUrl = useCallback(
    async (rawUrl: string, options?: { silent?: boolean }) => {
      const validUrl = validateAppsScriptUrl(rawUrl);
      if (!validUrl) {
        if (!options?.silent) {
          setSheetError(
            'Please paste a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).'
          );
        }
        return;
      }

      setIsLoadingTabs(true);
      if (!options?.silent) {
        setSheetError(null);
        setLastSyncMessage(null);
      }

      try {
        const info = await fetchSpreadsheetMetadata(validUrl);
        setConnectedScriptUrl(validUrl);
        setSpreadsheetInfo(info);

        const compact = (s: string) => s.replace(/\s+/g, '').toLowerCase();
        const foundPoud = info.sheetNames.find(
          (n) => compact(n) === 'poud' || compact(n).includes('poud')
        );
        const foundPory = info.sheetNames.find(
          (n) => compact(n) === 'pory' || compact(n).includes('pory')
        );

        const selectedPoud = foundPoud ?? info.sheetNames[0] ?? '';
        const selectedPory = foundPory ?? info.sheetNames[1] ?? info.sheetNames[0] ?? '';

        setPoudTabName(selectedPoud);
        setPoryTabName(selectedPory);

        if (selectedPoud) {
          await pullSheetData(validUrl, selectedPoud, options);
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Could not connect to Google Apps Script.';
        if (!options?.silent) {
          setSheetError(message);
        }
      } finally {
        setIsLoadingTabs(false);
      }
    },
    [pullSheetData]
  );

  // Auto-connect on load if the user already saved a valid Apps Script Web App URL
  useEffect(() => {
    if (didAutoConnectRef.current) return;
    didAutoConnectRef.current = true;
    const valid = validateAppsScriptUrl(scriptUrlInput);
    if (valid) {
      connectWithScriptUrl(valid, { silent: true });
    }
  }, [scriptUrlInput, connectWithScriptUrl]);

  // Live 15-second Auto-Refresh from Google Sheets (Sheet -> Panel)
  // Pauses cleanly when user has unsaved local edits so local work is never overwritten.
  useEffect(() => {
    if (
      !autoPullEnabled ||
      !connectedScriptUrl ||
      !spreadsheetInfo ||
      !poudTabName ||
      hasUnsavedChanges ||
      isSyncing ||
      isImporting
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      pullSheetData(connectedScriptUrl, poudTabName, { silent: true });
    }, AUTO_PULL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [
    autoPullEnabled,
    connectedScriptUrl,
    spreadsheetInfo,
    poudTabName,
    hasUnsavedChanges,
    isSyncing,
    isImporting,
    pullSheetData,
  ]);

  // Update metadata; if shelfLifeDays changes, recalculate expiry dates across all rows live
  const handleChangeMeta = (patch: Partial<POMetadata>) => {
    setHasUnsavedChanges(true);
    setMeta((prev) => {
      const next = { ...prev, ...patch };
      if (
        typeof patch.shelfLifeDays === 'number' &&
        patch.shelfLifeDays !== prev.shelfLifeDays
      ) {
        setPoudRows((rows) =>
          rows.map((row) => {
            if (!row.dateCode) return row;
            const calc = computeBatchAndDates({
              batchCode: row.batchCode,
              dateCode: row.dateCode,
              milkTank: row.milkTank,
              shelfLifeDays: next.shelfLifeDays,
            });
            return {
              ...row,
              batchNumber: calc.batchNumber || row.batchNumber,
              mfgDate: calc.mfgDate,
              expiryDate: calc.expiryDate,
            };
          })
        );
      }
      return next;
    });
  };

  // ── Photo Queue Handlers ──
  const handleAddPhotos = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) return;

    const queued: QueuedPhoto[] = incoming.slice(0, 6 - photos.length).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
    }));

    setPhotos((prev) => [...prev, ...queued]);
    setExtractError(null);
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleClearPhotos = () => {
    for (const p of photos) {
      URL.revokeObjectURL(p.previewUrl);
    }
    setPhotos([]);
    setExtractError(null);
  };

  // ── Gemini Vision Extraction Handler ──
  const handleRunExtraction = async (): Promise<ExtractPOResponse | null> => {
    if (photos.length === 0) return null;
    setIsExtracting(true);
    setExtractError(null);

    try {
      const encodedImages = await Promise.all(
        photos.map((p) => fileToCompressedBase64(p.file))
      );

      const catalogPayload = poudRows.map((r) => ({
        id: r.id,
        sizeCategory: r.sizeCategory,
        displayName: r.displayName,
        skuName: r.skuName,
        batchCode: r.batchCode,
        parLevel: r.parLevel,
      }));

      const res = await fetch('/api/extract-po', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: encodedImages,
          catalog: catalogPayload,
          mode: extractionMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Extraction failed (${res.status})`);
      }

      const extracted = data as ExtractPOResponse;

      const nextDate = extracted.poMeta?.poDate || meta.poDate;
      const nextDefaultDateCode = extracted.poMeta?.poDate
        ? isoToYYMMDD(extracted.poMeta.poDate)
        : meta.defaultDateCode;

      setMeta((prev) => ({
        ...prev,
        poNumber: extracted.poMeta?.poNumber || prev.poNumber,
        poDate: nextDate,
        outletName: extracted.poMeta?.outletName || prev.outletName,
        notes: extracted.poMeta?.notes || prev.notes,
        defaultDateCode: nextDefaultDateCode,
      }));

      let matchedCount = 0;
      let unmatchedCount = 0;

      setPoudRows((prevRows) => {
        const baseRows: POUDRow[] =
          applyStrategy === 'replace'
            ? prevRows
                .filter((r) => !r.id.startsWith('custom-'))
                .map((r) => ({
                  ...r,
                  stockQty: null,
                  orderQty: 0,
                  dateCode: '',
                  milkTank: '',
                  batchNumber: '',
                  mfgDate: '',
                  expiryDate: '',
                  source: r.source === 'sheet' ? 'sheet' : 'catalog',
                  confidence: undefined,
                  photoNote: undefined,
                }))
            : prevRows.map((r) => ({ ...r }));

        const customAdditions: POUDRow[] = [];

        for (const item of extracted.items) {
          const parsedFromBatch = item.batchNumber
            ? parseFullBatchString(item.batchNumber)
            : {};

          const existingIdx = item.matchedId
            ? baseRows.findIndex((r) => r.id === item.matchedId)
            : -1;

          if (existingIdx >= 0) {
            matchedCount += 1;
            const target = baseRows[existingIdx];

            let computedOrder = item.orderQty;
            if (
              extractionMode === 'stock_par' &&
              computedOrder === null &&
              item.stockQty !== null
            ) {
              computedOrder = Math.max(0, target.parLevel - item.stockQty);
            }
            const finalOrderQty = Math.max(
              0,
              computedOrder ?? (applyStrategy === 'merge' ? target.orderQty : 0)
            );

            const finalCode =
              item.batchCode || parsedFromBatch.batchCode || target.batchCode;
            const finalDateCode =
              item.dateCode ||
              parsedFromBatch.dateCode ||
              (finalOrderQty > 0 ? nextDefaultDateCode : '');
            const finalMilkTank =
              item.milkTank ||
              parsedFromBatch.milkTank ||
              (finalOrderQty > 0 ? meta.defaultMilkTank : '');

            const calc = computeBatchAndDates({
              batchCode: finalCode,
              dateCode: finalDateCode,
              milkTank: finalMilkTank,
              shelfLifeDays: meta.shelfLifeDays,
            });

            baseRows[existingIdx] = {
              ...target,
              stockQty: item.stockQty !== null ? item.stockQty : target.stockQty,
              orderQty: finalOrderQty,
              batchCode: finalCode,
              dateCode: calc.dateCode,
              milkTank: finalMilkTank,
              batchNumber: calc.batchNumber || item.batchNumber || '',
              mfgDate: calc.mfgDate,
              expiryDate: calc.expiryDate,
              source: 'photo',
              confidence: item.confidence,
              photoNote: item.note || undefined,
            };
          } else {
            unmatchedCount += 1;
            const fallbackOrder = Math.max(0, item.orderQty ?? 0);
            const code =
              item.batchCode ||
              parsedFromBatch.batchCode ||
              item.rawName
                .replace(/[^a-zA-Z]/g, '')
                .slice(0, 3)
                .toUpperCase() ||
              'NEW';
            const sizeSuffix =
              item.sizeCategory === '600 ML'
                ? '(500ML)'
                : item.sizeCategory === '125 ML'
                  ? '(100ML)'
                  : '';

            const finalDateCode =
              item.dateCode ||
              parsedFromBatch.dateCode ||
              (fallbackOrder > 0 ? nextDefaultDateCode : '');
            const finalMilkTank =
              item.milkTank ||
              parsedFromBatch.milkTank ||
              (fallbackOrder > 0 ? meta.defaultMilkTank : '');

            const calc = computeBatchAndDates({
              batchCode: code,
              dateCode: finalDateCode,
              milkTank: finalMilkTank,
              shelfLifeDays: meta.shelfLifeDays,
            });

            customAdditions.push({
              id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              sizeCategory: item.sizeCategory,
              displayName: item.rawName,
              skuName: sizeSuffix
                ? `#_# ${item.rawName} ${sizeSuffix} - Bina`
                : `#_# ${item.rawName} - Bina`,
              batchCode: code,
              parLevel: item.sizeCategory === '600 ML' ? 4 : 12,
              stockQty: item.stockQty,
              orderQty: fallbackOrder,
              dateCode: calc.dateCode,
              milkTank: finalMilkTank,
              batchNumber: calc.batchNumber || item.batchNumber || '',
              mfgDate: calc.mfgDate,
              expiryDate: calc.expiryDate,
              source: 'photo',
              confidence: item.confidence,
              photoNote: item.note || 'Custom item detected from photo',
            });
          }
        }

        return [...baseRows, ...customAdditions];
      });

      setHasUnsavedChanges(true);
      setLastScanResult({
        summary:
          extracted.summary ||
          `Extracted ${extracted.items.length} line items from your PO photo.`,
        matchedCount,
        unmatchedCount,
        documentType: extracted.poMeta?.documentType,
      });

      return extracted;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to read PO photo.';
      setExtractError(message);
      return null;
    } finally {
      setIsExtracting(false);
    }
  };

  // ── PO UD Row Manipulation Handlers (including Up/Down Reordering) ──
  const handleUpdateRow = (id: string, patch: Partial<POUDRow>) => {
    setHasUnsavedChanges(true);
    setPoudRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleMoveRow = (id: string, direction: 'up' | 'down') => {
    setHasUnsavedChanges(true);
    setPoudRows((prev) => {
      const idx = prev.findIndex((r) => r.id === id);
      if (idx < 0) return prev;
      const targetCategory = prev[idx].sizeCategory;

      let swapIdx = -1;
      if (direction === 'up') {
        for (let i = idx - 1; i >= 0; i--) {
          if (prev[i].sizeCategory === targetCategory) {
            swapIdx = i;
            break;
          }
        }
      } else {
        for (let i = idx + 1; i < prev.length; i++) {
          if (prev[i].sizeCategory === targetCategory) {
            swapIdx = i;
            break;
          }
        }
      }

      if (swapIdx < 0) return prev;
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[swapIdx];
      next[swapIdx] = temp;
      return next;
    });
  };

  const handleAddCustomRow = (row: Omit<POUDRow, 'id' | 'source'>) => {
    setHasUnsavedChanges(true);
    const newRow: POUDRow = {
      ...row,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source: 'manual',
    };
    setPoudRows((prev) => [...prev, newRow]);
  };

  const handleDeleteRow = (id: string) => {
    setHasUnsavedChanges(true);
    setPoudRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleApplyDefaultDateAndTank = () => {
    const dateCode = meta.defaultDateCode.trim();
    const milkTank = meta.defaultMilkTank.trim();
    if (!dateCode) return;

    setHasUnsavedChanges(true);
    setPoudRows((prev) =>
      prev.map((row) => {
        if (row.orderQty <= 0) return row;
        const tankToUse = row.milkTank || milkTank;
        const calc = computeBatchAndDates({
          batchCode: row.batchCode,
          dateCode,
          milkTank: tankToUse,
          shelfLifeDays: meta.shelfLifeDays,
        });
        return {
          ...row,
          dateCode: calc.dateCode,
          milkTank: tankToUse,
          batchNumber: calc.batchNumber,
          mfgDate: calc.mfgDate,
          expiryDate: calc.expiryDate,
        };
      })
    );
  };

  const handleRecalcFromPar = () => {
    setHasUnsavedChanges(true);
    setPoudRows((prev) =>
      prev.map((row) => {
        if (row.stockQty === null) return row;
        const needed = Math.max(0, row.parLevel - row.stockQty);
        const dateCode = row.dateCode || (needed > 0 ? meta.defaultDateCode : '');
        const milkTank = row.milkTank || (needed > 0 ? meta.defaultMilkTank : '');
        const calc = computeBatchAndDates({
          batchCode: row.batchCode,
          dateCode,
          milkTank,
          shelfLifeDays: meta.shelfLifeDays,
        });
        return {
          ...row,
          orderQty: needed,
          dateCode: needed > 0 ? calc.dateCode : '',
          milkTank: needed > 0 ? milkTank : '',
          batchNumber: needed > 0 ? calc.batchNumber : '',
          mfgDate: needed > 0 ? calc.mfgDate : '',
          expiryDate: needed > 0 ? calc.expiryDate : '',
          source: 'manual',
        };
      })
    );
  };

  const handleLoadSampleData = () => {
    setHasUnsavedChanges(true);
    setPoudRows(
      createInitialPOUDRows(
        true,
        meta.defaultDateCode,
        meta.defaultMilkTank,
        meta.shelfLifeDays
      )
    );
    setLastScanResult(null);
  };

  const handleResetAllQty = () => {
    setHasUnsavedChanges(true);
    setPoudRows((prev) =>
      prev.map((r) => ({
        ...r,
        stockQty: null,
        orderQty: 0,
        dateCode: '',
        milkTank: '',
        batchNumber: '',
        mfgDate: '',
        expiryDate: '',
      }))
    );
    setLastScanResult(null);
  };

  // ── Free Apps Script 2-Way Sync Handlers ──
  const handleChangeScriptUrl = (val: string) => {
    setScriptUrlInput(val);
    try {
      localStorage.setItem(STORAGE_SCRIPT_URL_KEY, val);
    } catch {
      // ignore storage errors
    }
  };

  const handleDisconnect = () => {
    setConnectedScriptUrl(null);
    setSpreadsheetInfo(null);
    setPoudTabName('');
    setPoryTabName('');
    setLastSyncMessage(null);
    setLastPullTime(null);
    setSheetError(null);
  };

  const handleLoadSpreadsheetTabs = async () => {
    await connectWithScriptUrl(scriptUrlInput);
  };

  const handleCreateMissingTab = async (tabName: 'POUD' | 'PORY') => {
    if (!connectedScriptUrl || !spreadsheetInfo) return;

    const formattedName = tabName === 'POUD' ? 'PO UD' : 'PO RY';
    setIsCreatingTab(true);
    setSheetError(null);
    try {
      const updatedNames = await createSheetTab(connectedScriptUrl, formattedName);
      setSpreadsheetInfo((prev) =>
        prev ? { ...prev, sheetNames: updatedNames.length ? updatedNames : prev.sheetNames } : prev
      );
      if (tabName === 'POUD') setPoudTabName(formattedName);
      if (tabName === 'PORY') setPoryTabName(formattedName);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `Could not create ${formattedName} tab.`;
      setSheetError(message);
    } finally {
      setIsCreatingTab(false);
    }
  };

  const handleImportFromPOUD = async () => {
    if (!connectedScriptUrl || !poudTabName) return;
    await pullSheetData(connectedScriptUrl, poudTabName);
  };

  const handleTriggerSyncFlow = () => {
    if (!connectedScriptUrl || !spreadsheetInfo || !poudTabName || !poryTabName) {
      setActiveTab('sheets');
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmedSync = async () => {
    if (!connectedScriptUrl || !spreadsheetInfo || !poudTabName || !poryTabName) {
      setShowConfirmModal(false);
      return;
    }

    setIsSyncing(true);
    setSheetError(null);
    try {
      const result = await syncPOUDAndPORYToSheets({
        scriptUrl: connectedScriptUrl,
        poudTabName,
        poryTabName,
        poudRows,
        poryRows,
        meta,
      });

      const nowLabel = new Date().toLocaleTimeString('en-IN');
      setHasUnsavedChanges(false);
      setLastPullTime(nowLabel);
      lastSheetFingerprintRef.current = JSON.stringify(
        poudRows.map((r) => [
          r.sizeCategory,
          r.displayName,
          r.skuName,
          r.stockQty,
          r.orderQty,
          r.dateCode,
          r.milkTank,
          r.batchCode,
          r.batchNumber,
        ])
      );

      setLastSyncMessage(
        `Synced at ${nowLabel} — updated "${poudTabName}" (${result.poudRowCount} rows) and "${poryTabName}" (${poryRows.length} SKUs, ${totals.grandTotal} units).`
      );
      setShowConfirmModal(false);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to sync to Google Sheets.';
      setSheetError(message);
      setShowConfirmModal(false);
    } finally {
      setIsSyncing(false);
    }
  };

  const isSheetConnected = Boolean(connectedScriptUrl && spreadsheetInfo && poudTabName);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs no-print">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {copy.brandName}
          </button>

          <nav
            aria-label="Primary workspace navigation"
            className="hidden items-center gap-6 md:flex"
          >
            {(
              [
                { id: 'scan', label: copy.navScan },
                { id: 'poud', label: copy.navPoud },
                { id: 'pory', label: copy.navPory },
                { id: 'sheets', label: copy.navSheets },
              ] as const
            ).map((item) => {
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'text-[#1D4ED8]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isCurrent && (
                    <span className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-[#1D4ED8]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleTriggerSyncFlow}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              {copy.syncCta}
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Workspace Toolbar (English-only clean metadata + quick Sheet Refresh) */}
      <div className="border-b border-slate-200 bg-white no-print">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 md:hidden">
            {(
              [
                { id: 'scan', label: copy.navScan },
                { id: 'poud', label: copy.navPoud },
                { id: 'pory', label: copy.navPory },
                { id: 'sheets', label: copy.navSheets },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-medium text-slate-700">
              {meta.poNumber || 'AUTO-PO'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              PO RY {totals.skus} SKUs / {totals.grandTotal} units
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Expiry +{meta.shelfLifeDays}d
            </span>
            <span aria-hidden="true">·</span>
            {isSheetConnected && spreadsheetInfo ? (
              <span className="font-medium text-slate-700">
                Linked: {spreadsheetInfo.title}
                {hasUnsavedChanges
                  ? ' · Unsaved local changes'
                  : autoPullEnabled
                    ? ' · Auto-sync on'
                    : ''}
              </span>
            ) : (
              <span>Google Sheet not linked yet</span>
            )}
          </div>

          {isSheetConnected ? (
            <button
              type="button"
              onClick={handleImportFromPOUD}
              disabled={isImporting}
              className="inline-flex items-center gap-1.5 self-end rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 sm:self-auto whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3 w-3 text-slate-500 ${isImporting ? 'animate-spin' : ''}`} />
              <span>{isImporting ? 'Refreshing...' : 'Refresh from Sheet'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('sheets')}
              className="self-end text-xs font-medium text-[#1D4ED8] hover:underline sm:self-auto whitespace-nowrap shrink-0"
            >
              Link Google Sheet (Free)
            </button>
          )}
        </div>
      </div>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6">
        {activeTab === 'scan' && (
          <PhotoScannerView
            copy={copy}
            photos={photos}
            extractionMode={extractionMode}
            applyStrategy={applyStrategy}
            isExtracting={isExtracting}
            extractError={extractError}
            lastScanResult={lastScanResult}
            activePoryCount={totals.skus}
            totalUnits={totals.grandTotal}
            onAddPhotos={handleAddPhotos}
            onRemovePhoto={handleRemovePhoto}
            onClearPhotos={handleClearPhotos}
            onChangeMode={setExtractionMode}
            onChangeStrategy={setApplyStrategy}
            onRunExtraction={handleRunExtraction}
            onLoadSampleData={handleLoadSampleData}
            onResetAllQty={handleResetAllQty}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'poud' && (
          <POUDSheetView
            copy={copy}
            rows={poudRows}
            meta={meta}
            isSheetConnected={isSheetConnected}
            isImporting={isImporting}
            hasUnsavedChanges={hasUnsavedChanges}
            onChangeMeta={handleChangeMeta}
            onUpdateRow={handleUpdateRow}
            onMoveRow={handleMoveRow}
            onAddCustomRow={handleAddCustomRow}
            onDeleteRow={handleDeleteRow}
            onApplyDefaultDateAndTank={handleApplyDefaultDateAndTank}
            onRecalcFromPar={handleRecalcFromPar}
            onPullFromSheet={handleImportFromPOUD}
            onTriggerSheetSync={handleTriggerSyncFlow}
            onGoToPory={() => setActiveTab('pory')}
          />
        )}

        {activeTab === 'pory' && (
          <PORYReadyView
            copy={copy}
            poryRows={poryRows}
            meta={meta}
            totals={totals}
            onGoToScan={() => setActiveTab('scan')}
            onTriggerSheetSync={handleTriggerSyncFlow}
          />
        )}

        {activeTab === 'sheets' && (
          <GoogleSheetsPanel
            copy={copy}
            scriptUrlInput={scriptUrlInput}
            spreadsheetInfo={spreadsheetInfo}
            poudTabName={poudTabName}
            poryTabName={poryTabName}
            autoPullEnabled={autoPullEnabled}
            hasUnsavedChanges={hasUnsavedChanges}
            lastPullTime={lastPullTime}
            isLoadingTabs={isLoadingTabs}
            isImporting={isImporting}
            isCreatingTab={isCreatingTab}
            isSyncing={isSyncing}
            sheetError={sheetError}
            lastSyncMessage={lastSyncMessage}
            activePoryCount={totals.skus}
            totalUnits={totals.grandTotal}
            onChangeScriptUrl={handleChangeScriptUrl}
            onLoadSpreadsheetTabs={handleLoadSpreadsheetTabs}
            onDisconnect={handleDisconnect}
            onChangePoudTab={(nextTab) => {
              setPoudTabName(nextTab);
              if (connectedScriptUrl && nextTab) {
                pullSheetData(connectedScriptUrl, nextTab);
              }
            }}
            onChangePoryTab={setPoryTabName}
            onToggleAutoPull={setAutoPullEnabled}
            onCreateMissingTab={handleCreateMissingTab}
            onImportFromPOUD={handleImportFromPOUD}
            onRequestSyncConfirm={() => setShowConfirmModal(true)}
          />
        )}
      </main>

      {/* Explicit User Confirmation Modal Before Updating Google Sheets */}
      <SyncConfirmModal
        open={showConfirmModal}
        spreadsheetTitle={spreadsheetInfo?.title ?? ''}
        poudTabName={poudTabName}
        poryTabName={poryTabName}
        poudRowCount={poudRows.length}
        poryRowCount={poryRows.length}
        totalUnits={totals.grandTotal}
        isSyncing={isSyncing}
        copy={copy}
        onConfirm={handleConfirmedSync}
        onCancel={() => setShowConfirmModal(false)}
      />
    </div>
  );
}
