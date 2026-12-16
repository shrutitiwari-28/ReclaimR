import type {
  EvidenceItem,
  ExtractedTransactionFields,
  ExtractionMethod
} from "../schemas/evidenceTypes.ts";
import {
  normaliseCreditStatus,
  normaliseDebitStatus,
  normaliseInrAmount,
  normaliseIsoDate,
  normalisePaymentMethod,
  normaliseReversalStatus
} from "./normaliser.ts";

export interface RawExtractionHints {
  amount?: string | number | null;
  transactionDate?: string | null;
  transactionDateTime?: string | null;
  transactionId?: string | null;
  utrOrRrn?: string | null;
  upiRef?: string | null;
  paymentMethod?: string | null;
  debitStatus?: string | boolean | null;
  creditStatus?: string | null;
  reversalStatus?: string | null;
  reversalDate?: string | null;
  bankOrProvider?: string | null;
  maskedAccountRef?: string | null;
  merchantOrBeneficiary?: string | null;
  extractionMethod?: ExtractionMethod;
}

function matchFirst(text: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = re.exec(text);
    if (m && m[1]) return m[1].trim();
  }
  return null;
}

export function extractTransactionFromEvidence(
  item: EvidenceItem,
  hints: RawExtractionHints = {}
): ExtractedTransactionFields {
  const text = item.extractedTextPreview || "";
  const method: ExtractionMethod =
    hints.extractionMethod ||
    (item.kind === "SCREENSHOT"
      ? "GEMINI_VISION"
      : item.kind === "PDF_RECEIPT" || item.kind === "PDF_STATEMENT"
        ? "PDF_TEXT"
        : "REGEX_PARSER");

  const rawAmountText =
    hints.amount !== undefined && hints.amount !== null
      ? String(hints.amount)
      : matchFirst(text, [
          /(?:INR|Rs\.?|₹)\s*([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i,
          /\bamount\s*(?:of|:)?\s*(?:INR|Rs\.?|₹)?\s*([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i
        ]);

  const rawDateTimeText =
    hints.transactionDateTime ??
    hints.transactionDate ??
    matchFirst(text, [
      /(\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?)?)/,
      /(\d{1,2}[/-]\d{1,2}[/-]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)/
    ]);

  const utrOrRrn =
    hints.utrOrRrn ??
    matchFirst(text, [
      /\b(?:UTR|RRN)\s*(?:No\.?|Number|#|:)?\s*([A-Za-z0-9]{8,22})\b/i
    ]);

  const upiRef =
    hints.upiRef ??
    matchFirst(text, [
      /\b(?:UPI\s*Ref|UPI\s*Txn\s*ID|Ref\s*No\.?)\s*(?::|#)?\s*([A-Za-z0-9_-]{8,30})\b/i
    ]);

  const transactionId =
    hints.transactionId ??
    matchFirst(text, [
      /\b(?:Txn\s*ID|Transaction\s*ID|Order\s*ID)\s*(?::|#)?\s*([A-Za-z0-9_-]{6,30})\b/i
    ]);

  const rawPaymentMethodText =
    hints.paymentMethod ??
    matchFirst(text, [
      /\b(UPI|IMPS|NEFT|RTGS|NACH|AEPS|ATM|POS|DEBIT\s*CARD|CREDIT\s*CARD|WALLET|PPI)\b/i
    ]);

  const maskedAccountRef =
    hints.maskedAccountRef ??
    matchFirst(text, [
      /\b(?:A\/c|Acct|Account|Card)\s*(?:No\.?|ending\s*with)?\s*([X*]{2,}[0-9]{3,4}|[0-9]{2,4}[X*]{2,}[0-9]{3,4})\b/i
    ]);

  const bankOrProvider =
    hints.bankOrProvider ??
    matchFirst(text, [
      /\b(SBI|HDFC|ICICI|AXIS|KOTAK|PNB|BOB|CANARA|INDUSIND|YES\s*BANK|PAYTM|PHONEPE|GPAY|GOOGLE\s*PAY|AMAZON\s*PAY)\b/i
    ]);

  const merchantOrBeneficiary =
    hints.merchantOrBeneficiary ??
    matchFirst(text, [
      /\b(?:to|paid\s+to|merchant|beneficiary)\s+([A-Za-z0-9&._ -]{3,40}?)(?=\s+(?:on|via|utr|rrn|ref|for|at)\b|$)/i
    ]);

  const inferredDebit =
    hints.debitStatus !== undefined && hints.debitStatus !== null
      ? hints.debitStatus
      : /\b(debited|debit|dr|deducted)\b/i.test(text)
        ? "DEBITED"
        : "UNKNOWN";

  const inferredCredit =
    hints.creditStatus !== undefined && hints.creditStatus !== null
      ? hints.creditStatus
      : /\b(not\s+credited|uncredited|failed\s+to\s+credit)\b/i.test(text)
        ? "NOT_CREDITED"
        : /\b(credited|credit\s+confirmed|settled)\b/i.test(text)
          ? "CREDITED"
          : "UNKNOWN";

  const inferredReversal =
    hints.reversalStatus !== undefined && hints.reversalStatus !== null
      ? hints.reversalStatus
      : /\b(reversed|refunded|reversal\s+completed)\b/i.test(text)
        ? "REVERSED"
        : /\b(not\s+reversed|reversal\s+pending|awaiting\s+reversal)\b/i.test(text)
          ? "NOT_REVERSED"
          : "UNKNOWN";

  const reversalDate = hints.reversalDate
    ? normaliseIsoDate(hints.reversalDate)
    : null;

  return {
    amountInr: normaliseInrAmount(rawAmountText),
    rawAmountText,
    transactionDateTime: rawDateTimeText ? rawDateTimeText.trim() : null,
    transactionDate: normaliseIsoDate(rawDateTimeText),
    rawDateTimeText,
    transactionId: transactionId ? transactionId.trim() : null,
    utrOrRrn: utrOrRrn ? utrOrRrn.trim() : null,
    upiRef: upiRef ? upiRef.trim() : null,
    paymentMethod: normalisePaymentMethod(rawPaymentMethodText),
    rawPaymentMethodText,
    debitStatus: normaliseDebitStatus(inferredDebit),
    creditStatus: normaliseCreditStatus(inferredCredit),
    reversalStatus: normaliseReversalStatus(inferredReversal),
    reversalDate,
    bankOrProvider: bankOrProvider ? bankOrProvider.trim() : null,
    maskedAccountRef: maskedAccountRef ? maskedAccountRef.trim() : null,
    merchantOrBeneficiary: merchantOrBeneficiary ? merchantOrBeneficiary.trim() : null,
    evidenceSource: item.fileName || item.kind,
    extractionMethod: method
  };
}
