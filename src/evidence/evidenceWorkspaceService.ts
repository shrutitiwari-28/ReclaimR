import { get, set } from "idb-keyval";
import type { ClaimInput, TxnType } from "../engine/ruleEngine.ts";
import { buildContextualChecklist } from "./checklist/completenessService.ts";
import { buildEvidenceSummaryExport, serializeEvidenceSummaryJson } from "./export/evidenceSummaryExport.ts";
import { extractTransactionFromEvidence, type RawExtractionHints } from "./extraction/extractionService.ts";
import { ingestEvidenceBatch, type RawEvidenceInput } from "./ingestion/ingestionService.ts";
import {
  applyUserCorrection,
  buildProvenanceRecords,
  confirmProvenanceField
} from "./provenance/provenanceStore.ts";
import { reconcileEvidence } from "./reconciliation/reconciliationService.ts";
import type {
  EvidenceCompletenessChecklist,
  EvidenceItem,
  EvidenceSummaryExport,
  ExtractedTransactionFields,
  FieldProvenanceRecord,
  ReconciliationReport,
  TimelineEvent
} from "./schemas/evidenceTypes.ts";
import { buildTransactionTimeline, type UserTimelineInput } from "./timeline/timelineBuilder.ts";

const EVIDENCE_SESSION_KEY = "reclaimr_evidence_session_v1";

export interface PersistedEvidenceSession {
  items: EvidenceItem[];
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  userTimelineEvents: UserTimelineInput[];
  updatedAt: string;
}

export interface EvidenceEngineSnapshot {
  items: EvidenceItem[];
  rejected: Array<{ sourceName: string; reason: string }>;
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  reconciliation: ReconciliationReport;
  checklist: EvidenceCompletenessChecklist;
  timeline: TimelineEvent[];
  summaryExport: EvidenceSummaryExport;
  summaryJson: string;
}

export function computeEvidenceSnapshot(params: {
  items: EvidenceItem[];
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  paymentMethodHint?: string | null;
  userTimelineEvents?: UserTimelineInput[];
  caseId?: string;
  transactionRefKey?: string;
}): EvidenceEngineSnapshot {
  const reconciliation = reconcileEvidence(params.items, params.provenanceRecords);
  const reconciledMethod =
    typeof reconciliation.reconciledFacts.paymentMethod?.value === "string"
      ? reconciliation.reconciledFacts.paymentMethod.value
      : null;
  const effectiveMethod = params.paymentMethodHint || reconciledMethod;
  const checklist = buildContextualChecklist(effectiveMethod, reconciliation);
  const timeline = buildTransactionTimeline({
    items: params.items,
    report: reconciliation,
    userEvents: params.userTimelineEvents
  });
  const summaryExport = buildEvidenceSummaryExport({
    items: params.items,
    report: reconciliation,
    checklist,
    timeline,
    caseId: params.caseId,
    transactionRefKey: params.transactionRefKey
  });
  return {
    items: params.items,
    rejected: [],
    extractionsByEvidenceId: params.extractionsByEvidenceId,
    provenanceRecords: params.provenanceRecords,
    reconciliation,
    checklist,
    timeline,
    summaryExport,
    summaryJson: serializeEvidenceSummaryJson(summaryExport)
  };
}

export async function ingestAndExtractBatch(params: {
  inputs: RawEvidenceInput[];
  existingItems: EvidenceItem[];
  existingExtractions: Record<string, ExtractedTransactionFields>;
  existingProvenance: FieldProvenanceRecord[];
  paymentMethodHint?: string | null;
  userTimelineEvents?: UserTimelineInput[];
  hintsByIndex?: Record<number, RawExtractionHints>;
  confidenceByIndex?: Record<number, Partial<Record<string, number | null>>>;
}): Promise<EvidenceEngineSnapshot> {
  const batch = await ingestEvidenceBatch(params.inputs, params.existingItems);
  const allItems = [...params.existingItems, ...batch.items];
  const nextExtractions = { ...params.existingExtractions };
  let nextProvenance = [...params.existingProvenance];

  for (let i = 0; i < batch.items.length; i++) {
    const item = batch.items[i];
    const hints = params.hintsByIndex?.[i] ?? {};
    const extracted = extractTransactionFromEvidence(item, hints);
    nextExtractions[item.evidenceId] = extracted;

    const records = buildProvenanceRecords({
      evidenceId: item.evidenceId,
      sourceLabel: item.fileName || item.kind,
      extracted,
      confidenceByField: params.confidenceByIndex?.[i]
    });
    nextProvenance = [...nextProvenance, ...records];
  }

  const snap = computeEvidenceSnapshot({
    items: allItems,
    extractionsByEvidenceId: nextExtractions,
    provenanceRecords: nextProvenance,
    paymentMethodHint: params.paymentMethodHint,
    userTimelineEvents: params.userTimelineEvents
  });
  return { ...snap, rejected: batch.rejected };
}

