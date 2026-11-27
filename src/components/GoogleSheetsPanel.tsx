import { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  CloudUpload,
  Plus,
  RefreshCw,
  Unlink,
  Copy,
  Check,
  Code2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CopyDict } from '../lib/i18n';
import { APPS_SCRIPT_CODE } from '../lib/googleSheets';
import { SpreadsheetInfo } from '../types';

interface GoogleSheetsPanelProps {
  copy: CopyDict;
  scriptUrlInput: string;
  spreadsheetInfo: SpreadsheetInfo | null;
  poudTabName: string;
  poryTabName: string;
  autoPullEnabled: boolean;
  hasUnsavedChanges: boolean;
  lastPullTime: string | null;
  isLoadingTabs: boolean;
  isImporting: boolean;
  isCreatingTab: boolean;
  isSyncing: boolean;
  sheetError: string | null;
  lastSyncMessage: string | null;
  activePoryCount: number;
  totalUnits: number;
  onChangeScriptUrl: (val: string) => void;
  onLoadSpreadsheetTabs: () => void;
  onDisconnect: () => void;
  onChangePoudTab: (val: string) => void;
  onChangePoryTab: (val: string) => void;
  onToggleAutoPull: (enabled: boolean) => void;
  onCreateMissingTab: (tabName: 'POUD' | 'PORY') => void;
  onImportFromPOUD: () => void;
  onRequestSyncConfirm: () => void;
}

