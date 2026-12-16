export type VerificationStatus = "VERIFIED" | "PARTIALLY_VERIFIED" | "UNVERIFIED";

export type SourceStatus = "ACTIVE" | "AMENDED" | "SUPERSEDED" | "HISTORICAL";

export type ProvenanceLabel =
  | "Verified rule"
  | "User-provided"
  | "AI-extracted"
  | "Missing information"
  | "Unverified assumption";

export interface RegulatorySourceRecord {
  id: string;
  title: string;
  referenceNumber: string;
  issuingAuthority: string;
  publicationDate: string;
  effectiveDate: string;
  effectiveTo?: string;
  relevantClauses: string[];
  officialUrl: string;
  lastVerifiedDate: string;
  status: SourceStatus;
  relatedDocuments?: string[];
}

export type PaymentChannelCode =
  | "ATM_MICRO_ATM"
  | "CARD_TO_CARD"
  | "CARD_POS"
  | "CARD_ECOMMERCE"
  | "IMPS"
  | "UPI_P2P"
  | "UPI_MERCHANT"
  | "AEPS"
  | "APBS"
  | "NACH"
  | "PPI_OFF_US"
  | "PPI_ON_US";

export type IncidentSubtypeCode =
  | "CASH_NOT_DISPENSED_AFTER_DEBIT"
  | "CARD_TO_CARD_BENEFICIARY_NOT_CREDITED"
  | "POS_NO_MERCHANT_CONFIRMATION"
  | "ECOMMERCE_NO_MERCHANT_CONFIRMATION"
  | "IMPS_BENEFICIARY_NOT_CREDITED"
  | "UPI_P2P_BENEFICIARY_NOT_CREDITED"
  | "UPI_MERCHANT_NO_CONFIRMATION"
  | "AEPS_DEBIT_UNCREDITED_OR_UNCONFIRMED"
  | "APBS_BENEFICIARY_CREDIT_DELAYED"
  | "NACH_CREDIT_OR_REVERSAL_DELAYED"
  | "NACH_DEBIT_DESPITE_REVOCATION"
  | "PPI_OFF_US_DEBIT_UNREVERSED"
  | "PPI_ON_US_DEBIT_UNREVERSED";

export type TatUnit = "CALENDAR_DAYS" | "RAIL_SPECIFIC";

export type CompensationRecipientRole =
  | "ORIGINATOR_OR_ACCOUNT_HOLDER"
  | "BENEFICIARY"
  | "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW"
  | "NONE";

export interface FailedTransactionRule {
  ruleId: string;
  ruleVersion: string;
  sourceId: string;
  sourceClause: string;
  paymentSystem: PaymentChannelCode;
  incidentSubtype: IncidentSubtypeCode;
  description: string;
  tatValue: number | null;
  tatUnit: TatUnit;
  compensationPerDayInr: number | null;
  eligibleRecipient: CompensationRecipientRole;
  requiresDomesticScope: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  verificationStatus: VerificationStatus;
  lastReviewedDate: string;
  manualReviewReasonIfAny?: string;
}

export interface OmbudsmanSchemeRule {
  schemeId: "RB_IOS_2021" | "RB_IOS_2026";
  sourceId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  defaultResponseWaitDays: number;
  filingWindowDaysAfterExpiryOrLastComm: number;
  requiresPriorComplaintToRegulatedEntity: boolean;
  requiresProofOfPriorComplaint: boolean;
  verificationStatus: VerificationStatus;
  lastReviewedDate: string;
  transitionNotes: string[];
}

export type ClaimOutcomeCode =
  | "POTENTIALLY_COVERED_FAILED_TXN"
  | "INSUFFICIENT_EVIDENCE"
  | "OUTSIDE_VERIFIED_RULE_SCOPE"
  | "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT"
  | "MANUAL_REVIEW_REQUIRED";

export interface LegalExplanation {
  whatHappened: string;
  ruleChecked: string;
  whyApplicableOrNot: string;
  unverifiedConditions: string[];
  missingEvidence: string[];
  recommendedNextAction: string;
  sourceCircular: string;
  sourceUrl: string;
}

export interface AuditableTatEvaluation {
  outcome: ClaimOutcomeCode;
  legacyStatus:
    | "OVERDUE_CLAIM_READY"
    | "CLOCK_ACTIVE"
    | "REVERSED_CHECK_PENALTY"
    | "INSUFFICIENT_EVIDENCE"
    | "NOT_ELIGIBLE"
    | "OUT_OF_SCOPE_FRAUD"
    | "MANUAL_REVIEW_REQUIRED";
  ruleId: string | null;
  ruleVersion: string;
  verificationStatus: VerificationStatus;
  circular: string;
  sourceUrl: string;
  tatDays: number | null;
  transactionDate: string | null;
  tatDeadline: string | null;
  reversalDate: string | null;
  calculationEndDate: string | null;
  daysDelayed: number;
  ratePerDayInr: number | null;
  potentialCompensationInr: number;
  isGuaranteedEntitlement: false;
  eligibleRecipient: CompensationRecipientRole;
  responsibleParticipantNote: string;
  missingFields: string[];
  assumptions: string[];
  explanation: LegalExplanation;
}
