import { POMetadata, POUDRow, PORYRow, SizeCategory, SpreadsheetInfo } from '../types';
import { BINA_CATALOG } from '../data/catalog';
import { computeBatchAndDates, parseFullBatchString } from './batchDate';

/**
 * 100% Free Google Apps Script Bridge (paste once into Extensions -> Apps Script).
 * Requires ZERO Google Cloud Project, ZERO OAuth consent screen, and ZERO billing.
 */
export const APPS_SCRIPT_CODE = `function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'meta';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'meta') {
      var names = ss.getSheets().map(function(s) { return s.getName(); });
      return jsonOut({
        ok: true,
        spreadsheetId: ss.getId(),
        title: ss.getName(),
        sheetUrl: ss.getUrl(),
        sheetNames: names
      });
    }

    if (action === 'read') {
      var tabName = e.parameter.tab || '';
      var sheet = ss.getSheetByName(tabName);
      if (!sheet) {
        return jsonOut({ ok: false, error: 'Tab not found: ' + tabName });
      }
      var lastRow = Math.min(sheet.getLastRow(), 300);
      var lastCol = Math.min(Math.max(sheet.getLastColumn(), 1), 11);
      var values = lastRow > 0
        ? sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues()
        : [];
      return jsonOut({ ok: true, values: values });
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (body.action === 'createTab') {
      var title = String(body.tabName || '').trim();
      if (!title) return jsonOut({ ok: false, error: 'Missing tabName' });
      if (!ss.getSheetByName(title)) {
        ss.insertSheet(title);
      }
      var names = ss.getSheets().map(function(s) { return s.getName(); });
      return jsonOut({ ok: true, sheetNames: names });
    }

    if (body.action === 'sync') {
      var poudSheet = ss.getSheetByName(body.poudTab);
      var porySheet = ss.getSheetByName(body.poryTab);
      if (!poudSheet) return jsonOut({ ok: false, error: 'PO UD tab not found: ' + body.poudTab });
      if (!porySheet) return jsonOut({ ok: false, error: 'PO RY tab not found: ' + body.poryTab });

      writeGrid(poudSheet, body.poudValues || [], 10);
      writeGrid(porySheet, body.poryValues || [], 8);

      return jsonOut({
        ok: true,
        poudRowCount: (body.poudValues || []).length,
        poryRowCount: (body.poryValues || []).length
      });
    }

    return jsonOut({ ok: false, error: 'Unknown POST action' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function writeGrid(sheet, rows, colCount) {
  var clearRows = Math.max(sheet.getLastRow(), rows.length, 1);
  sheet.getRange(1, 1, Math.min(clearRows, 300), colCount).clearContent();
  if (!rows.length) return;
  var normalized = rows.map(function(r) {
    var out = [];
    for (var i = 0; i < colCount; i++) {
      out.push(r[i] !== undefined && r[i] !== null ? r[i] : '');
    }
    return out;
  });
  sheet.getRange(1, 1, normalized.length, colCount).setValues(normalized);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export function validateAppsScriptUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/') &&
      parsed.pathname.endsWith('/exec')
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

async function bridgeFetch<T>(body: {
  scriptUrl: string;
  method: 'GET' | 'POST';
  query?: Record<string, string>;
  payload?: Record<string, unknown>;
}): Promise<T> {
  const res = await fetch('/api/sheets-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Google Sheets bridge error (${res.status})`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return data as T;
}

export async function fetchSpreadsheetMetadata(
  scriptUrl: string
): Promise<SpreadsheetInfo> {
  const data = await bridgeFetch<{
    spreadsheetId?: string;
    title?: string;
    sheetUrl?: string;
    sheetNames?: string[];
  }>({
    scriptUrl,
    method: 'GET',
    query: { action: 'meta' },
  });

  return {
    spreadsheetId: data.spreadsheetId || 'linked-sheet',
    title: data.title || 'Linked Google Sheet',
    sheetUrl: data.sheetUrl,
    sheetNames: Array.isArray(data.sheetNames) ? data.sheetNames : [],
  };
}

export async function createSheetTab(
  scriptUrl: string,
  title: string
): Promise<string[]> {
  const data = await bridgeFetch<{ sheetNames?: string[] }>({
    scriptUrl,
    method: 'POST',
    payload: {
      action: 'createTab',
      tabName: title,
    },
  });
  return Array.isArray(data.sheetNames) ? data.sheetNames : [];
}

export async function readSheetValues(
  scriptUrl: string,
  sheetName: string
): Promise<string[][]> {
  const data = await bridgeFetch<{ values?: string[][] }>({
    scriptUrl,
    method: 'GET',
    query: {
      action: 'read',
      tab: sheetName,
    },
  });
  return Array.isArray(data.values) ? data.values : [];
}

