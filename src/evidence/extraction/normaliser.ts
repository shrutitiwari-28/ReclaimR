import type {
  TriStateCreditStatus,
  TriStateDebitStatus,
  TriStateReversalStatus
} from "../schemas/evidenceTypes.ts";

export function normaliseInrAmount(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[₹,\s]|INR|Rs\.?/gi, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
}

export function normaliseIsoDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (common Indian banking/SMS format)
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(trimmed);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    const yyyy = dmyMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  return null;
}

export function normalisePaymentMethod(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const upper = raw.toUpperCase().trim();
  if (!upper) return null;
  if (/\bUPI\b/.test(upper)) return "UPI";
  if (/\bIMPS\b/.test(upper)) return "IMPS";
  if (/\bNEFT\b/.test(upper)) return "NEFT";
  if (/\bRTGS\b/.test(upper)) return "RTGS";
  if (/\bNACH\b/.test(upper)) return "NACH";
  if (/\bAEPS\b/.test(upper)) return "AEPS";
  if (/\bATM\b/.test(upper)) return "ATM";
  if (/\b(POS|CARD|DEBIT CARD|CREDIT CARD)\b/.test(upper)) return "CARD";
  if (/\bPPI|WALLET\b/.test(upper)) return "PPI";
  return upper;
}

export function normaliseDebitStatus(raw: unknown): TriStateDebitStatus {
  if (raw === "DEBITED" || raw === true) return "DEBITED";
  if (raw === "NOT_DEBITED" || raw === false) return "NOT_DEBITED";
  if (typeof raw === "string") {
    const s = raw.toLowerCase().trim();
    if (["debited", "debit", "dr", "withdrawn", "deducted"].includes(s)) return "DEBITED";
    if (["not_debited", "not debited", "failed before debit"].includes(s)) return "NOT_DEBITED";
  }
  return "UNKNOWN";
}

export function normaliseCreditStatus(raw: unknown): TriStateCreditStatus {
  if (raw === "CREDITED") return "CREDITED";
  if (raw === "NOT_CREDITED") return "NOT_CREDITED";
  if (raw === "PENDING") return "PENDING";
  if (typeof raw === "string") {
    const s = raw.toLowerCase().trim();
    if (["credited", "credit", "cr", "received", "settled"].includes(s)) return "CREDITED";
    if (["not_credited", "not credited", "uncredited", "failed"].includes(s)) return "NOT_CREDITED";
    if (["pending", "in process", "processing"].includes(s)) return "PENDING";
  }
  return "UNKNOWN";
}

export function normaliseReversalStatus(raw: unknown): TriStateReversalStatus {
  if (raw === "REVERSED") return "REVERSED";
  if (raw === "NOT_REVERSED") return "NOT_REVERSED";
  if (raw === "PENDING") return "PENDING";
  if (typeof raw === "string") {
    const s = raw.toLowerCase().trim();
    if (["reversed", "refunded", "reversal done", "credited back"].includes(s)) return "REVERSED";
    if (["not_reversed", "not reversed", "no reversal", "unreversed"].includes(s)) return "NOT_REVERSED";
    if (["pending", "awaited", "awaiting"].includes(s)) return "PENDING";
  }
  return "UNKNOWN";
}
