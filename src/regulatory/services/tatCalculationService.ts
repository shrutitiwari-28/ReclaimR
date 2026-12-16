const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface TatCalculationInput {
  transactionDate: string;
  tatDays: number;
  reversed: "yes" | "no";
  reversalDate?: string | null;
  asOfDate?: string | null;
}

export interface TatCalculationResult {
  isValid: boolean;
  validationError?: string;
  transactionDate: string;
  tatDays: number;
  tatDeadline: string | null;
  calculationEndDate: string | null;
  daysDelayed: number;
  isWithinTatWindow: boolean;
}

export function parseUtcCalendarDate(isoDate: string): Date | null {
  if (!ISO_DATE_RE.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatUtcCalendarDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function formatLocalCalendarDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addCalendarDays(isoDate: string, days: number): string | null {
  const parsed = parseUtcCalendarDate(isoDate);
  if (!parsed) return null;
  return formatUtcCalendarDate(new Date(parsed.getTime() + days * MS_PER_DAY));
}

export function diffCalendarDays(startIso: string, endIso: string): number | null {
  const start = parseUtcCalendarDate(startIso);
  const end = parseUtcCalendarDate(endIso);
  if (!start || !end) return null;
  return Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY);
}

export function calculateTatTimeline(input: TatCalculationInput): TatCalculationResult {
  const txnParsed = parseUtcCalendarDate(input.transactionDate);
  if (!txnParsed) {
    return {
      isValid: false,
      validationError: "Invalid calendar transaction date.",
      transactionDate: input.transactionDate,
      tatDays: input.tatDays,
      tatDeadline: null,
      calculationEndDate: null,
      daysDelayed: 0,
      isWithinTatWindow: false
    };
  }

  if (!Number.isInteger(input.tatDays) || input.tatDays < 0) {
    return {
      isValid: false,
      validationError: "Invalid prescribed TAT day count.",
      transactionDate: input.transactionDate,
      tatDays: input.tatDays,
      tatDeadline: null,
      calculationEndDate: null,
      daysDelayed: 0,
      isWithinTatWindow: false
    };
  }

  const tatDeadline = addCalendarDays(input.transactionDate, input.tatDays)!;

  let endDateIso: string;
  if (input.reversed === "yes") {
    if (!input.reversalDate || !parseUtcCalendarDate(input.reversalDate)) {
      return {
        isValid: false,
        validationError: "Reversal is marked yes but reversalDate is missing or invalid.",
        transactionDate: input.transactionDate,
        tatDays: input.tatDays,
        tatDeadline,
        calculationEndDate: null,
        daysDelayed: 0,
        isWithinTatWindow: false
      };
    }
    const txnToReversal = diffCalendarDays(input.transactionDate, input.reversalDate)!;
    if (txnToReversal < 0) {
      return {
        isValid: false,
        validationError: "Reversal date cannot precede transaction date.",
        transactionDate: input.transactionDate,
        tatDays: input.tatDays,
        tatDeadline,
        calculationEndDate: input.reversalDate,
        daysDelayed: 0,
        isWithinTatWindow: false
      };
    }
    endDateIso = input.reversalDate;
  } else {
    const todayIso = input.asOfDate || formatLocalCalendarDate(new Date());
    if (!parseUtcCalendarDate(todayIso)) {
      return {
        isValid: false,
        validationError: "Invalid evaluation reference date (asOfDate).",
        transactionDate: input.transactionDate,
        tatDays: input.tatDays,
        tatDeadline,
        calculationEndDate: null,
        daysDelayed: 0,
        isWithinTatWindow: false
      };
    }
    const txnToAsOf = diffCalendarDays(input.transactionDate, todayIso)!;
    if (txnToAsOf < 0) {
      return {
        isValid: false,
        validationError: "Transaction date is in the future relative to evaluation date.",
        transactionDate: input.transactionDate,
        tatDays: input.tatDays,
        tatDeadline,
        calculationEndDate: todayIso,
        daysDelayed: 0,
        isWithinTatWindow: true
      };
    }
    endDateIso = todayIso;
  }

  const rawDiff = diffCalendarDays(tatDeadline, endDateIso)!;
  const daysDelayed = Math.max(0, rawDiff);
  const isWithinTatWindow = input.reversed === "no" && rawDiff <= 0;

  return {
    isValid: true,
    transactionDate: input.transactionDate,
    tatDays: input.tatDays,
    tatDeadline,
    calculationEndDate: endDateIso,
    daysDelayed,
    isWithinTatWindow
  };
}
