export type SizeCategory = '600 ML' | '125 ML' | 'Extras';

export type RowSource = 'catalog' | 'photo' | 'manual' | 'sheet';

export type ExtractionConfidence = 'high' | 'medium' | 'low';

export interface POUDRow {
  id: string;
  sizeCategory: SizeCategory;
  displayName: string;
  skuName: string;
  batchCode: string;
  parLevel: number;
  stockQty: number | null;
  orderQty: number;
  /** 6-digit YYMMDD code (e.g. 261126 -> 26/11/2026) */
  dateCode: string;
  /** Milk tank number (e.g. 1, 2, 3) */
  milkTank: string;
  /** Full batch number: CODE + YYMMDD + "-" + MILK TANK (e.g. DCS261126-3) */
  batchNumber: string;
  /** DD/MM/YYYY derived from dateCode */
  mfgDate: string;
  /** DD/MM/YYYY derived as MFG DATE + 45 days */
  expiryDate: string;
  source: RowSource;
  confidence?: ExtractionConfidence;
  photoNote?: string;
}

export interface PORYRow {
  srNo: number;
  id: string;
  sizeCategory: SizeCategory;
  displayName: string;
  skuName: string;
  orderQty: number;
  batchCode: string;
  dateCode: string;
  milkTank: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  stockQty: number | null;
}

export interface POMetadata {
  poNumber: string;
  poDate: string;
  outletName: string;
  notes: string;
  /** Default 6-digit YYMMDD date code for stamping active PO rows */
  defaultDateCode: string;
  /** Default Milk Tank number (e.g. 1, 2, 3) */
  defaultMilkTank: string;
  /** Shelf life in days from MFG Date to Expiry Date (default 45) */
  shelfLifeDays: number;
}

export interface ExtractedPhotoItem {
  matchedId: string | null;
  rawName: string;
  sizeCategory: SizeCategory;
  stockQty: number | null;
  orderQty: number | null;
  batchCode: string | null;
  dateCode: string | null;
  milkTank: string | null;
  batchNumber: string | null;
  confidence: ExtractionConfidence;
  note: string;
}

export interface ExtractPOResponse {
  poMeta: {
    poNumber?: string | null;
    poDate?: string | null;
    outletName?: string | null;
    notes?: string | null;
    documentType?: string | null;
  };
  items: ExtractedPhotoItem[];
  summary: string;
}

export interface SpreadsheetInfo {
  spreadsheetId: string;
  title: string;
  sheetUrl?: string;
  sheetNames: string[];
}

export type ActiveTab = 'scan' | 'poud' | 'pory' | 'sheets';
