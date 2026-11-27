import { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  Printer,
  CloudUpload,
  Camera,
} from 'lucide-react';
import { CopyDict } from '../lib/i18n';
import { POMetadata, PORYRow } from '../types';

interface PORYReadyViewProps {
  copy: CopyDict;
  poryRows: PORYRow[];
  meta: POMetadata;
  totals: {
    skus: number;
    units600: number;
    units125: number;
    unitsExtras: number;
    grandTotal: number;
  };
  onGoToScan: () => void;
  onTriggerSheetSync: () => void;
}

export function PORYReadyView({
  copy,
  poryRows,
  meta,
  totals,
  onGoToScan,
  onTriggerSheetSync,
}: PORYReadyViewProps) {
  const [copied, setCopied] = useState(false);

  // Exact PO RY column order matching Bina's sheet (Columns A through H)
  const handleCopyTSV = async () => {
    const header = [
      'Item Name',
      'qty',
      'CODE',
      'Date',
      'MILK TANK',
      'BATCH NO',
      'MFG DATE',
      'Expiry Date',
    ].join('\t');
    const lines = poryRows.map((r) =>
      [
        r.skuName,
        r.orderQty,
        r.batchCode,
        r.dateCode || '',
        r.milkTank || '',
        r.batchNumber || '',
        r.mfgDate || '',
        r.expiryDate || '',
      ].join('\t')
    );
    const tsv = [header, ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = tsv;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadCSV = () => {
    const escapeCell = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvRows = [
      ['Item Name', 'qty', 'CODE', 'Date', 'MILK TANK', 'BATCH NO', 'MFG DATE', 'Expiry Date'],
      ...poryRows.map((r) => [
        r.skuName,
        r.orderQty,
        r.batchCode,
        r.dateCode || '',
        r.milkTank || '',
        r.batchNumber || '',
        r.mfgDate || '',
        r.expiryDate || '',
      ]),
    ];

    const csvContent =
      '\uFEFF' + csvRows.map((row) => row.map(escapeCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PO_RY_${meta.poNumber || 'Bina_PO'}_${meta.defaultDateCode || 'today'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header + Action Buttons */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end no-print">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {copy.poryTitle}
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">{copy.porySubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyTSV}
            disabled={poryRows.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span className="text-emerald-700">{copy.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>{copy.copyPory}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadCSV}
            disabled={poryRows.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>{copy.downloadCsv}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={poryRows.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5 text-slate-500" />
            <span>{copy.printPo}</span>
          </button>

          <button
            type="button"
            onClick={onTriggerSheetSync}
            disabled={poryRows.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>{copy.syncNow}</span>
          </button>
        </div>
      </div>

      {/* Full-Width 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">{copy.totalSkus}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.skus}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">{copy.total600}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.units600}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">{copy.total125}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.units125}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">{copy.grandTotal}</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
            {totals.grandTotal}
          </div>
        </div>
      </div>

      {/* Print-Ready PO Header Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">Bina's Homemade Ice Cream</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">PO: {meta.poNumber || 'AUTO-PO'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">Shelf Life: +{meta.shelfLifeDays} days</span>
          {meta.outletName && (
            <>
              <span aria-hidden="true">·</span>
              <span>Outlet: {meta.outletName}</span>
            </>
          )}
        </div>
        {totals.unitsExtras > 0 && (
          <span className="font-mono tabular-nums">
            {copy.totalExtras}: {totals.unitsExtras}
          </span>
        )}
      </div>

      {/* Exact PO RY 8-Column Data Table (A-H) or Empty State */}
      {poryRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <h2 className="text-base font-semibold text-slate-900">{copy.emptyPoryTitle}</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">{copy.emptyPoryDesc}</p>
          <button
            type="button"
            onClick={onGoToScan}
            className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
          >
            <Camera className="h-4 w-4" />
            <span>{copy.goToScan}</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">{copy.colItem}</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">{copy.colOrderQty}</th>
                  <th className="px-3 py-3 whitespace-nowrap">{copy.colBatchCode}</th>
                  <th className="px-3 py-3 whitespace-nowrap">{copy.colDateCode}</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">{copy.colMilkTank}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{copy.colBatchNo}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{copy.colMfgDate}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{copy.colExpiryDate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {poryRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {row.skuName}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {row.orderQty}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {row.batchCode}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {row.dateCode || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {row.milkTank || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {row.batchNumber || (
                        <span className="font-normal text-amber-700">Set Date</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {row.mfgDate || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {row.expiryDate || <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="px-4 py-3 text-xs uppercase tracking-wide text-slate-600">
                    Grand Total ({totals.skus} SKUs)
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-base font-bold text-[#1D4ED8] tabular-nums">
                    {totals.grandTotal}
                  </td>
                  <td colSpan={6} className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                    Expiry = MFG Date + {meta.shelfLifeDays} days
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