export function GoogleSheetsPanel({
  copy,
  scriptUrlInput,
  spreadsheetInfo,
  poudTabName,
  poryTabName,
  autoPullEnabled,
  hasUnsavedChanges,
  lastPullTime,
  isLoadingTabs,
  isImporting,
  isCreatingTab,
  isSyncing,
  sheetError,
  lastSyncMessage,
  activePoryCount,
  totalUnits,
  onChangeScriptUrl,
  onLoadSpreadsheetTabs,
  onDisconnect,
  onChangePoudTab,
  onChangePoryTab,
  onToggleAutoPull,
  onCreateMissingTab,
  onImportFromPOUD,
  onRequestSyncConfirm,
}: GoogleSheetsPanelProps) {
  const [copiedScript, setCopiedScript] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const hasPOUD = spreadsheetInfo?.sheetNames.some(
    (s) => s.replace(/\s+/g, '').toLowerCase() === 'poud'
  );
  const hasPORY = spreadsheetInfo?.sheetNames.some(
    (s) => s.replace(/\s+/g, '').toLowerCase() === 'pory'
  );

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2400);
    } catch {
      setShowCode(true);
    }
  };

  const openSheetHref =
    spreadsheetInfo?.sheetUrl ||
    (spreadsheetInfo?.spreadsheetId
      ? `https://docs.google.com/spreadsheets/d/${spreadsheetInfo.spreadsheetId}/edit`
      : '');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {copy.sheetsTitle}
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">{copy.sheetsSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Free Apps Script Connection & 2-Way Controls (7 cols) */}
        <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          {/* Web App URL Input */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="apps-script-url-input"
                className="text-xs font-semibold text-slate-800"
              >
                {copy.sheetsUrlLabel}
              </label>
              {spreadsheetInfo && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-red-700"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>{copy.signOut}</span>
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="apps-script-url-input"
                type="text"
                value={scriptUrlInput}
                onChange={(e) => onChangeScriptUrl(e.target.value)}
                placeholder={copy.sheetsUrlPlaceholder}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="button"
                onClick={onLoadSpreadsheetTabs}
                disabled={isLoadingTabs || !scriptUrlInput.trim()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingTabs ? 'animate-spin' : ''}`} />
                <span>{isLoadingTabs ? 'Connecting...' : copy.loadTabsBtn}</span>
              </button>
            </div>

            <p className="text-xs text-slate-500">{copy.signInPrompt}</p>

            {sheetError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sheetError}</span>
              </div>
            )}

            {lastSyncMessage && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{lastSyncMessage}</span>
              </div>
            )}
          </div>

          {/* Connected Tabs & Live 2-Way Controls */}
          {spreadsheetInfo && (
            <div className="space-y-5 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500">Linked Spreadsheet</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {spreadsheetInfo.title}
                  </div>
                </div>
                {openSheetHref && (
                  <a
                    href={openSheetHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                  >
                    <span>Open in Google Sheets</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {copy.poudTabLabel}
                  </span>
                  <select
                    value={poudTabName}
                    onChange={(e) => onChangePoudTab(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {spreadsheetInfo.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    {copy.poryTabLabel}
                  </span>
                  <select
                    value={poryTabName}
                    onChange={(e) => onChangePoryTab(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {spreadsheetInfo.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Live Auto-Refresh Toggle (Sheet -> App) */}
              <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900">
                    Auto-Refresh from Google Sheets (every 15s)
                  </div>
                  <div className="text-xs text-slate-500">
                    {hasUnsavedChanges
                      ? 'Paused while you have unsaved edits in this panel. Push or Pull to resume.'
                      : lastPullTime
                        ? `Last checked at ${lastPullTime} · Mirrors row order & flavor edits automatically.`
                        : 'Automatically mirrors row reordering, flavor renames, and stock edits from your sheet.'}
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={autoPullEnabled}
                    onChange={(e) => onToggleAutoPull(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                  />
                  <span className="text-xs font-medium text-slate-700">
                    {autoPullEnabled ? 'Enabled' : 'Off'}
                  </span>
                </label>
              </div>

              {/* Quick create missing PO UD or PO RY tabs */}
              {(!hasPOUD || !hasPORY) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>Missing dedicated tab?</span>
                  {!hasPOUD && (
                    <button
                      type="button"
                      onClick={() => onCreateMissingTab('POUD')}
                      disabled={isCreatingTab}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Plus className="h-3 w-3" />
                      Create PO UD Tab
                    </button>
                  )}
                  {!hasPORY && (
                    <button
                      type="button"
                      onClick={() => onCreateMissingTab('PORY')}
                      disabled={isCreatingTab}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Plus className="h-3 w-3" />
                      Create PO RY Tab
                    </button>
                  )}
                </div>
              )}

              {/* 2-Way Pull & Push Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onImportFromPOUD}
                  disabled={isImporting || isSyncing || !poudTabName}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-slate-500" />
                  <span>{isImporting ? 'Pulling...' : copy.importPoudBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={onRequestSyncConfirm}
                  disabled={isSyncing || !poudTabName || !poryTabName}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
                >
                  <CloudUpload className="h-4 w-4" />
                  <span>{isSyncing ? 'Updating...' : copy.pushBothBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Free 1-Minute Apps Script Setup Guide (5 cols) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Free 1-Minute Setup (No Google Cloud)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Runs directly inside your free Google Sheet via Apps Script.
                  </p>
                </div>
              </div>
            </div>

            <ol className="space-y-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-slate-900">1.</span>
                <span>
                  Open your Google Sheet and click{' '}
                  <span className="font-medium text-slate-900">
                    Extensions → Apps Script
                  </span>
                  .
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-slate-900">2.</span>
                <span>
                  Delete existing text in <span className="font-mono">Code.gs</span>,
                  paste the script below, and press{' '}
                  <span className="font-medium text-slate-900">Save</span>.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-slate-900">3.</span>
                <span>
                  Click{' '}
                  <span className="font-medium text-slate-900">
                    Deploy → New deployment → Web app
                  </span>
                  . Set Execute as <span className="font-medium text-slate-900">Me</span>{' '}
                  and Who has access to{' '}
                  <span className="font-medium text-slate-900">Anyone</span>, then click{' '}
                  <span className="font-medium text-slate-900">Deploy</span>.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="font-mono font-semibold text-slate-900">4.</span>
                <span>
                  Copy the generated{' '}
                  <span className="font-mono text-slate-800">.../exec</span> Web App URL
                  and paste it on the left.
                </span>
              </li>
            </ol>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                {copiedScript ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Script Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Apps Script Code</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {showCode ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Hide Code</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>View Code</span>
                  </>
                )}
              </button>
            </div>

            {showCode && (
              <pre className="max-h-60 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                {APPS_SCRIPT_CODE}
              </pre>
            )}
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
            Ready to push:{' '}
            <span className="font-mono font-medium tabular-nums text-slate-800">
              {activePoryCount} SKUs · {totalUnits} units
            </span>{' '}
            to PO RY (columns A–H with MFG Date &amp; +45d Expiry Date) plus full PO UD row order.
          </div>
        </div>
      </div>
    </div>
  );
}