export function confirmFieldAndReconcile(params: {
  items: EvidenceItem[];
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  evidenceId: string;
  fieldPath: string;
  paymentMethodHint?: string | null;
  userTimelineEvents?: UserTimelineInput[];
}): EvidenceEngineSnapshot {
  const updatedProvenance = confirmProvenanceField(
    params.provenanceRecords,
    params.evidenceId,
    params.fieldPath
  );
  return computeEvidenceSnapshot({
    items: params.items,
    extractionsByEvidenceId: params.extractionsByEvidenceId,
    provenanceRecords: updatedProvenance,
    paymentMethodHint: params.paymentMethodHint,
    userTimelineEvents: params.userTimelineEvents
  });
}

export function correctFieldAndReconcile(params: {
  items: EvidenceItem[];
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  evidenceId: string;
  fieldPath: string;
  nextNormalisedValue: unknown;
  note?: string;
  paymentMethodHint?: string | null;
  userTimelineEvents?: UserTimelineInput[];
}): EvidenceEngineSnapshot {
  const updatedProvenance = applyUserCorrection(params.provenanceRecords, {
    evidenceId: params.evidenceId,
    fieldPath: params.fieldPath,
    nextNormalisedValue: params.nextNormalisedValue,
    note: params.note
  });
  return computeEvidenceSnapshot({
    items: params.items,
    extractionsByEvidenceId: params.extractionsByEvidenceId,
    provenanceRecords: updatedProvenance,
    paymentMethodHint: params.paymentMethodHint,
    userTimelineEvents: params.userTimelineEvents
  });
}

export function mergeReconciledIntoClaim(
  claim: ClaimInput,
  report: ReconciliationReport
): ClaimInput {
  const next: ClaimInput = { ...claim };
  const amt = report.reconciledFacts.amountInr?.value;
  if (typeof amt === "number" && amt > 0) {
    next.amount = amt;
  }
  const dt = report.reconciledFacts.transactionDate?.value;
  if (typeof dt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dt)) {
    next.date = dt;
  }
  const method = report.reconciledFacts.paymentMethod?.value;
  if (typeof method === "string") {
    const upper = method.toUpperCase();
    if (upper === "IMPS") next.type = "IMPS" as TxnType;
    else if (upper === "ATM") next.type = "ATM" as TxnType;
    else if (upper === "CARD") next.type = "CARD" as TxnType;
    else if (upper === "UPI" && next.type !== "UPI_MERCHANT") {
      next.type = "UPI_P2P" as TxnType;
    }
  }
  const utr =
    report.reconciledFacts.utrOrRrn?.value ||
    report.reconciledFacts.upiRef?.value ||
    report.reconciledFacts.transactionId?.value;
  if (typeof utr === "string" && utr.trim()) {
    next.txnId = utr.trim();
  }
  const rev = report.reconciledFacts.reversalStatus?.value;
  if (rev === "REVERSED") next.reversed = "yes";
  else if (rev === "NOT_REVERSED") next.reversed = "no";

  const revDt = report.reconciledFacts.reversalDate?.value;
  if (typeof revDt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(revDt)) {
    next.reversalDate = revDt;
  }
  return next;
}

export async function saveEvidenceSessionState(
  session: Omit<PersistedEvidenceSession, "updatedAt">
): Promise<void> {
  const payload: PersistedEvidenceSession = {
    ...session,
    updatedAt: new Date().toISOString()
  };
  await set(EVIDENCE_SESSION_KEY, payload);
}

export async function loadEvidenceSessionState(): Promise<PersistedEvidenceSession | null> {
  const saved = await get<PersistedEvidenceSession>(EVIDENCE_SESSION_KEY);
  if (!saved || !Array.isArray(saved.items)) return null;
  return saved;
}
