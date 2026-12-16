import type {
  CompensationRecipientRole,
  FailedTransactionRule
} from "../schemas/regulatoryTypes.ts";
import type { TatCalculationResult } from "./tatCalculationService.ts";

export type ClaimantRole = "ORIGINATOR" | "BENEFICIARY" | "UNSPECIFIED";

export interface CompensationCalculationInput {
  rule: FailedTransactionRule;
  tatResult: TatCalculationResult;
  claimantRole?: ClaimantRole;
  compensationAlreadyCredited?: boolean | null;
}

export interface CompensationCalculationResult {
  canDetermineAmount: boolean;
  requiresManualReview: boolean;
  manualReviewReason?: string;
  ratePerDayInr: number | null;
  daysDelayed: number;
  potentialCompensationInr: number;
  isGuaranteedEntitlement: false;
  eligibleRecipient: CompensationRecipientRole;
  responsibleParticipantNote: string;
  breakdownLines: string[];
}

function getResponsibleParticipantNote(rule: FailedTransactionRule): string {
  switch (rule.paymentSystem) {
    case "ATM_MICRO_ATM":
      return "Card-issuing bank / Acquirer reconciliation per RBI/2019-20/67 Annex Item 1.";
    case "CARD_TO_CARD":
      return "Remitting / Beneficiary card bank per RBI/2019-20/67 Annex Item 2(a).";
    case "CARD_POS":
    case "CARD_ECOMMERCE":
      return "Card-issuing / Acquiring bank per RBI/2019-20/67 Annex Items 2(b)–2(c).";
    case "IMPS":
    case "UPI_P2P":
      return "Beneficiary bank (auto-reversal by T+1) per RBI/2019-20/67 Annex Items 3 & 4(a).";
    case "UPI_MERCHANT":
      return "Payer PSP / Acquiring bank per RBI/2019-20/67 Annex Item 4(b).";
    case "APBS":
      return "Beneficiary bank per RBI/2019-20/67 Annex Item 6.";
    case "NACH":
      return rule.incidentSubtype === "NACH_DEBIT_DESPITE_REVOCATION"
        ? "Customer's bank (debited despite revoked mandate) per RBI/2019-20/67 Annex Item 7(b)."
        : "Beneficiary / Sponsor bank per RBI/2019-20/67 Annex Item 7(a).";
    default:
      return "Authorised payment system participant(s) per RBI/2019-20/67 (verify exact participant role).";
  }
}

export function calculatePotentialCompensation(
  input: CompensationCalculationInput
): CompensationCalculationResult {
  const { rule, tatResult } = input;
  const responsibleParticipantNote = getResponsibleParticipantNote(rule);
  const breakdownLines: string[] = [];

  if (!tatResult.isValid) {
    return {
      canDetermineAmount: false,
      requiresManualReview: true,
      manualReviewReason: tatResult.validationError ?? "Timeline validation failed.",
      ratePerDayInr: rule.compensationPerDayInr,
      daysDelayed: 0,
      potentialCompensationInr: 0,
      isGuaranteedEntitlement: false,
      eligibleRecipient: rule.eligibleRecipient,
      responsibleParticipantNote,
      breakdownLines: [
        `Timeline validation failed: ${tatResult.validationError ?? "Invalid dates"}.`
      ]
    };
  }

  if (rule.compensationPerDayInr === null || rule.compensationPerDayInr < 0) {
    return {
      canDetermineAmount: false,
      requiresManualReview: true,
      manualReviewReason: `Rule ${rule.ruleId} does not define a verified daily compensation rate.`,
      ratePerDayInr: null,
      daysDelayed: tatResult.daysDelayed,
      potentialCompensationInr: 0,
      isGuaranteedEntitlement: false,
      eligibleRecipient: rule.eligibleRecipient,
      responsibleParticipantNote,
      breakdownLines: [
        `Rule ${rule.ruleId} has no verified compensation rate; manual review required.`
      ]
    };
  }

  if (input.compensationAlreadyCredited === true) {
    return {
      canDetermineAmount: true,
      requiresManualReview: false,
      ratePerDayInr: rule.compensationPerDayInr,
      daysDelayed: tatResult.daysDelayed,
      potentialCompensationInr: 0,
      isGuaranteedEntitlement: false,
      eligibleRecipient: rule.eligibleRecipient,
      responsibleParticipantNote,
      breakdownLines: [
        "User indicated statutory delay compensation has already been credited; remaining potential claim is ₹0."
      ]
    };
  }

  const daysDelayed = tatResult.daysDelayed;
  const potentialCompensationInr = daysDelayed * rule.compensationPerDayInr;

  breakdownLines.push(`Rule checked: ${rule.ruleId} (${rule.sourceClause}).`);
  breakdownLines.push(
    `Prescribed TAT: T+${tatResult.tatDays} calendar day(s) -> Deadline: ${tatResult.tatDeadline}.`
  );
  breakdownLines.push(
    `Evaluation end date: ${tatResult.calculationEndDate} -> Delay beyond TAT: ${daysDelayed} calendar day(s).`
  );
  breakdownLines.push(
    `Potential compensation: ${daysDelayed} day(s) × ₹${rule.compensationPerDayInr}/day = ₹${potentialCompensationInr} (potential figure, not a guaranteed entitlement).`
  );

  // Flag recipient nuance if delay > 0 and rule points to BENEFICIARY or manual determination
  if (daysDelayed > 0 && rule.eligibleRecipient === "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW") {
    return {
      canDetermineAmount: false,
      requiresManualReview: true,
      manualReviewReason:
        rule.manualReviewReasonIfAny ??
        "Eligible compensation recipient (originator vs. beneficiary) requires manual verification under RBI/2019-20/67.",
      ratePerDayInr: rule.compensationPerDayInr,
      daysDelayed,
      potentialCompensationInr,
      isGuaranteedEntitlement: false,
      eligibleRecipient: rule.eligibleRecipient,
      responsibleParticipantNote,
      breakdownLines
    };
  }

  if (
    daysDelayed > 0 &&
    rule.eligibleRecipient === "BENEFICIARY" &&
    input.claimantRole === "ORIGINATOR"
  ) {
    breakdownLines.push(
      "Note: Annex designates beneficiary credit compensation for uncredited credit-push transfers; if funds were never reversed to originator, verify reversal vs. beneficiary credit treatment."
    );
  }

  return {
    canDetermineAmount: true,
    requiresManualReview: false,
    ratePerDayInr: rule.compensationPerDayInr,
    daysDelayed,
    potentialCompensationInr,
    isGuaranteedEntitlement: false,
    eligibleRecipient: rule.eligibleRecipient,
    responsibleParticipantNote,
    breakdownLines
  };
}
