import type {
  EvidenceCompletenessChecklist,
  EvidenceItem,
  EvidenceSummaryExport,
  ReconciliationReport,
  TimelineEvent
} from "../schemas/evidenceTypes.ts";

export function buildEvidenceSummaryExport(params: {
  items: EvidenceItem[];
  report: ReconciliationReport;
  checklist: EvidenceCompletenessChecklist;
  timeline: TimelineEvent[];
  caseId?: string;
  transactionRefKey?: string;
  generatedAt?: string;
}): EvidenceSummaryExport {
  return {
    generatedAt: params.generatedAt || new Date().toISOString(),
    isGeneratedSummary: true,
    caseId: params.caseId,
    transactionRefKey: params.transactionRefKey,
    evidenceIndex: params.items.map((item) => ({
      evidenceId: item.evidenceId,
      kind: item.kind,
      fileName: item.fileName,
      sha256Hash: item.sha256Hash,
      ingestStatus: item.ingestStatus,
      isDuplicateOfEvidenceId: item.isDuplicateOfEvidenceId,
      uploadedAt: item.uploadedAt
    })),
    reconciledFacts: params.report.reconciledFacts,
    conflicts: params.report.conflicts,
    unresolvedFacts: params.report.unresolvedFacts,
    checklist: params.checklist,
    timeline: params.timeline
  };
}

export function serializeEvidenceSummaryJson(summary: EvidenceSummaryExport): string {
  return JSON.stringify(summary, null, 2);
}
