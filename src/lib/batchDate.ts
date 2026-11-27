export interface ParsedDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface BatchDateCalculation {
  dateCode: string; // YYMMDD e.g. "261126"
  batchNumber: string; // e.g. "DCS261126-3"
  mfgDate: string; // DD/MM/YYYY e.g. "26/11/2026"
  expiryDate: string; // DD/MM/YYYY (+45 days) e.g. "10/01/2027"
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Converts YYYY-MM-DD (ISO) into 6-digit YYMMDD (e.g. "2026-11-26" -> "261126").
 */
export function isoToYYMMDD(isoDate: string): string {
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[1].slice(-2)}${match[2]}${match[3]}`;
  }
  const now = new Date();
  return `${String(now.getFullYear()).slice(-2)}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
}

/**
 * Parses Bina's 6-digit YYMMDD code (e.g. "261124" -> 24/11/2026),
 * and also gracefully parses DD/MM/YYYY or YYYY-MM-DD if provided.
 */
export function parseDateCode(input: string): ParsedDateParts | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  // Primary format in Bina's PO RY sheet: 6-digit YYMMDD (e.g. 261126 -> 26/11/2026)
  if (/^\d{6}$/.test(cleaned)) {
    const yy = Number(cleaned.slice(0, 2));
    const mm = Number(cleaned.slice(2, 4));
    const dd = Number(cleaned.slice(4, 6));
    const year = 2000 + yy;
    if (isValidCalendarDate(year, mm, dd)) {
      return { year, month: mm, day: dd };
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
  }

  // YYYY-MM-DD
  const ymd = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
  }

  return null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Formats calendar parts to DD/MM/YYYY (matching Bina's PO RY sheet: 26/11/2026).
 */
export function formatDDMMYYYY(parts: ParsedDateParts): string {
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}

/**
 * Normalizes any valid date string (YYMMDD, DD/MM/YYYY, YYYY-MM-DD) into 6-digit YYMMDD.
 */
export function normalizeToYYMMDD(input: string): string {
  const parts = parseDateCode(input);
  if (!parts) return input.trim();
  return `${String(parts.year).slice(-2)}${pad2(parts.month)}${pad2(parts.day)}`;
}

/**
 * Adds exact calendar days using UTC to avoid any timezone/DST drift.
 * Verified against Bina's PO RY sheet:
 * - 24/11/2026 + 45 days = 08/01/2027
 * - 25/11/2026 + 45 days = 09/01/2027
 * - 26/11/2026 + 45 days = 10/01/2027
 */
export function addCalendarDays(parts: ParsedDateParts, days: number): ParsedDateParts {
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

/**
 * Computes Bina's exact PO RY Batch No, MFG Date, and Expiry Date (+45 days):
 * - BATCH NO = CODE + YYMMDD + "-" + MILK TANK (e.g. DCS261126-3)
 * - MFG DATE = DD/MM/YYYY (e.g. 26/11/2026)
 * - Expiry Date = MFG DATE + 45 days in DD/MM/YYYY (e.g. 10/01/2027)
 */
export function computeBatchAndDates(params: {
  batchCode: string;
  dateCode: string;
  milkTank: string;
  shelfLifeDays?: number;
}): BatchDateCalculation {
  const code = params.batchCode.trim().toUpperCase();
  const rawDate = params.dateCode.trim();
  const tank = params.milkTank.trim();
  const shelfLife = params.shelfLifeDays ?? 45;

  const parsed = parseDateCode(rawDate);
  if (!parsed) {
    return {
      dateCode: rawDate,
      batchNumber: '',
      mfgDate: '',
      expiryDate: '',
    };
  }

  const normalizedYYMMDD = `${String(parsed.year).slice(-2)}${pad2(parsed.month)}${pad2(parsed.day)}`;
  const mfgDate = formatDDMMYYYY(parsed);
  const expiryParts = addCalendarDays(parsed, shelfLife);
  const expiryDate = formatDDMMYYYY(expiryParts);

  let batchNumber = '';
  if (code) {
    batchNumber = tank ? `${code}${normalizedYYMMDD}-${tank}` : `${code}${normalizedYYMMDD}`;
  } else if (normalizedYYMMDD) {
    batchNumber = tank ? `${normalizedYYMMDD}-${tank}` : normalizedYYMMDD;
  }

  return {
    dateCode: normalizedYYMMDD,
    batchNumber,
    mfgDate,
    expiryDate,
  };
}

/**
 * Parses a full batch string such as "DCS261126-3", "DCO261124-2", or "261126-3"
 * into its CODE, YYMMDD Date, and Milk Tank components.
 */
export function parseFullBatchString(raw: string): {
  batchCode?: string;
  dateCode?: string;
  milkTank?: string;
} {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!compact) return {};

  // Match pattern: Optional letters + 6 digits (YYMMDD) + optional "-tank"
  const match = compact.match(/^([A-Z]{1,6})?(\d{6})(?:[-/](\w+))?$/);
  if (!match) return {};

  const [, code, digits, tank] = match;
  if (!parseDateCode(digits)) return {};

  return {
    batchCode: code || undefined,
    dateCode: digits,
    milkTank: tank || undefined,
  };
}