function padRow(row: (string | number)[], width: number): (string | number)[] {
  const out = row.slice(0, width);
  while (out.length < width) {
    out.push('');
  }
  return out;
}

/**
 * Builds the exact PO UD grid preserving the app's current row order (10 columns A–J):
 * Col A: Item Name | Col B: Bina SKU Name | Col C: Stock | Col D: PO Qty |
 * Col E: Date (YYMMDD) | Col F: MILK TANK | Col G: Batch Code |
 * Col H: BATCH NO | Col I: MFG DATE | Col J: Expiry Date
 */
function buildPOUDGrid(rows: POUDRow[], meta: POMetadata): (string | number)[][] {
  const W = 10;
  const grid: (string | number)[][] = [
    padRow(
      [
        'PO Number',
        meta.poNumber || '-',
        'PO Date',
        meta.poDate || '-',
        'Outlet / Party',
        meta.outletName || '-',
        'Batch Code',
        `Expiry +${meta.shelfLifeDays}d`,
        'Updated At',
        new Date().toLocaleString('en-IN'),
      ],
      W
    ),
    padRow([], W),
    padRow(['ITEMS NAME :- 600 ML'], W),
    padRow(
      [
        'ITEMS NAME :- 600 ML',
        'Bina SKU Name',
        'Stock',
        'PO Qty',
        'Date',
        'MILK TANK',
        'Batch Code',
        'BATCH NO',
        'MFG DATE',
        'Expiry Date',
      ],
      W
    ),
  ];

  const pushRows = (subset: POUDRow[]) => {
    for (const r of subset) {
      grid.push(
        padRow(
          [
            r.displayName,
            r.skuName,
            r.stockQty ?? '',
            r.orderQty,
            r.dateCode || '',
            r.milkTank || '',
            r.batchCode,
            r.batchNumber || '',
            r.mfgDate || '',
            r.expiryDate || '',
          ],
          W
        )
      );
    }
  };

  pushRows(rows.filter((r) => r.sizeCategory === '600 ML'));

  grid.push(padRow([], W));
  grid.push(padRow(['ITEMS NAME :- 125 ML'], W));
  grid.push(
    padRow(
      [
        'ITEMS NAME :- 125 ML',
        'Bina SKU Name',
        'Stock',
        'PO Qty',
        'Date',
        'MILK TANK',
        'Batch Code',
        'BATCH NO',
        'MFG DATE',
        'Expiry Date',
      ],
      W
    )
  );
  pushRows(rows.filter((r) => r.sizeCategory === '125 ML'));

  const extrasToWrite = rows.filter(
    (r) =>
      r.sizeCategory === 'Extras' &&
      (r.orderQty > 0 || r.source === 'sheet' || r.source === 'manual')
  );
  if (extrasToWrite.length > 0) {
    grid.push(padRow([], W));
    grid.push(
      padRow(
        [
          'OTHER MASTER SKUs & EXTRAS',
          'Bina SKU Name',
          'Stock',
          'PO Qty',
          'Date',
          'MILK TANK',
          'Batch Code',
          'BATCH NO',
          'MFG DATE',
          'Expiry Date',
        ],
        W
      )
    );
    pushRows(extrasToWrite);
  }

  return grid;
}

/**
 * Matches Bina's exact PO RY sheet layout (8 columns A–H):
 * A: Item Name | B: qty | C: CODE | D: Date | E: MILK TANK | F: BATCH NO | G: MFG DATE | H: Expiry Date
 */
function buildPORYGrid(poryRows: PORYRow[], meta: POMetadata): (string | number)[][] {
  const W = 8;
  const totalQty = poryRows.reduce((sum, r) => sum + r.orderQty, 0);
  const grid: (string | number)[][] = [
    padRow(
      [
        `PO: ${meta.poNumber || 'AUTO-PO'}`,
        totalQty,
        meta.outletName || '',
        meta.defaultDateCode || '',
        meta.defaultMilkTank || '',
        `${poryRows.length} SKUs`,
        meta.poDate || '',
        `+${meta.shelfLifeDays} Days`,
      ],
      W
    ),
    padRow([], W),
    padRow(
      ['Item Name', 'qty', 'CODE', 'Date', 'MILK TANK', 'BATCH NO', 'MFG DATE', 'Expiry Date'],
      W
    ),
  ];

  for (const r of poryRows) {
    grid.push(
      padRow(
        [
          r.skuName,
          r.orderQty,
          r.batchCode,
          r.dateCode || '',
          r.milkTank || '',
          r.batchNumber || '',
          r.mfgDate || '',
          r.expiryDate || '',
        ],
        W
      )
    );
  }

  return grid;
}

