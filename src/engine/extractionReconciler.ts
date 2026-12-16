import type { ClaimInput, TxnType } from "./ruleEngine.ts";
import type {
  FieldProvenance,
  ProvenanceAuditEntry
} from "../components/EvidenceAndHistory.tsx";

const VALID_TXN_TYPES = new Set<TxnType>([
  "UPI_P2P",
  "IMPS",
  "UPI_MERCHANT",
  "ATM",
  "CARD"
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ParsedExtraction {
  type: TxnType | null;
  date: string | null;
  amount: number | null;
  bank: string | null;
  txnId: string | null;
  confidence: Record<string, number>;
  fallbackToManual: boolean;
}

export interface ExtractionConflict {
  field: "type" | "date" | "amount" | "bank" | "txnId";
  currentValue: string;
  extractedValue: string;
  reason: "confirmed" | "manually_edited";
}

export interface ReconcileExtractionResult {
  nextClaim: ClaimInput;
  nextProvenance: Record<string, FieldProvenance>;
  appliedFields: string[];
  conflicts: ExtractionConflict[];
  newAuditEntries: ProvenanceAuditEntry[];
}

export interface ExtractionRequestResult {
  ok: boolean;
  data: ParsedExtraction;
  errorMessage: string | null;
  retryable: boolean;
}

export function emptyExtraction(): ParsedExtraction {
  return {
    type: null,
    date: null,
    amount: null,
    bank: null,
    txnId: null,
    confidence: {},
    fallbackToManual: true
  };
}

export function parseExtractionPayload(raw: unknown): ParsedExtraction {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return emptyExtraction();
  }
  const obj = raw as Record<string, unknown>;

  const type =
    typeof obj.type === "string" && VALID_TXN_TYPES.has(obj.type as TxnType)
      ? (obj.type as TxnType)
      : null;

  const date =
    typeof obj.date === "string" && ISO_DATE_RE.test(obj.date.trim())
      ? obj.date.trim()
      : null;

  const amount =
    typeof obj.amount === "number" && Number.isFinite(obj.amount) && obj.amount >= 0
      ? obj.amount
      : null;

  const bank =
    typeof obj.bank === "string" && obj.bank.trim().length > 0
      ? obj.bank.trim()
      : null;

  const rawTxnId = typeof obj.txn_id === "string" ? obj.txn_id : obj.txnId;
  const txnId =
    typeof rawTxnId === "string" && rawTxnId.trim().length > 0
      ? rawTxnId.trim()
      : null;

  const confidence: Record<string, number> = {};
  if (obj.confidence && typeof obj.confidence === "object" && !Array.isArray(obj.confidence)) {
    for (const [key, val] of Object.entries(obj.confidence as Record<string, unknown>)) {
      if (typeof val === "number" && Number.isFinite(val) && val >= 0 && val <= 1) {
        confidence[key === "txn_id" ? "txnId" : key] = val;
      }
    }
  }

  const hasAnyField = Boolean(type || date || amount !== null || bank || txnId);
  const fallbackToManual =
    typeof obj.fallbackToManual === "boolean" ? obj.fallbackToManual : !hasAnyField;

  return {
    type,
    date,
    amount,
    bank,
    txnId,
    confidence,
    fallbackToManual
  };
}

function normalizeDisplay(val: unknown): string {
  if (val === null || val === undefined || val === "") return "";
  return String(val).trim();
}

export function reconcileExtraction(params: {
  currentClaim: ClaimInput;
  currentProvenance: Record<string, FieldProvenance>;
  manuallyEditedFields: ReadonlySet<string>;
  extracted: ParsedExtraction;
  auditTime: string;
}): ReconcileExtractionResult {
  const { currentClaim, currentProvenance, manuallyEditedFields, extracted, auditTime } = params;
  const nextClaim: ClaimInput = { ...currentClaim };
  const nextProvenance: Record<string, FieldProvenance> = { ...currentProvenance };
  const appliedFields: string[] = [];
  const conflicts: ExtractionConflict[] = [];
  const newAuditEntries: ProvenanceAuditEntry[] = [];

  const candidateFields: Array<{
    key: "type" | "date" | "amount" | "bank" | "txnId";
    extractedVal: string | number | null;
    currentVal: string | number | null | undefined;
    apply: () => void;
  }> = [
    {
      key: "type",
      extractedVal: extracted.type,
      currentVal: currentClaim.type,
      apply: () => {
        if (extracted.type) nextClaim.type = extracted.type;
      }
    },
    {
      key: "date",
      extractedVal: extracted.date,
      currentVal: currentClaim.date,
      apply: () => {
        if (extracted.date) nextClaim.date = extracted.date;
      }
    },
    {
      key: "amount",
      extractedVal: extracted.amount,
      currentVal: currentClaim.amount,
      apply: () => {
        if (extracted.amount !== null) nextClaim.amount = extracted.amount;
      }
    },
    {
      key: "bank",
      extractedVal: extracted.bank,
      currentVal: currentClaim.bank,
      apply: () => {
        if (extracted.bank) nextClaim.bank = extracted.bank;
      }
    },
    {
      key: "txnId",
      extractedVal: extracted.txnId,
      currentVal: currentClaim.txnId,
      apply: () => {
        if (extracted.txnId) nextClaim.txnId = extracted.txnId;
      }
    }
  ];

  for (const item of candidateFields) {
    if (item.extractedVal === null) continue;

    const isConfirmed = currentProvenance[item.key] === "confirmed";
    const isManuallyEdited = manuallyEditedFields.has(item.key);
    const currentStr = normalizeDisplay(item.currentVal);
    const extractedStr = normalizeDisplay(item.extractedVal);

    if (isConfirmed || isManuallyEdited) {
      if (currentStr !== "" && currentStr !== extractedStr) {
        conflicts.push({
          field: item.key,
          currentValue: currentStr,
          extractedValue: extractedStr,
          reason: isConfirmed ? "confirmed" : "manually_edited"
        });
      }
      continue;
    }

    item.apply();
    nextProvenance[item.key] = "extracted";
    appliedFields.push(item.key);
    newAuditEntries.push({
      field: item.key,
      action: "extracted",
      at: auditTime
    });
  }

  return {
    nextClaim,
    nextProvenance,
    appliedFields,
    conflicts,
    newAuditEntries
  };
}

export async function requestExtraction(params: {
  imageBase64: string;
  mimeType: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<ExtractionRequestResult> {
  const fetcher = params.fetcher ?? fetch;
  const timeoutMs = params.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64: params.imageBase64,
        mimeType: params.mimeType
      }),
      signal: controller.signal
    });

    if (res.status === 429) {
      return {
        ok: false,
        data: emptyExtraction(),
        errorMessage:
          "Extraction rate-limited (HTTP 429). Please wait a moment or enter details manually.",
        retryable: true
      };
    }

    if (res.status >= 500) {
      return {
        ok: false,
        data: emptyExtraction(),
        errorMessage: `Extraction service error (HTTP ${res.status}). Confirm or enter details manually.`,
        retryable: true
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        data: emptyExtraction(),
        errorMessage: `Extraction request rejected (HTTP ${res.status}). Confirm or enter details manually.`,
        retryable: false
      };
    }

    let rawJson: unknown;
    try {
      rawJson = await res.json();
    } catch {
      return {
        ok: false,
        data: emptyExtraction(),
        errorMessage:
          "Extraction returned a malformed non-JSON response. Confirm or enter details manually.",
        retryable: false
      };
    }

    if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) {
      return {
        ok: false,
        data: emptyExtraction(),
        errorMessage:
          "Extraction returned an unexpected payload format. Confirm or enter details manually.",
        retryable: false
      };
    }

    return {
      ok: true,
      data: parseExtractionPayload(rawJson),
      errorMessage: null,
      retryable: false
    };
  } catch (err) {
    const isAbort =
      err instanceof Error && (err.name === "AbortError" || err.message.includes("abort"));
    return {
      ok: false,
      data: emptyExtraction(),
      errorMessage: isAbort
        ? "Extraction timed out before the server responded. Confirm or enter details manually."
        : "Extraction endpoint unreachable — confirm or enter details manually.",
      retryable: true
    };
  } finally {
    clearTimeout(timer);
  }
}
