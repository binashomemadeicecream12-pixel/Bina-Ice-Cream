import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Wand2,
  ArrowRight,
  Calculator,
  Trash2,
  Copy,
  Check,
  Download,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  CloudUpload,
} from 'lucide-react';
import { CopyDict } from '../lib/i18n';
import { POMetadata, POUDRow, SizeCategory } from '../types';
import { computeBatchAndDates, parseFullBatchString } from '../lib/batchDate';

interface POUDSheetViewProps {
  copy: CopyDict;
  rows: POUDRow[];
  meta: POMetadata;
  isSheetConnected: boolean;
  isImporting: boolean;
  hasUnsavedChanges: boolean;
  onChangeMeta: (patch: Partial<POMetadata>) => void;
  onUpdateRow: (id: string, patch: Partial<POUDRow>) => void;
  onMoveRow: (id: string, direction: 'up' | 'down') => void;
  onAddCustomRow: (row: Omit<POUDRow, 'id' | 'source'>) => void;
  onDeleteRow: (id: string) => void;
  onApplyDefaultDateAndTank: () => void;
  onRecalcFromPar: () => void;
  onPullFromSheet: () => void;
  onTriggerSheetSync: () => void;
  onGoToPory: () => void;
}

export function POUDSheetView({
  copy,
  rows,
  meta,
  isSheetConnected,
  isImporting,
  hasUnsavedChanges,
  onChangeMeta,
  onUpdateRow,
  onMoveRow,
  onAddCustomRow,
  onDeleteRow,
  onApplyDefaultDateAndTank,
  onRecalcFromPar,
  onPullFromSheet,
  onTriggerSheetSync,
  onGoToPory,
}: POUDSheetViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ordered' | 'photo'>('all');
  const [sizeFilter, setSizeFilter] = useState<'sheet' | 'all' | SizeCategory>('sheet');
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedPoud, setCopiedPoud] = useState(false);

  const [newName, setNewName] = useState('');
  const [newSize, setNewSize] = useState<SizeCategory>('600 ML');
  const [newBatchCode, setNewBatchCode] = useState('');
  const [newOrderQty, setNewOrderQty] = useState('1');
  const [newDateCode, setNewDateCode] = useState('');
  const [newMilkTank, setNewMilkTank] = useState('');

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter === 'ordered' && row.orderQty <= 0) return false;
      if (statusFilter === 'photo' && row.source !== 'photo') return false;

      if (sizeFilter === 'sheet') {
        if (
          row.sizeCategory === 'Extras' &&
          row.orderQty <= 0 &&
          row.source !== 'sheet' &&
          !q
        ) {
          return false;
        }
      } else if (sizeFilter !== 'all' && row.sizeCategory !== sizeFilter) {
        return false;
      }

      if (q) {
        const hay = `${row.displayName} ${row.skuName} ${row.batchCode} ${row.dateCode} ${row.batchNumber} ${row.mfgDate} ${row.expiryDate} ${row.sizeCategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, statusFilter, sizeFilter]);

  const groupedSections = useMemo(() => {
    const sections: Array<{
      key: SizeCategory;
      heading: string;
      items: POUDRow[];
      totalStock: number;
      totalOrder: number;
    }> = [
      {
        key: '600 ML',
        heading: 'ITEMS NAME :- 600 ML',
        items: [],
        totalStock: 0,
        totalOrder: 0,
      },
      {
        key: '125 ML',
        heading: 'ITEMS NAME :- 125 ML',
        items: [],
        totalStock: 0,
        totalOrder: 0,
      },
      {
        key: 'Extras',
        heading: 'OTHER MASTER SKUs & EXTRAS',
        items: [],
        totalStock: 0,
        totalOrder: 0,
      },
    ];

    for (const row of filteredRows) {
      const target = sections.find((s) => s.key === row.sizeCategory);
      if (target) {
        target.items.push(row);
        target.totalStock += row.stockQty ?? 0;
        target.totalOrder += row.orderQty;
      }
    }

    return sections.filter((s) => s.items.length > 0);
  }, [filteredRows]);

  const orderedCount = useMemo(
    () => rows.filter((r) => r.orderQty > 0).length,
    [rows]
  );
  const photoCount = useMemo(
    () => rows.filter((r) => r.source === 'photo').length,
    [rows]
  );

  const handleRowDateOrTankChange = (
    row: POUDRow,
    next: { batchCode?: string; dateCode?: string; milkTank?: string }
  ) => {
    const batchCode = (next.batchCode ?? row.batchCode).toUpperCase();
    const dateCode = next.dateCode ?? row.dateCode;
    const milkTank = next.milkTank ?? row.milkTank;
    const calc = computeBatchAndDates({
      batchCode,
      dateCode,
      milkTank,
      shelfLifeDays: meta.shelfLifeDays,
    });

    onUpdateRow(row.id, {
      batchCode,
      dateCode: calc.dateCode,
      milkTank,
      batchNumber: calc.batchNumber,
      mfgDate: calc.mfgDate,
      expiryDate: calc.expiryDate,
      source: 'manual',
    });
  };

  const handleRowBatchInput = (row: POUDRow, rawBatch: string) => {
    const parsed = parseFullBatchString(rawBatch);
    if (parsed.dateCode) {
      const finalCode = parsed.batchCode || row.batchCode;
      const finalTank = parsed.milkTank ?? row.milkTank;
      const calc = computeBatchAndDates({
        batchCode: finalCode,
        dateCode: parsed.dateCode,
        milkTank: finalTank,
        shelfLifeDays: meta.shelfLifeDays,
      });
      onUpdateRow(row.id, {
        batchCode: finalCode,
        dateCode: calc.dateCode,
        milkTank: finalTank,
        batchNumber: calc.batchNumber || rawBatch,
        mfgDate: calc.mfgDate,
        expiryDate: calc.expiryDate,
        source: 'manual',
      });
    } else {
      onUpdateRow(row.id, {
        batchNumber: rawBatch,
        source: 'manual',
      });
    }
  };

  const handleCreateCustomRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const cleanName = newName.trim();
    const sizeSuffix =
      newSize === '600 ML' ? '(500ML)' : newSize === '125 ML' ? '(100ML)' : '';
    const skuName = sizeSuffix
      ? `#_# ${cleanName} ${sizeSuffix} - Bina`
      : `#_# ${cleanName} - Bina`;
    const code = (newBatchCode.trim() || cleanName.slice(0, 3)).toUpperCase();
    const qty = Math.max(0, Number(newOrderQty) || 0);
    const dCode = newDateCode.trim() || (qty > 0 ? meta.defaultDateCode : '');
    const tank = newMilkTank.trim() || (qty > 0 ? meta.defaultMilkTank : '');
    const calc = computeBatchAndDates({
      batchCode: code,
      dateCode: dCode,
      milkTank: tank,
      shelfLifeDays: meta.shelfLifeDays,
    });

    onAddCustomRow({
      sizeCategory: newSize,
      displayName: cleanName,
      skuName,
      batchCode: code,
      parLevel: newSize === '600 ML' ? 4 : 12,
      stockQty: null,
      orderQty: qty,
      dateCode: calc.dateCode,
      milkTank: tank,
      batchNumber: calc.batchNumber,
      mfgDate: calc.mfgDate,
      expiryDate: calc.expiryDate,
    });

    setNewName('');
    setNewBatchCode('');
    setNewOrderQty('1');
    setNewDateCode('');
    setNewMilkTank('');
    setShowAddForm(false);
  };

  const buildExactPOUDExportRows = (): (string | number)[][] => {
    const out: (string | number)[][] = [];
    for (const sec of groupedSections) {
      out.push([
        sec.heading,
        'Bina SKU Name',
        'Stock',
        'PO Qty',
        'Date',
        'MILK TANK',
        'Batch Code',
        'BATCH NO',
        'MFG DATE',
        'Expiry Date',
      ]);
      for (const r of sec.items) {
        out.push([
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
        ]);
      }
      out.push([]);
    }
    return out;
  };

  const handleCopyPOUD = async () => {
    const tsv = buildExactPOUDExportRows()
      .map((row) => row.join('\t'))
      .join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedPoud(true);
    setTimeout(() => setCopiedPoud(false), 2000);
  };

  const handleDownloadPOUDCsv = () => {
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const csvContent =
      '\uFEFF' +
      buildExactPOUDExportRows()
        .map((r) => r.map(escapeCell).join(','))
        .join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PO_UD_${meta.poNumber || 'Bina_PO'}_${meta.defaultDateCode || 'today'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formulaPreview = useMemo(() => {
    return computeBatchAndDates({
      batchCode: 'DCS',
      dateCode: meta.defaultDateCode,
      milkTank: meta.defaultMilkTank,
      shelfLifeDays: meta.shelfLifeDays,
    });
  }, [meta.defaultDateCode, meta.defaultMilkTank, meta.shelfLifeDays]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {copy.poudTitle}
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">{copy.poudSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSheetConnected && (
            <button
              type="button"
              onClick={onPullFromSheet}
              disabled={isImporting}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${isImporting ? 'animate-spin' : ''}`} />
              <span>Pull from Sheet</span>
            </button>
          )}

          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={onTriggerSheetSync}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1D4ED8] bg-[#1D4ED8]/5 px-3 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#1D4ED8]/10 whitespace-nowrap shrink-0"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Push Edits to Sheet</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyPOUD}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedPoud ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span className="text-emerald-700">{copy.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>Copy PO UD</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPOUDCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={onRecalcFromPar}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Calculator className="h-3.5 w-3.5 text-slate-500" />
            <span>Calc Qty from Stock</span>
          </button>

          <button
            type="button"
            onClick={onGoToPory}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
          >
            <span>PO RY Ready ({orderedCount})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* PO Metadata + YYMMDD / Milk Tank / +45d Expiry Stamp Bar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">{copy.poNumberLabel}</span>
            <input
              type="text"
              value={meta.poNumber}
              onChange={(e) => onChangeMeta({ poNumber: e.target.value })}
              placeholder="PO-261126"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">{copy.outletLabel}</span>
            <input
              type="text"
              value={meta.outletName}
              onChange={(e) => onChangeMeta({ outletName: e.target.value })}
              placeholder="Bandra / Outlet"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">
              {copy.defaultDateCodeLabel}
            </span>
            <input
              type="text"
              maxLength={6}
              value={meta.defaultDateCode}
              onChange={(e) =>
                onChangeMeta({ defaultDateCode: e.target.value.replace(/[^0-9]/g, '') })
              }
              placeholder="261126"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">
              {copy.defaultTankLabel}
            </span>
            <input
              type="text"
              value={meta.defaultMilkTank}
              onChange={(e) => onChangeMeta({ defaultMilkTank: e.target.value })}
              placeholder="3"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">
              {copy.shelfLifeLabel}
            </span>
            <input
              type="number"
              min={1}
              max={365}
              value={meta.shelfLifeDays}
              onChange={(e) =>
                onChangeMeta({
                  shelfLifeDays: Math.max(1, Number(e.target.value) || 45),
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#1D4ED8] focus:outline-none"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={onApplyDefaultDateAndTank}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
              <span className="truncate">{copy.applyBatchAll}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <span className="font-medium text-slate-700">Live Formula Check:</span>
          {formulaPreview.mfgDate ? (
            <>
              <span className="font-mono text-slate-800">
                Date {formulaPreview.dateCode} + Tank {meta.defaultMilkTank || '-'}
              </span>
              <span aria-hidden="true">→</span>
              <span className="font-mono font-semibold text-slate-900">
                {formulaPreview.batchNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">MFG {formulaPreview.mfgDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-emerald-700 tabular-nums">
                Expiry (+{meta.shelfLifeDays}d) {formulaPreview.expiryDate}
              </span>
            </>
          ) : (
            <span className="text-amber-700">
              Enter a 6-digit YYMMDD date (e.g. 261126 for 26/11/2026)
            </span>
          )}
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {copy.filterAll}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ordered')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'ordered'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {copy.filterOrdered} ({orderedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('photo')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === 'photo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {copy.filterPhoto} ({photoCount})
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'sheet', label: 'PO UD Sheet' },
                { id: '600 ML', label: '600 ML' },
                { id: '125 ML', label: '125 ML' },
                { id: 'all', label: '+ Extras' },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => setSizeFilter(sz.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sizeFilter === sz.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{copy.addCustomRow}</span>
          </button>
        </div>
      </div>

      {/* Add Custom Row Inline Panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustomRow}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-7"
        >
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Flavor / Item name"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 focus:border-[#1D4ED8] focus:outline-none"
          />
          <select
            value={newSize}
            onChange={(e) => setNewSize(e.target.value as SizeCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="600 ML">600 ML (500ML)</option>
            <option value="125 ML">125 ML (100ML)</option>
            <option value="Extras">Extras / Master</option>
          </select>
          <input
            type="text"
            value={newBatchCode}
            onChange={(e) => setNewBatchCode(e.target.value)}
            placeholder="Batch Code"
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-[#1D4ED8] focus:outline-none"
          />
          <input
            type="number"
            min={0}
            value={newOrderQty}
            onChange={(e) => setNewOrderQty(e.target.value)}
            placeholder="PO Qty"
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
          <input
            type="text"
            maxLength={6}
            value={newDateCode}
            onChange={(e) => setNewDateCode(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder={meta.defaultDateCode || 'YYMMDD'}
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newMilkTank}
              onChange={(e) => setNewMilkTank(e.target.value)}
              placeholder={`Tank ${meta.defaultMilkTank || '3'}`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {/* Exact PO UD Spreadsheet Grid with Up/Down Row Reordering & Inline Name/SKU Editing */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="w-12 px-2 py-3 text-center whitespace-nowrap">Order</th>
                <th className="px-3 py-3 whitespace-nowrap">A · Item Name</th>
                <th className="px-3 py-3 whitespace-nowrap">B · Bina SKU Name</th>
                <th className="px-2.5 py-3 text-right whitespace-nowrap">C · {copy.colStock}</th>
                <th className="px-2.5 py-3 text-right whitespace-nowrap">D · PO Qty</th>
                <th className="px-2.5 py-3 whitespace-nowrap">E · {copy.colDateCode}</th>
                <th className="px-2.5 py-3 text-center whitespace-nowrap">F · Tank</th>
                <th className="px-2.5 py-3 whitespace-nowrap">G · Batch Code</th>
                <th className="px-3 py-3 whitespace-nowrap">H · {copy.colBatchNo}</th>
                <th className="px-3 py-3 whitespace-nowrap">I · {copy.colMfgDate}</th>
                <th className="px-3 py-3 whitespace-nowrap">J · {copy.colExpiryDate}</th>
                <th className="w-10 px-2 py-3 text-center whitespace-nowrap">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groupedSections.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    No matching items found for the current filter.
                  </td>
                </tr>
              ) : (
                groupedSections.map((section) => (
                  <React.Fragment key={section.key}>
                    <tr className="border-y border-slate-200 bg-slate-100/90">
                      <td
                        colSpan={3}
                        className="px-3 py-2.5 font-display text-xs font-bold tracking-wide text-slate-900"
                      >
                        {section.heading}{' '}
                        <span className="ml-2 font-mono font-normal text-slate-500 tabular-nums">
                          ({section.items.length} items)
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        {section.totalStock}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono text-xs font-bold text-[#1D4ED8] tabular-nums">
                        {section.totalOrder}
                      </td>
                      <td colSpan={7} className="px-3 py-2.5 text-xs text-slate-500">
                        Section totals · Use arrows to reorder flavors up or down
                      </td>
                    </tr>

                    {section.items.map((row, idxInSection) => {
                      const isActive = row.orderQty > 0;
                      const isFirst = idxInSection === 0;
                      const isLast = idxInSection === section.items.length - 1;

                      return (
                        <tr
                          key={row.id}
                          className={`transition-colors hover:bg-slate-50/90 ${
                            isActive ? 'bg-blue-50/25' : ''
                          }`}
                        >
                          <td className="px-1.5 py-1.5 text-center">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={isFirst}
                                onClick={() => onMoveRow(row.id, 'up')}
                                title="Move row up"
                                aria-label={`Move ${row.displayName} up`}
                                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-25"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast}
                                onClick={() => onMoveRow(row.id, 'down')}
                                title="Move row down"
                                aria-label={`Move ${row.displayName} down`}
                                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-25"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="min-w-[195px] px-2.5 py-1.5">
                            <input
                              type="text"
                              value={row.displayName}
                              onChange={(e) =>
                                onUpdateRow(row.id, {
                                  displayName: e.target.value,
                                  source: 'manual',
                                })
                              }
                              aria-label={`Item name for ${row.displayName}`}
                              className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 font-medium text-slate-900 hover:border-slate-200 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                            />
                            {row.photoNote && (
                              <div className="px-1.5 text-[11px] text-amber-700">
                                {row.photoNote}
                              </div>
                            )}
                          </td>
                          <td className="min-w-[230px] px-2.5 py-1.5">
                            <input
                              type="text"
                              value={row.skuName}
                              onChange={(e) =>
                                onUpdateRow(row.id, {
                                  skuName: e.target.value,
                                  source: 'manual',
                                })
                              }
                              aria-label={`Bina SKU name for ${row.displayName}`}
                              className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-slate-600 hover:border-slate-200 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-1.5 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.stockQty ?? ''}
                              placeholder="—"
                              onChange={(e) => {
                                const val = e.target.value;
                                onUpdateRow(row.id, {
                                  stockQty: val === '' ? null : Math.max(0, Number(val)),
                                  source: 'manual',
                                });
                              }}
                              aria-label={`Stock quantity for ${row.displayName}`}
                              className="w-14 rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-700 tabular-nums focus:border-[#1D4ED8] focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-1.5 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.orderQty}
                              onChange={(e) => {
                                const nextQty = Math.max(0, Number(e.target.value) || 0);
                                const shouldAutoStamp =
                                  nextQty > 0 && !row.dateCode && meta.defaultDateCode;
                                if (shouldAutoStamp) {
                                  const tank = row.milkTank || meta.defaultMilkTank;
                                  const calc = computeBatchAndDates({
                                    batchCode: row.batchCode,
                                    dateCode: meta.defaultDateCode,
                                    milkTank: tank,
                                    shelfLifeDays: meta.shelfLifeDays,
                                  });
                                  onUpdateRow(row.id, {
                                    orderQty: nextQty,
                                    dateCode: calc.dateCode,
                                    milkTank: tank,
                                    batchNumber: calc.batchNumber,
                                    mfgDate: calc.mfgDate,
                                    expiryDate: calc.expiryDate,
                                    source: 'manual',
                                  });
                                } else {
                                  onUpdateRow(row.id, {
                                    orderQty: nextQty,
                                    source: 'manual',
                                  });
                                }
                              }}
                              aria-label={`PO quantity for ${row.displayName}`}
                              className={`w-16 rounded-md border px-2 py-1 text-right font-mono text-sm font-semibold tabular-nums focus:border-[#1D4ED8] focus:outline-none ${
                                isActive
                                  ? 'border-[#1D4ED8]/40 bg-white text-[#1D4ED8]'
                                  : 'border-slate-200 bg-slate-50/70 text-slate-500'
                              }`}
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="text"
                              maxLength={10}
                              value={row.dateCode}
                              placeholder={meta.defaultDateCode || '261126'}
                              onChange={(e) =>
                                handleRowDateOrTankChange(row, { dateCode: e.target.value })
                              }
                              aria-label={`Date code YYMMDD for ${row.displayName}`}
                              className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-[#1D4ED8] focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-1.5 text-center">
                            <input
                              type="text"
                              maxLength={4}
                              value={row.milkTank}
                              placeholder={meta.defaultMilkTank || '3'}
                              onChange={(e) =>
                                handleRowDateOrTankChange(row, { milkTank: e.target.value })
                              }
                              aria-label={`Milk tank for ${row.displayName}`}
                              className="w-12 rounded-md border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-[#1D4ED8] focus:outline-none"
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="text"
                              value={row.batchCode}
                              onChange={(e) =>
                                handleRowDateOrTankChange(row, { batchCode: e.target.value })
                              }
                              aria-label={`Batch code for ${row.displayName}`}
                              className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-800 uppercase focus:border-[#1D4ED8] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={row.batchNumber}
                              placeholder={
                                meta.defaultDateCode
                                  ? `${row.batchCode}${meta.defaultDateCode}-${meta.defaultMilkTank || '3'}`
                                  : 'BATCH NO'
                              }
                              onChange={(e) => handleRowBatchInput(row, e.target.value)}
                              aria-label={`Batch number for ${row.displayName}`}
                              className="w-32 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-900 placeholder:text-slate-300 focus:border-[#1D4ED8] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            {row.mfgDate || <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                            {row.expiryDate || <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => onDeleteRow(row.id)}
                              title="Remove row"
                              aria-label={`Remove ${row.displayName}`}
                              className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