export async function syncPOUDAndPORYToSheets(params: {
  scriptUrl: string;
  poudTabName: string;
  poryTabName: string;
  poudRows: POUDRow[];
  poryRows: PORYRow[];
  meta: POMetadata;
}): Promise<{ poudRowCount: number; poryRowCount: number }> {
  const { scriptUrl, poudTabName, poryTabName, poudRows, poryRows, meta } = params;

  const poudValues = buildPOUDGrid(poudRows, meta);
  const poryValues = buildPORYGrid(poryRows, meta);

  const result = await bridgeFetch<{ poudRowCount?: number; poryRowCount?: number }>({
    scriptUrl,
    method: 'POST',
    payload: {
      action: 'sync',
      poudTab: poudTabName,
      poryTab: poryTabName,
      poudValues,
      poryValues,
    },
  });

  return {
    poudRowCount: result.poudRowCount ?? poudValues.length,
    poryRowCount: result.poryRowCount ?? poryValues.length,
  };
}

/**
 * Sheet-First Dynamic Parser (2-Way Sync: Google Sheet -> App).
 * Builds the POUDRow[] array in the EXACT top-to-bottom row order present in the user's Google Sheet.
 * Reordering flavors up/down, renaming flavors, adding new flavors, or removing flavors in Google Sheets
 * is immediately mirrored in the app!
 */
