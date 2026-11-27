import { AlertTriangle, X } from 'lucide-react';
import { CopyDict } from '../lib/i18n';

interface SyncConfirmModalProps {
  open: boolean;
  spreadsheetTitle: string;
  poudTabName: string;
  poryTabName: string;
  poudRowCount: number;
  poryRowCount: number;
  totalUnits: number;
  isSyncing: boolean;
  copy: CopyDict;
  onConfirm: () => void;
  onCancel: () => void;
}

export function SyncConfirmModal({
  open,
  spreadsheetTitle,
  poudTabName,
  poryTabName,
  poudRowCount,
  poryRowCount,
  totalUnits,
  isSyncing,
  copy,
  onConfirm,
  onCancel,
}: SyncConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-confirm-heading"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3
              id="sync-confirm-heading"
              className="text-base font-semibold text-slate-900"
            >
              {copy.confirmTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSyncing}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-sm text-slate-600">
          <p>{copy.confirmDesc}</p>

          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-xs font-medium text-slate-500">Spreadsheet</span>
              <span className="max-w-[260px] truncate font-medium text-slate-900">
                {spreadsheetTitle}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-xs font-medium text-slate-500">PO UD Tab</span>
              <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                {poudTabName} · {poudRowCount} items
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-xs font-medium text-slate-500">PO RY Tab</span>
              <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                {poryTabName} · {poryRowCount} SKUs ({totalUnits} units)
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSyncing}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {copy.confirmCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSyncing}
            className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isSyncing ? 'Updating...' : copy.confirmProceed}
          </button>
        </div>
      </div>
    </div>
  );
}
