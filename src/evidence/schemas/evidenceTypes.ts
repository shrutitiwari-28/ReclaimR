export type EvidenceKind =
  | "SCREENSHOT"
  | "PDF_STATEMENT"
  | "PDF_RECEIPT"
  | "SMS_TEXT"
  | "EMAIL_TEXT"
  | "OTHER_DOC";

export type EvidenceIngestStatus =
  | "READY"
  | "NEEDS_OCR"
  | "PASSWORD_PROTECTED"
  | "CORRUPTED"
  | "UNSUPPORTED";

export type ExtractionMethod =
  | "GEMINI_VISION"
  | "GEMINI_TEXT"
  | "PDF_TEXT"
  | "REGEX_PARSER"
  | "MANUAL_USER";

export type TriStateDebitStatus = "DEBITED" | "NOT_DEBITED" | "UNKNOWN";
export type TriStateCreditStatus = "CREDITED" | "NOT_CREDITED" | "PENDING" | "UNKNOWN";
export type TriStateReversalStatus = "REVERSED" | "NOT_REVERSED" | "PENDING" | "UNKNOWN";

export type FieldVerificationStatus =
  | "UNVERIFIED"
  | "AI_EXTRACTED"
  | "USER_CONFIRMED"
  | "USER_CORRECTED"
  | "CONFLICTED";

export interface EvidenceItem {
  evidenceId: string;
  caseId?: string;
  transactionRefKey?: string;
  kind: EvidenceKind;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256Hash: string;
  isDuplicateOfEvidenceId: string | null;
  ingestStatus: EvidenceIngestStatus;
  ingestMessage?: string;
  extractedTextPreview?: string;
  uploadedAt: string;
}

export interface ExtractedTransactionFields {
  amountInr: number | null;
  rawAmountText: string | null;
  transactionDateTime: string | null;
  transactionDate: string | null;
  rawDateTimeText: string | null;
  transactionId: string | null;
  utrOrRrn: string | null;
  upiRef: string | null;
  paymentMethod: string | null;
  rawPaymentMethodText: string | null;
  debitStatus: TriStateDebitStatus;
  creditStatus: TriStateCreditStatus;
  reversalStatus: TriStateReversalStatus;
  reversalDate: string | null;
  bankOrProvider: string | null;
  maskedAccountRef: string | null;
  merchantOrBeneficiary: string | null;
  evidenceSource: string;
  extractionMethod: ExtractionMethod;
}

export interface FieldCorrectionEntry {
  changedAt: string;
  previousValue: unknown;
  nextValue: unknown;
  actor: "USER";
  note?: string;
}

export interface FieldProvenanceRecord {
  fieldPath: keyof ExtractedTransactionFields | string;
  evidenceId: string;
  sourceLabel: string;
  rawValue: unknown;
  normalisedValue: unknown;
  extractionMethod: ExtractionMethod;
  extractedAt: string;
  confidence: number | null;
  isAuthenticityProof: false;
  verificationStatus: FieldVerificationStatus;
  correctionHistory: FieldCorrectionEntry[];
}

export interface EvidenceConflict {
  conflictId: string;
  fieldPath: string;
  severity: "INFO" | "REVIEW_NEEDED";
  valuesByEvidence: Array<{
    evidenceId: string;
    sourceLabel: string;
    value: unknown;
  }>;
  verificationPrompt: string;
}

export interface MatchedEvidenceGroup {
  groupId: string;
  evidenceIds: string[];
  matchedOn: string[];
}

export interface UnresolvedFact {
  fieldPath: string;
  reason: string;
}

export interface ReconciledFieldValue {
  value: unknown;
  chosenEvidenceId?: string;
  isUserConfirmed: boolean;
  hasConflict: boolean;
}

export interface ReconciliationReport {
  matchedGroups: MatchedEvidenceGroup[];
  duplicateEvidenceIds: string[];
  conflicts: EvidenceConflict[];
  unresolvedFacts: UnresolvedFact[];
  reconciledFacts: Record<string, ReconciledFieldValue>;
}

export type ChecklistRequirementLevel =
  | "REQUIRED"
  | "RECOMMENDED"
  | "OPTIONAL"
  | "NOT_APPLICABLE";

export interface ChecklistItem {
  fieldKey: string;
  label: string;
  requirement: ChecklistRequirementLevel;
  satisfied: boolean;
  reason: string;
}

export interface EvidenceCompletenessChecklist {
  channelOrSubtype: string;
  isBlocked: boolean;
  items: ChecklistItem[];
}

export type TimelineEventType =
  | "PAYMENT_INITIATED"
  | "AMOUNT_DEBITED"
  | "BENEFICIARY_NOT_CREDITED"
  | "COMPLAINT_RAISED"
  | "BANK_RESPONSE_RECEIVED"
  | "REVERSAL_RECEIVED"
  | "EVIDENCE_UPLOADED";

export interface TimelineEvent {
  eventId: string;
  timestampOrDate: string;
  isExactTime: boolean;
  eventType: TimelineEventType;
  summary: string;
  sourceType: "EVIDENCE_ITEM" | "USER_ENTERED";
  sourceRefId: string;
}

export interface EvidenceSummaryExport {
  generatedAt: string;
  isGeneratedSummary: true;
  caseId?: string;
  transactionRefKey?: string;
  evidenceIndex: Array<{
    evidenceId: string;
    kind: EvidenceKind;
    fileName?: string;
    sha256Hash: string;
    ingestStatus: EvidenceIngestStatus;
    isDuplicateOfEvidenceId: string | null;
    uploadedAt: string;
  }>;
  reconciledFacts: Record<string, ReconciledFieldValue>;
  conflicts: EvidenceConflict[];
  unresolvedFacts: UnresolvedFact[];
  checklist: EvidenceCompletenessChecklist;
  timeline: TimelineEvent[];
}
