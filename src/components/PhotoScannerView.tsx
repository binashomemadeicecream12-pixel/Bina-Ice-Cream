import React, { useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Trash2,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  FileSpreadsheet,
} from 'lucide-react';
import { CopyDict } from '../lib/i18n';
import { ExtractPOResponse } from '../types';

export interface QueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
}

interface PhotoScannerViewProps {
  copy: CopyDict;
  photos: QueuedPhoto[];
  extractionMode: 'direct_po' | 'stock_par';
  applyStrategy: 'merge' | 'replace';
  isExtracting: boolean;
  extractError: string | null;
  lastScanResult: {
    summary: string;
    matchedCount: number;
    unmatchedCount: number;
    documentType?: string | null;
  } | null;
  activePoryCount: number;
  totalUnits: number;
  onAddPhotos: (files: FileList | File[]) => void;
  onRemovePhoto: (id: string) => void;
  onClearPhotos: () => void;
  onChangeMode: (mode: 'direct_po' | 'stock_par') => void;
  onChangeStrategy: (strategy: 'merge' | 'replace') => void;
  onRunExtraction: () => Promise<ExtractPOResponse | null>;
  onLoadSampleData: () => void;
  onResetAllQty: () => void;
  onNavigateTab: (tab: 'poud' | 'pory') => void;
}

export function PhotoScannerView({
  copy,
  photos,
  extractionMode,
  applyStrategy,
  isExtracting,
  extractError,
  lastScanResult,
  activePoryCount,
  totalUnits,
  onAddPhotos,
  onRemovePhoto,
  onClearPhotos,
  onChangeMode,
  onChangeStrategy,
  onRunExtraction,
  onLoadSampleData,
  onResetAllQty,
  onNavigateTab,
}: PhotoScannerViewProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddPhotos(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-8">
      {/* Main 2-column balanced workspace */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left: Capture & Upload Dropzone (7 cols) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                {copy.scanTitle}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                {copy.scanSubtitle}
              </p>
            </div>

            {/* Hidden file inputs: camera (rear lens on mobile) & gallery */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onAddPhotos(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onAddPhotos(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            {/* Drag & Drop / Action Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border border-dashed p-6 transition-colors ${
                isDragging
                  ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                  : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <div className="flex flex-col items-center text-center">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isExtracting}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    {copy.cameraButton}
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    disabled={isExtracting}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-4 w-4" />
                    {copy.uploadButton}
                  </button>
                </div>
                <p className="mt-3 text-xs text-slate-500">{copy.dropHint}</p>
              </div>

              {/* Photo Previews */}
              {photos.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium tabular-nums">
                      {photos.length} {photos.length === 1 ? 'photo selected' : 'photos selected'}
                    </span>
                    <button
                      type="button"
                      onClick={onClearPhotos}
                      disabled={isExtracting}
                      className="font-medium text-slate-500 transition-colors hover:text-red-700"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {photos.map((photo, index) => (
                      <div
                        key={photo.id}
                        className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white"
                      >
                        <img
                          src={photo.previewUrl}
                          alt={`PO page ${index + 1}: ${photo.name}`}
                          className="h-32 w-full object-cover"
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
                          <span className="truncate font-mono tabular-nums">
                            Page {index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemovePhoto(photo.id)}
                            disabled={isExtracting}
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                            aria-label={`Remove ${photo.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Extraction Settings */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  Quantity Reading Rule
                </span>
                <div className="flex flex-col gap-1.5 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => onChangeMode('direct_po')}
                    className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors ${
                      extractionMode === 'direct_po'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {copy.modeDirectPo}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('stock_par')}
                    className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors ${
                      extractionMode === 'stock_par'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {copy.modeStockPar}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  {extractionMode === 'direct_po' ? copy.modeDirectHint : copy.modeStockHint}
                </p>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  PO UD Update Behavior
                </span>
                <div className="flex flex-col gap-1.5 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => onChangeStrategy('replace')}
                    className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors ${
                      applyStrategy === 'replace'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {copy.replaceMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStrategy('merge')}
                    className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors ${
                      applyStrategy === 'merge'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {copy.mergeMode}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Use Merge when scanning 600 ML and 125 ML in separate steps.
                </p>
              </div>
            </div>
          </div>

          {/* Primary Scan Action + Error */}
          <div className="mt-6 space-y-3 border-t border-slate-200 pt-5">
            {extractError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{extractError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onRunExtraction}
              disabled={photos.length === 0 || isExtracting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{copy.extracting}</span>
                </>
              ) : (
                <>
                  <span>{copy.extractButton}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Workflow Summary & Instant Actions (5 cols) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Live PO UD → PO RY Pipeline
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Synced with your Google Sheet PO UD order and Bina's batch rules (Date YYMMDD + Milk Tank → BATCH NO, MFG Date, and +45 day Expiry Date).
              </p>
            </div>

            {/* Latest Scan Feedback */}
            {lastScanResult ? (
              <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>Scan Applied to PO UD &amp; PO RY</span>
                </div>
                <p className="text-xs leading-relaxed text-emerald-900/80">
                  {lastScanResult.summary}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-800 tabular-nums">
                  <span>{lastScanResult.matchedCount} matched SKUs</span>
                  {lastScanResult.unmatchedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{lastScanResult.unmatchedCount} custom items added</span>
                    </>
                  )}
                  {lastScanResult.documentType && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{lastScanResult.documentType}</span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('poud')}
                    className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 border border-emerald-300 hover:bg-emerald-50 whitespace-nowrap"
                  >
                    Review PO UD
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('pory')}
                    className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    Open PO RY Ready
                  </button>
                </div>
              </div>
            ) : (
              <ol className="space-y-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    01.
                  </span>
                  <div>
                    <p className="font-medium text-slate-900">Click or Upload PO Photo</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Handwritten slips, printed POs, WhatsApp screenshots, or sheet photos.
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    02.
                  </span>
                  <div>
                    <p className="font-medium text-slate-900">Auto-Fill PO UD Update Sheet</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Maps every flavor to exact <span className="font-mono">#_# ... - Bina</span> SKU, quantity, Date (YYMMDD), Milk Tank, and Batch No.
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    03.
                  </span>
                  <div>
                    <p className="font-medium text-slate-900">2-Way Sync with Google Sheets</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      PO RY populates automatically with MFG Date and +45d Expiry Date, ready to push to Google Sheets.
                    </p>
                  </div>
                </li>
              </ol>
            )}
          </div>

          {/* Current Session Snapshot + Quick Utilities */}
          <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Current PO Ready Status</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {activePoryCount} SKUs · {totalUnits} units
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLoadSampleData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
                {copy.loadSheetSample}
              </button>
              <button
                type="button"
                onClick={onResetAllQty}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                {copy.clearAllQty}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
