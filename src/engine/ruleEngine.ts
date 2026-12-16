import type { IncidentSubtypeCode, PaymentChannelCode } from "../regulatory/schemas/regulatoryTypes.ts";
import { evaluateAuditableClaim } from "../regulatory/services/regulatoryExplanationService.ts";

export type TxnType = "UPI_P2P" | "IMPS" | "UPI_MERCHANT" | "ATM" | "CARD";
export type ReversalAnswer = "yes" | "no" | "unsure";

export interface ClaimInput {
  type?: TxnType | null;
  incidentSubtype?: IncidentSubtypeCode | null;
  date?: string | null;
  amount?: number | null;
  bank?: string | null;
  txnId?: string | null;
  senderDebited?: boolean | null;
  beneficiaryCredited?: boolean | null;
  customerAttributableFailure?: boolean | null;
  unauthorizedFraud?: boolean | null;
  isDomestic?: boolean | null;
  reversed: ReversalAnswer;
  reversalDate?: string | null;
  compensationCredited?: boolean | null;
  asOfDate?: string;
}

export type ClaimStatus =
  | "OVERDUE_CLAIM_READY"
  | "CLOCK_ACTIVE"
  | "REVERSED_CHECK_PENALTY"
  | "INSUFFICIENT_EVIDENCE"
  | "NOT_ELIGIBLE"
  | "OUT_OF_SCOPE_FRAUD"
  | "MANUAL_REVIEW_REQUIRED";

export interface ClaimEvaluation {
  status: ClaimStatus;
  outcome: ReturnType<typeof evaluateAuditableClaim>["outcome"];
  verificationStatus: ReturnType<typeof evaluateAuditableClaim>["verificationStatus"];
  ruleId: string | null;
  sourceUrl: string;
  eligibleRecipient: ReturnType<typeof evaluateAuditableClaim>["eligibleRecipient"];
  isGuaranteedEntitlement: false;
  explanation: ReturnType<typeof evaluateAuditableClaim>["explanation"];
  circular: string;
  tatDays: number | null;
  deadline: string | null;
  calculationEndDate: string | null;
  lateDays: number;
  compensationInr: number;
  missingFields: string[];
  assumptions: string[];
}

function mapTxnTypeToChannel(type?: TxnType | null): PaymentChannelCode | null {
  switch (type) {
    case "UPI_P2P":
      return "UPI_P2P";
    case "IMPS":
      return "IMPS";
    case "UPI_MERCHANT":
      return "UPI_MERCHANT";
    case "ATM":
      return "ATM_MICRO_ATM";
    case "CARD":
      return "CARD_ECOMMERCE";
    default:
      return null;
  }
}

export function evaluateClaim(input: ClaimInput): ClaimEvaluation {
  const audit = evaluateAuditableClaim({
    paymentSystem: mapTxnTypeToChannel(input.type),
    incidentSubtype: input.incidentSubtype ?? undefined,
    transactionDate: input.date,
    amountInr: input.amount,
    isDomestic: input.isDomestic,
    senderDebited: input.senderDebited,
    beneficiaryCredited: input.beneficiaryCredited,
    customerAttributableFailure: input.customerAttributableFailure,
    unauthorizedOrFraud: input.unauthorizedFraud,
    reversed: input.reversed,
    reversalDate: input.reversalDate,
    compensationAlreadyCredited: input.compensationCredited,
    asOfDate: input.asOfDate
  });

  // Preserve exact backward-compatible compensation figures for legacy P2P/IMPS credit-push channels when overdue
  const legacyCompensationInr =
    audit.outcome === "MANUAL_REVIEW_REQUIRED" &&
    (input.type === "UPI_P2P" || input.type === "IMPS") &&
    audit.daysDelayed > 0 &&
    audit.ratePerDayInr !== null
      ? audit.daysDelayed * audit.ratePerDayInr
      : audit.potentialCompensationInr;

  const resolvedStatus: ClaimStatus =
    audit.legacyStatus === "MANUAL_REVIEW_REQUIRED" &&
    (input.type === "UPI_P2P" || input.type === "IMPS") &&
    audit.daysDelayed > 0
      ? input.reversed === "yes"
        ? "REVERSED_CHECK_PENALTY"
        : "OVERDUE_CLAIM_READY"
      : audit.legacyStatus;

  const assumptions = [...audit.assumptions];
  if (audit.outcome === "MANUAL_REVIEW_REQUIRED" && audit.eligibleRecipient === "BENEFICIARY") {
    assumptions.push(
      "Note: Under RBI/2019-20/67 Annex for credit-push transfers, beneficiary credit compensation vs. originator reversal requires verification."
    );
  }

  return {
    status: resolvedStatus,
    outcome: audit.outcome,
    verificationStatus: audit.verificationStatus,
    ruleId: audit.ruleId,
    sourceUrl: audit.sourceUrl,
    eligibleRecipient: audit.eligibleRecipient,
    isGuaranteedEntitlement: false,
    explanation: audit.explanation,
    circular: audit.circular,
    tatDays: audit.tatDays,
    deadline: audit.tatDeadline,
    calculationEndDate: audit.calculationEndDate,
    lateDays: audit.daysDelayed,
    compensationInr: legacyCompensationInr,
    missingFields: audit.missingFields,
    assumptions
  };
}