export function parsePOUDFromSheetValues(
  sheetValues: string[][],
  shelfLifeDays = 45
): {
  rows: POUDRow[];
  metaPatch: Partial<POMetadata>;
  fingerprint: string;
} {
  const parsedRows: POUDRow[] = [];
  const metaPatch: Partial<POMetadata> = {};
  let currentSection: SizeCategory = '600 ML';

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/#_#/g, '')
      .replace(/[^a-z0-9]/g, '');

  const isPoryLayout = sheetValues.some(
    (r) =>
      (r[0] ?? '').trim().toLowerCase() === 'item name' &&
      (r[2] ?? '').trim().toLowerCase() === 'code'
  );

  const usedIds = new Set<string>();

  const makeUniqueId = (baseId: string) => {
    let candidate = baseId;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(candidate);
    return candidate;
  };

  const findCatalogHint = (col0: string, col1: string, section: SizeCategory) => {
    const n0 = normalize(col0);
    const n1 = normalize(col1);
    return BINA_CATALOG.find((c) => {
      if (n1 && normalize(c.skuName) === n1) return true;
      if (normalize(c.skuName) === n0) return true;
      if (c.sizeCategory === section && normalize(c.displayName) === n0) return true;
      return false;
    });
  };

  for (let rowIndex = 0; rowIndex < sheetValues.length; rowIndex++) {
    const row = sheetValues[rowIndex];
    if (!row || row.length === 0) continue;

    const col0 = (row[0] ?? '').trim();
    const col1 = (row[1] ?? '').trim();
    const upper0 = col0.toUpperCase();

    if (upper0 === 'PO NUMBER') {
      if (col1 && col1 !== '-') metaPatch.poNumber = col1;
      const maybeDate = (row[3] ?? '').trim();
      if (maybeDate && maybeDate !== '-') metaPatch.poDate = maybeDate;
      const maybeOutlet = (row[5] ?? '').trim();
      if (maybeOutlet && maybeOutlet !== '-') metaPatch.outletName = maybeOutlet;
      continue;
    }

    if (upper0.includes('ITEMS NAME') && (upper0.includes('600') || upper0.includes('500'))) {
      currentSection = '600 ML';
      continue;
    }
    if (upper0.includes('ITEMS NAME') && (upper0.includes('125') || upper0.includes('100'))) {
      currentSection = '125 ML';
      continue;
    }
    if (
      upper0.includes('OTHER MASTER') ||
      upper0.includes('CONES & EXTRAS') ||
      upper0 === 'EXTRAS'
    ) {
      currentSection = 'Extras';
      continue;
    }

    if (
      !col0 ||
      col0.startsWith('#REF') ||
      col0.startsWith('#N/A') ||
      upper0 === 'ITEM NAME' ||
      upper0 === 'SR. NO.' ||
      upper0.startsWith('PO:') ||
      upper0.startsWith('ITEMS NAME')
    ) {
      continue;
    }

    if (isPoryLayout) {
      const skuName = col0;
      const qtyRaw = (row[1] ?? '').trim();
      const codeRaw = (row[2] ?? '').trim();
      const dateRaw = (row[3] ?? '').trim();
      const tankRaw = (row[4] ?? '').trim();
      const batchRaw = (row[5] ?? '').trim();

      const detectedSize: SizeCategory = /500\s*ml|600\s*ml/i.test(skuName)
        ? '600 ML'
        : /100\s*ml|125\s*ml|waffle/i.test(skuName)
          ? '125 ML'
          : 'Extras';

      const hint = findCatalogHint(skuName, skuName, detectedSize);
      const parsedOrder =
        qtyRaw !== '' && !Number.isNaN(Number(qtyRaw)) ? Math.max(0, Number(qtyRaw)) : 0;
      const parsedBatch = parseFullBatchString(batchRaw);
      const finalCode =
        (codeRaw && codeRaw !== '#N/A' ? codeRaw.toUpperCase() : null) ||
        parsedBatch.batchCode ||
        hint?.batchCode ||
        '';
      const finalDateCode = dateRaw || parsedBatch.dateCode || '';
      const finalTank = tankRaw || parsedBatch.milkTank || '';
      const calc = computeBatchAndDates({
        batchCode: finalCode,
        dateCode: finalDateCode,
        milkTank: finalTank,
        shelfLifeDays,
      });

      parsedRows.push({
        id: makeUniqueId(hint?.id ?? `sheet-${rowIndex}`),
        sizeCategory: detectedSize,
        displayName:
          hint?.displayName ??
          skuName.replace(/^#_#\s*/i, '').replace(/\s*-\s*Bina$/i, '').trim(),
        skuName,
        batchCode: finalCode,
        parLevel: hint?.parLevel ?? (detectedSize === '600 ML' ? 4 : 12),
        stockQty: null,
        orderQty: parsedOrder,
        dateCode: calc.dateCode,
        milkTank: finalTank,
        batchNumber: calc.batchNumber || batchRaw,
        mfgDate: calc.mfgDate,
        expiryDate: calc.expiryDate,
        source: 'sheet',
      });
    } else {
      const displayName = col0;
      const hint = findCatalogHint(col0, col1, currentSection);
      const skuName =
        col1 && !col1.startsWith('#N/A') && !col1.startsWith('#REF')
          ? col1
          : hint?.skuName ??
            (currentSection === '600 ML'
              ? `#_# ${displayName} (500ML) - Bina`
              : currentSection === '125 ML'
                ? `#_# ${displayName} (100ML) - Bina`
                : `#_# ${displayName} - Bina`);

      const stockRaw = (row[2] ?? '').trim();
      const orderRaw = (row[3] ?? '').trim();
      const colE = (row[4] ?? '').trim();
      const colF = (row[5] ?? '').trim();
      const colG = (row[6] ?? '').trim();
      const colH = (row[7] ?? '').trim();

      const parsedStock =
        stockRaw !== '' && !stockRaw.startsWith('#') && !Number.isNaN(Number(stockRaw))
          ? Math.max(0, Number(stockRaw))
          : null;
      const parsedOrder =
        orderRaw !== '' && !orderRaw.startsWith('#') && !Number.isNaN(Number(orderRaw))
          ? Math.max(0, Number(orderRaw))
          : 0;

      const parsedBatch = parseFullBatchString(colH || colE);
      const finalCode =
        (colG && !colG.startsWith('#') && /^[A-Za-z0-9]{1,8}$/.test(colG)
          ? colG.toUpperCase()
          : null) ||
        parsedBatch.batchCode ||
        hint?.batchCode ||
        '';
      const finalDateCode =
        (/^\d{6}$/.test(colE) ? colE : '') ||
        parsedBatch.dateCode ||
        '';
      const finalTank =
        (colF && !colF.startsWith('#') ? colF : '') ||
        parsedBatch.milkTank ||
        '';

      const calc = computeBatchAndDates({
        batchCode: finalCode,
        dateCode: finalDateCode,
        milkTank: finalTank,
        shelfLifeDays,
      });

      parsedRows.push({
        id: makeUniqueId(hint?.id ?? `sheet-${rowIndex}`),
        sizeCategory: currentSection,
        displayName,
        skuName,
        batchCode: finalCode,
        parLevel: hint?.parLevel ?? (currentSection === '600 ML' ? 4 : 12),
        stockQty: parsedStock,
        orderQty: parsedOrder,
        dateCode: calc.dateCode,
        milkTank: finalTank,
        batchNumber: calc.batchNumber || (colH && !colH.startsWith('#') ? colH : ''),
        mfgDate: calc.mfgDate,
        expiryDate: calc.expiryDate,
        source: 'sheet',
      });
    }
  }

  const fingerprint = JSON.stringify(
    parsedRows.map((r) => [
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

  return {
    rows: parsedRows,
    metaPatch,
    fingerprint,
  };
}
