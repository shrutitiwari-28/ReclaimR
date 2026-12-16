import type {
  ClaimOutcomeCode,
  CompensationRecipientRole,
  LegalExplanation,
  VerificationStatus
} from "../schemas/regulatoryTypes.ts";
import {
  evaluateRegulatoryApplicability,
  type RegulatoryClaimContext
} from "./applicabilityService.ts";
import { calculateTatTimeline } from "./tatCalculationService.ts";
import {
  calculatePotentialCompensation,
  type ClaimantRole
} from "./compensationService.ts";
import type { AuditableTatEvaluation } from "../schemas/regulatoryTypes.ts";

export interface BuildAuditableEvaluationInput extends RegulatoryClaimContext {
  claimantRole?: ClaimantRole;
  compensationAlreadyCredited?: boolean | null;
}

export function evaluateAuditableClaim(
  input: BuildAuditableEvaluationInput
): AuditableTatEvaluation {
  const applicability = evaluateRegulatoryApplicability(input);
  const baseRuleVersion = applicability.matchedRule?.ruleVersion ?? "2019.1";
  const baseVerificationStatus: VerificationStatus =
    applicability.matchedRule?.verificationStatus ?? "VERIFIED";

  // Non-applicable or insufficient evidence paths
  if (!applicability.isApplicable || !applicability.matchedRule) {
    const legacyStatusMap: Record<
      ClaimOutcomeCode,
      AuditableTatEvaluation["legacyStatus"]
    > = {
      POTENTIALLY_COVERED_FAILED_TXN: "CLOCK_ACTIVE",
      INSUFFICIENT_EVIDENCE: "INSUFFICIENT_EVIDENCE",
      OUTSIDE_VERIFIED_RULE_SCOPE: "NOT_ELIGIBLE",
      POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT: "OUT_OF_SCOPE_FRAUD",
      MANUAL_REVIEW_REQUIRED: "MANUAL_REVIEW_REQUIRED"
    };

    const explanation: LegalExplanation = {
      whatHappened: input.transactionDate
        ? `Evaluated ${input.paymentSystem ?? "unspecified"} transaction dated ${input.transactionDate} (reversed: ${input.reversed ?? "unspecified"}).`
        : "Evaluated incomplete or out-of-scope payment dispute details.",
      ruleChecked: applicability.matchedRule
        ? `${applicability.matchedRule.ruleId} (${applicability.matchedRule.sourceClause})`
        : applicability.circular,
      whyApplicableOrNot: applicability.reasons.join(" "),
      unverifiedConditions:
        applicability.matchedRule?.manualReviewReasonIfAny
          ? [applicability.matchedRule.manualReviewReasonIfAny]
          : [],
      missingEvidence: applicability.missingFields,
      recommendedNextAction:
        applicability.outcome === "INSUFFICIENT_EVIDENCE"
          ? "Provide missing transaction date, channel, debit confirmation, and reversal status/date."
          : applicability.outcome === "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT"
            ? "Report immediately to the bank/PSP under unauthorised electronic transaction directions rather than treating as an ordinary TAT delay."
            : "Review evidence manually against the official RBI circular or escalate to the bank's grievance officer.",
      sourceCircular: applicability.circular,
      sourceUrl: applicability.sourceUrl
    };

    return {
      outcome: applicability.outcome,
      legacyStatus: legacyStatusMap[applicability.outcome],
      ruleId: applicability.matchedRule?.ruleId ?? null,
      ruleVersion: baseRuleVersion,
      verificationStatus:
        applicability.outcome === "MANUAL_REVIEW_REQUIRED"
          ? "PARTIALLY_VERIFIED"
          : baseVerificationStatus,
      circular: applicability.circular,
      sourceUrl: applicability.sourceUrl,
      tatDays: applicability.matchedRule?.tatValue ?? null,
      transactionDate: input.transactionDate ?? null,
      tatDeadline: null,
      reversalDate: input.reversalDate ?? null,
      calculationEndDate: null,
      daysDelayed: 0,
      ratePerDayInr: applicability.matchedRule?.compensationPerDayInr ?? null,
      potentialCompensationInr: 0,
      isGuaranteedEntitlement: false,
      eligibleRecipient:
        applicability.matchedRule?.eligibleRecipient ??
        ("DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW" as CompensationRecipientRole),
      responsibleParticipantNote:
        "Verify participant responsibility under RBI/2019-20/67.",
      missingFields: applicability.missingFields,
      assumptions: applicability.assumptions,
      explanation
    };
  }

  const rule = applicability.matchedRule;
  const reversedFlag = input.reversed === "yes" ? "yes" : "no";
  const tatResult = calculateTatTimeline({
    transactionDate: input.transactionDate!,
    tatDays: rule.tatValue!,
    reversed: reversedFlag,
    reversalDate: input.reversalDate,
    asOfDate: input.asOfDate
  });

  if (!tatResult.isValid) {
    const explanation: LegalExplanation = {
      whatHappened: `Attempted TAT calculation for ${rule.paymentSystem} transaction on ${input.transactionDate}.`,
      ruleChecked: `${rule.ruleId} (${rule.sourceClause})`,
      whyApplicableOrNot:
        tatResult.validationError ?? "Transaction dates could not be validated for deterministic TAT calculation.",
      unverifiedConditions: [
        "Timeline dates require manual verification before computing delay or potential compensation."
      ],
      missingEvidence: [],
      recommendedNextAction:
        "Check transaction date (T), reversal date (R), and evaluation date formatting (YYYY-MM-DD) and ensure dates are chronologically valid.",
      sourceCircular: applicability.circular,
      sourceUrl: applicability.sourceUrl
    };

    return {
      outcome: "MANUAL_REVIEW_REQUIRED",
      legacyStatus: "MANUAL_REVIEW_REQUIRED",
      ruleId: rule.ruleId,
      ruleVersion: rule.ruleVersion,
      verificationStatus: "PARTIALLY_VERIFIED",
      circular: applicability.circular,
      sourceUrl: applicability.sourceUrl,
      tatDays: rule.tatValue,
      transactionDate: input.transactionDate!,
      tatDeadline: tatResult.tatDeadline,
      reversalDate: input.reversalDate ?? null,
      calculationEndDate: tatResult.calculationEndDate,
      daysDelayed: 0,
      ratePerDayInr: rule.compensationPerDayInr,
      potentialCompensationInr: 0,
      isGuaranteedEntitlement: false,
      eligibleRecipient: rule.eligibleRecipient,
      responsibleParticipantNote:
        "Verify participant responsibility under RBI/2019-20/67.",
      missingFields: [],
      assumptions: applicability.assumptions,
      explanation
    };
  }

  const compResult = calculatePotentialCompensation({
    rule,
    tatResult,
    claimantRole: input.claimantRole,
    compensationAlreadyCredited: input.compensationAlreadyCredited
  });

  const finalOutcome: ClaimOutcomeCode = compResult.requiresManualReview
    ? "MANUAL_REVIEW_REQUIRED"
    : "POTENTIALLY_COVERED_FAILED_TXN";

  let legacyStatus: AuditableTatEvaluation["legacyStatus"] = "CLOCK_ACTIVE";
  if (finalOutcome === "MANUAL_REVIEW_REQUIRED") {
    legacyStatus = "MANUAL_REVIEW_REQUIRED";
  } else if (reversedFlag === "yes") {
    legacyStatus = "REVERSED_CHECK_PENALTY";
  } else if (tatResult.daysDelayed > 0) {
    legacyStatus = "OVERDUE_CLAIM_READY";
  } else {
    legacyStatus = "CLOCK_ACTIVE";
  }

  const combinedAssumptions = [
    ...applicability.assumptions,
    ...compResult.breakdownLines,
    "Potential compensation is an estimate based on entered facts and is not a guaranteed bank or RBI payout."
  ];

  const unverifiedConditions: string[] = [];
  if (compResult.requiresManualReview && compResult.manualReviewReason) {
    unverifiedConditions.push(compResult.manualReviewReason);
  }
  if (rule.manualReviewReasonIfAny) {
    unverifiedConditions.push(rule.manualReviewReasonIfAny);
  }

  const explanation: LegalExplanation = {
    whatHappened:
      reversedFlag === "yes"
        ? `Transaction on ${input.transactionDate} was reported reversed on ${input.reversalDate}; prescribed TAT deadline was ${tatResult.tatDeadline}.`
        : `Transaction on ${input.transactionDate} remains unreversed as of ${tatResult.calculationEndDate}; prescribed TAT deadline was ${tatResult.tatDeadline}.`,
    ruleChecked: `${rule.ruleId} (${rule.sourceClause}, TAT T+${rule.tatValue} calendar days)`,
    whyApplicableOrNot:
      finalOutcome === "MANUAL_REVIEW_REQUIRED"
        ? compResult.manualReviewReason ?? "Manual review required before confirming compensation entitlement."
        : tatResult.daysDelayed > 0
          ? `Elapsed time reached ${tatResult.calculationEndDate}, which is ${tatResult.daysDelayed} calendar day(s) past the T+${rule.tatValue} deadline (${tatResult.tatDeadline}).`
          : `Elapsed time through ${tatResult.calculationEndDate} is within or on the T+${rule.tatValue} deadline (${tatResult.tatDeadline}).`,
    unverifiedConditions,
    missingEvidence: [],
    recommendedNextAction:
      finalOutcome === "MANUAL_REVIEW_REQUIRED"
        ? "Verify recipient/sub-clause details and attach transaction receipt and bank statement when raising the grievance."
        : tatResult.daysDelayed > 0
          ? "Save claim draft, prepare a Level 1 complaint to the bank/PSP Nodal Officer citing RBI/2019-20/67, and track response timelines."
          : "Monitor account reversal up to the TAT deadline and retain transaction evidence if reversal is delayed.",
    sourceCircular: applicability.circular,
    sourceUrl: applicability.sourceUrl
  };

  return {
    outcome: finalOutcome,
    legacyStatus,
    ruleId: rule.ruleId,
    ruleVersion: rule.ruleVersion,
    verificationStatus: finalOutcome === "MANUAL_REVIEW_REQUIRED" ? "PARTIALLY_VERIFIED" : rule.verificationStatus,
    circular: applicability.circular,
    sourceUrl: applicability.sourceUrl,
    tatDays: rule.tatValue,
    transactionDate: input.transactionDate!,
    tatDeadline: tatResult.tatDeadline,
    reversalDate: reversedFlag === "yes" ? input.reversalDate! : null,
    calculationEndDate: tatResult.calculationEndDate,
    daysDelayed: compResult.daysDelayed,
    ratePerDayInr: compResult.ratePerDayInr,
    potentialCompensationInr: compResult.potentialCompensationInr,
    isGuaranteedEntitlement: false,
    eligibleRecipient: compResult.eligibleRecipient,
    responsibleParticipantNote: compResult.responsibleParticipantNote,
    missingFields: [],
    assumptions: combinedAssumptions,
    explanation
  };
}
