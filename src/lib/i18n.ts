export interface CopyDict {
  brandName: string;
  navScan: string;
  navPoud: string;
  navPory: string;
  navSheets: string;
  syncCta: string;
  scanTitle: string;
  scanSubtitle: string;
  cameraButton: string;
  uploadButton: string;
  dropHint: string;
  extractButton: string;
  extracting: string;
  modeDirectPo: string;
  modeStockPar: string;
  modeDirectHint: string;
  modeStockHint: string;
  mergeMode: string;
  replaceMode: string;
  loadSheetSample: string;
  clearAllQty: string;
  poudTitle: string;
  poudSubtitle: string;
  poryTitle: string;
  porySubtitle: string;
  sheetsTitle: string;
  sheetsSubtitle: string;
  poNumberLabel: string;
  poDateLabel: string;
  outletLabel: string;
  defaultDateCodeLabel: string;
  defaultTankLabel: string;
  shelfLifeLabel: string;
  applyBatchAll: string;
  searchPlaceholder: string;
  filterAll: string;
  filterOrdered: string;
  filterPhoto: string;
  colItem: string;
  colSku: string;
  colSize: string;
  colStock: string;
  colOrderQty: string;
  colBatchCode: string;
  colDateCode: string;
  colMilkTank: string;
  colBatchNo: string;
  colMfgDate: string;
  colExpiryDate: string;
  colSource: string;
  addCustomRow: string;
  copyPory: string;
  copied: string;
  downloadCsv: string;
  printPo: string;
  syncNow: string;
  totalSkus: string;
  total600: string;
  total125: string;
  totalExtras: string;
  grandTotal: string;
  emptyPoryTitle: string;
  emptyPoryDesc: string;
  goToScan: string;
  sheetsUrlLabel: string;
  sheetsUrlPlaceholder: string;
  loadTabsBtn: string;
  poudTabLabel: string;
  poryTabLabel: string;
  importPoudBtn: string;
  pushBothBtn: string;
  signInPrompt: string;
  signOut: string;
  confirmTitle: string;
  confirmDesc: string;
  confirmProceed: string;
  confirmCancel: string;
  sourcePhoto: string;
  sourceManual: string;
  sourceSheet: string;
  sourceCatalog: string;
}

export const COPY: CopyDict = {
  brandName: "Bina's PO Desk",
  navScan: 'Scan Photo',
  navPoud: 'PO UD Update',
  navPory: 'PO RY Ready',
  navSheets: 'Google Sheets',
  syncCta: 'Push to Sheets',
  scanTitle: 'Upload or Capture PO Photo',
  scanSubtitle:
    'Snap a photo of your PO or batch slip on mobile. Quantities, Date (YYMMDD), Milk Tank, BATCH NO, MFG Date, and Expiry Date (+45 days) populate automatically.',
  cameraButton: 'Take Photo',
  uploadButton: 'Upload Image',
  dropHint: 'Drag and drop PO photos here, or select multiple pages (JPG, PNG, WebP)',
  extractButton: 'Read Photo & Update PO UD',
  extracting: 'Reading quantities, dates, and batch numbers from photo...',
  modeDirectPo: 'Photo shows PO Order Qty',
  modeStockPar: 'Photo shows Stock (Auto-calc PO from Par)',
  modeDirectHint: 'Numbers detected on the sheet map directly to PO qty.',
  modeStockHint: 'Auto-calculates PO qty from Par Levels (600 ML: 4, 125 ML: 12).',
  mergeMode: 'Merge into current PO UD',
  replaceMode: 'Start fresh PO (reset old)',
  loadSheetSample: 'Load Sample Sheet Data',
  clearAllQty: 'Reset All Qty',
  poudTitle: 'PO UD — PO Update Sheet',
  poudSubtitle:
    'Matches your Google Sheet PO UD order and columns. Reorder or edit any row here and push to Google Sheets, or pull live edits from your sheet anytime.',
  poryTitle: 'PO RY — PO Ready Sheet',
  porySubtitle:
    'Auto-generated from PO UD in your exact PO RY columns: Item Name, qty, CODE, Date, MILK TANK, BATCH NO, MFG DATE, and Expiry Date (+45 days).',
  sheetsTitle: 'Google Sheets 2-Way Sync',
  sheetsSubtitle:
    'Link your Google Sheet once. Changes made in Google Sheets (including reordering or renaming flavors) sync into this panel, and edits made here push back to PO UD and PO RY.',
  poNumberLabel: 'PO Number',
  poDateLabel: 'PO Date',
  outletLabel: 'Outlet / Party Name',
  defaultDateCodeLabel: 'Date Code (YYMMDD)',
  defaultTankLabel: 'Milk Tank',
  shelfLifeLabel: 'Expiry (+Days)',
  applyBatchAll: 'Apply Date & Tank to Active PO',
  searchPlaceholder: 'Search flavor, SKU, or code (e.g. DCS, DCO, XCA, 100ml)...',
  filterAll: 'All Items',
  filterOrdered: 'Ordered Only (>0)',
  filterPhoto: 'From Photo',
  colItem: 'Item Name',
  colSku: 'Bina SKU Name',
  colSize: 'Size',
  colStock: 'Stock',
  colOrderQty: 'qty',
  colBatchCode: 'CODE',
  colDateCode: 'Date',
  colMilkTank: 'MILK TANK',
  colBatchNo: 'BATCH NO',
  colMfgDate: 'MFG DATE',
  colExpiryDate: 'Expiry Date',
  colSource: 'Source',
  addCustomRow: 'Add Item',
  copyPory: 'Copy PO RY',
  copied: 'Copied',
  downloadCsv: 'Download CSV',
  printPo: 'Print / PDF',
  syncNow: 'Push PO UD + PO RY',
  totalSkus: 'Active PO SKUs',
  total600: '600 ML (500ML) Tubs',
  total125: '125 ML (100ML) Tubs',
  totalExtras: 'Other Master & Extras',
  grandTotal: 'Total Units',
  emptyPoryTitle: 'No items ready in PO yet',
  emptyPoryDesc:
    'Scan a PO photo, pull from Google Sheets, or enter order quantities in PO UD — PO RY updates automatically with Batch No, MFG Date, and +45d Expiry Date.',
  goToScan: 'Scan PO Photo',
  sheetsUrlLabel: 'Google Apps Script Web App URL (Free — No Google Cloud Needed)',
  sheetsUrlPlaceholder: 'https://script.google.com/macros/s/.../exec',
  loadTabsBtn: 'Connect & Load Sheet',
  poudTabLabel: 'PO UD Tab (Source & Update)',
  poryTabLabel: 'PO RY Tab (Auto Ready Output)',
  importPoudBtn: 'Pull Latest from Sheet',
  pushBothBtn: 'Push Changes to PO UD & PO RY',
  signInPrompt:
    'Connect your Google Sheet for free using Apps Script — no Google Cloud Project or billing required.',
  signOut: 'Disconnect',
  confirmTitle: 'Confirm Google Sheets Update',
  confirmDesc:
    'The following tabs in your Google Sheet will be updated with your current PO UD and PO RY data (including row order, flavor names, quantities, batch numbers, MFG Date, and Expiry Date):',
  confirmProceed: 'Confirm & Update Sheet',
  confirmCancel: 'Cancel',
  sourcePhoto: 'Photo Scan',
  sourceManual: 'Edited',
  sourceSheet: 'Google Sheet',
  sourceCatalog: 'Catalog',
};
