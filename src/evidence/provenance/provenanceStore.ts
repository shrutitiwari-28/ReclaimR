import type {
  ExtractedTransactionFields,
  FieldProvenanceRecord
} from "../schemas/evidenceTypes.ts";

const TRACKED_FIELDS: Array<keyof ExtractedTransactionFields> = [
  "amountInr",
  "transactionDate",
  "transactionDateTime",
  "transactionId",
  "utrOrRrn",
  "upiRef",
  "paymentMethod",
  "debitStatus",
  "creditStatus",
  "reversalStatus",
  "reversalDate",
  "bankOrProvider",
  "maskedAccountRef",
  "merchantOrBeneficiary"
];

function clampConfidence(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return Math.round(value * 1000) / 1000;
}

export function buildProvenanceRecords(params: {
  evidenceId: string;
  sourceLabel: string;
  extracted: ExtractedTransactionFields;
  confidenceByField?: Partial<Record<string, number | null>>;
  extractedAt?: string;
}): FieldProvenanceRecord[] {
  const timestamp = params.extractedAt || new Date().toISOString();
  const records: FieldProvenanceRecord[] = [];

  for (const field of TRACKED_FIELDS) {
    const normalisedValue = params.extracted[field];
    let rawValue: unknown = normalisedValue;
    if (field === "amountInr") rawValue = params.extracted.rawAmountText ?? normalisedValue;
    if (field === "transactionDate" || field === "transactionDateTime") {
      rawValue = params.extracted.rawDateTimeText ?? normalisedValue;
    }
    if (field === "paymentMethod") {
      rawValue = params.extracted.rawPaymentMethodText ?? normalisedValue;
    }

    const hasValue =
      normalisedValue !== null &&
      normalisedValue !== undefined &&
      normalisedValue !== "UNKNOWN";

    records.push({
      fieldPath: field,
      evidenceId: params.evidenceId,
      sourceLabel: params.sourceLabel,
      rawValue,
      normalisedValue,
      extractionMethod: params.extracted.extractionMethod,
      extractedAt: timestamp,
      confidence: clampConfidence(params.confidenceByField?.[field]),
      isAuthenticityProof: false,
      verificationStatus: hasValue ? "AI_EXTRACTED" : "UNVERIFIED",
      correctionHistory: []
    });
  }

  return records;
}

export function confirmProvenanceField(
  records: FieldProvenanceRecord[],
  evidenceId: string,
  fieldPath: string
): FieldProvenanceRecord[] {
  return records.map((rec) => {
    if (rec.evidenceId !== evidenceId || rec.fieldPath !== fieldPath) return rec;
    if (rec.verificationStatus === "USER_CORRECTED") return rec;
    return {
      ...rec,
      verificationStatus: "USER_CONFIRMED"
    };
  });
}

export function applyUserCorrection(
  records: FieldProvenanceRecord[],
  params: {
    evidenceId: string;
    fieldPath: string;
    nextNormalisedValue: unknown;
    note?: string;
    changedAt?: string;
  }
): FieldProvenanceRecord[] {
  const changedAt = params.changedAt || new Date().toISOString();
  return records.map((rec) => {
    if (rec.evidenceId !== params.evidenceId || rec.fieldPath !== params.fieldPath) {
      return rec;
    }
    const previousValue = rec.normalisedValue;
    return {
      ...rec,
      normalisedValue: params.nextNormalisedValue,
      verificationStatus: "USER_CORRECTED",
      correctionHistory: [
        ...rec.correctionHistory,
        {
          changedAt,
          previousValue,
          nextValue: params.nextNormalisedValue,
          actor: "USER",
          note: params.note
        }
      ]
    };
  });
}
