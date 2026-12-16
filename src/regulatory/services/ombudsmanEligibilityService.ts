import {
  RB_IOS_2026_TRANSITION_DATE,
  selectOmbudsmanScheme
} from "../datasets/ombudsmanRules.ts";
import type { OmbudsmanSchemeRule } from "../schemas/regulatoryTypes.ts";
import { getSourceById } from "../sources/sourceRegistry.ts";
import {
  addCalendarDays,
  diffCalendarDays,
  formatUtcCalendarDate,
  parseUtcCalendarDate
} from "./tatCalculationService.ts";

export type OmbudsmanEligibilityOutcome =
  | "POTENTIALLY_ELIGIBLE"
  | "NOT_YET_ELIGIBLE"
  | "POTENTIALLY_TIME_BARRED"
  | "ENTITY_COVERAGE_UNVERIFIED"
  | "INSUFFICIENT_INFORMATION"
  | "MANUAL_LEGAL_REVIEW_REQUIRED";

export interface OmbudsmanEligibilityInput {
  entityName?: string | null;
  entityCoveredByScheme?: boolean | null;
  submittedComplaintToEntity?: boolean | null;
  hasProofOfPriorComplaint?: boolean | null;
  entityComplaintDate?: string | null;
  entityLastCommunicationDate?: string | null;
  receivedDissatisfiedResponse?: boolean | null;
  applicableResponseWaitDays?: number | null;
  complaintReceivedOrFilingDate?: string | null;
  isAppealFrom2021Decision?: boolean;
  isAwardExecutionUnder2021?: boolean;
  pendingOrDecidedInProhibitedForum?: boolean | null;
  hasExclusionOrNonMaintainabilityGround?: boolean | null;
  asOfDate?: string | null;
}

export interface OmbudsmanEligibilityResult {
  outcome: OmbudsmanEligibilityOutcome;
  applicableScheme: OmbudsmanSchemeRule["schemeId"];
  schemeEffectiveDate: string;
  transitionDate: string;
  sourceUrl: string;
  isGuaranteedAcceptability: false;
  earliestEligibleFilingDate: string | null;
  filingDeadlineDate: string | null;
  missingInformation: string[];
  reasons: string[];
  assumptions: string[];
}

export function evaluateOmbudsmanEligibility(
  input: OmbudsmanEligibilityInput
): OmbudsmanEligibilityResult {
  const referenceDate =
    input.complaintReceivedOrFilingDate ||
    input.asOfDate ||
    formatUtcCalendarDate(new Date());

  const scheme = selectOmbudsmanScheme({
    complaintReceivedDate: referenceDate,
    isAppealFrom2021Decision: input.isAppealFrom2021Decision,
    isAwardExecutionUnder2021: input.isAwardExecutionUnder2021
  });

  const source = getSourceById(scheme.sourceId);
  const sourceUrl =
    source?.officialUrl ?? "https://rbidocs.rbi.org.in/rdocs/content/pdfs/SCHEME16012026_A.pdf";

  const missingInformation: string[] = [];
  const reasons: string[] = [];
  const assumptions: string[] = [
    "Ombudsman grievance response and filing clocks are distinct from the RBI/2019-20/67 failed-transaction reversal TAT clock.",
    scheme.schemeId === "RB_IOS_2026"
      ? "Evaluated under RB-IOS, 2026 (effective July 1, 2026)."
      : "Evaluated under transitional RB-IOS, 2021 rules (complaints received before July 1, 2026, appeals from 2021 decisions, or award execution thereunder)."
  ];

  // 1. Non-maintainability / exclusion / prohibited forum grounds
  if (
    input.pendingOrDecidedInProhibitedForum === true ||
    input.hasExclusionOrNonMaintainabilityGround === true
  ) {
    return {
      outcome: "MANUAL_LEGAL_REVIEW_REQUIRED",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: null,
      filingDeadlineDate: null,
      missingInformation,
      reasons: [
        "Case flags a parallel/decided forum or a potential non-maintainability/exclusion ground under the Ombudsman Scheme; legal review is required before filing."
      ],
      assumptions
    };
  }

  // 2. Entity coverage verification
  if (input.entityCoveredByScheme === false) {
    return {
      outcome: "ENTITY_COVERAGE_UNVERIFIED",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: null,
      filingDeadlineDate: null,
      missingInformation,
      reasons: [
        `Regulated entity (${input.entityName || "unspecified"}) is not marked as covered under ${scheme.schemeId}.`
      ],
      assumptions
    };
  }

  if (input.entityCoveredByScheme === null || input.entityCoveredByScheme === undefined) {
    missingInformation.push("entityCoveredByScheme");
    return {
      outcome: "ENTITY_COVERAGE_UNVERIFIED",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: null,
      filingDeadlineDate: null,
      missingInformation,
      reasons: [
        "Whether the bank or non-bank payment entity is covered under the applicable Ombudsman Scheme has not been verified."
      ],
      assumptions
    };
  }

  // 3. Prior complaint to Regulated Entity & proof
  if (input.submittedComplaintToEntity === false) {
    return {
      outcome: "NOT_YET_ELIGIBLE",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: null,
      filingDeadlineDate: null,
      missingInformation,
      reasons: [
        "Customer must first submit a complaint to the concerned Regulated Entity before approaching the RBI Ombudsman."
      ],
      assumptions
    };
  }

  if (input.submittedComplaintToEntity === null || input.submittedComplaintToEntity === undefined) {
    missingInformation.push("submittedComplaintToEntity");
  }
  if (input.hasProofOfPriorComplaint === false || input.hasProofOfPriorComplaint === null || input.hasProofOfPriorComplaint === undefined) {
    missingInformation.push("hasProofOfPriorComplaint");
  }
  if (!input.entityComplaintDate || !parseUtcCalendarDate(input.entityComplaintDate)) {
    missingInformation.push("entityComplaintDate");
  }

  if (missingInformation.length > 0) {
    return {
      outcome: "INSUFFICIENT_INFORMATION",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: null,
      filingDeadlineDate: null,
      missingInformation,
      reasons: [
        `Missing required Ombudsman pre-condition details or proof: ${missingInformation.join(", ")}.`
      ],
      assumptions
    };
  }

  // 4. Response timeline (30 days or longer RBI/NPCI/card-network timeline) vs dissatisfied reply
  const waitDays =
    typeof input.applicableResponseWaitDays === "number" &&
    Number.isInteger(input.applicableResponseWaitDays) &&
    input.applicableResponseWaitDays >= scheme.defaultResponseWaitDays
      ? input.applicableResponseWaitDays
      : scheme.defaultResponseWaitDays;

  if (input.applicableResponseWaitDays && input.applicableResponseWaitDays > scheme.defaultResponseWaitDays) {
    assumptions.push(
      `Using longer applicable dispute/response window of ${waitDays} calendar days rather than the ${scheme.defaultResponseWaitDays}-day baseline.`
    );
  }

  const expiryDate = addCalendarDays(input.entityComplaintDate!, waitDays)!;
  const evalDate = input.asOfDate && parseUtcCalendarDate(input.asOfDate) ? input.asOfDate : formatUtcCalendarDate(new Date());
  const dissatisfied = input.receivedDissatisfiedResponse === true;
  const elapsedFromComplaint = diffCalendarDays(input.entityComplaintDate!, evalDate)!;

  if (!dissatisfied && elapsedFromComplaint < waitDays) {
    return {
      outcome: "NOT_YET_ELIGIBLE",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: expiryDate,
      filingDeadlineDate: addCalendarDays(expiryDate, scheme.filingWindowDaysAfterExpiryOrLastComm),
      missingInformation: [],
      reasons: [
        `Prior complaint was submitted on ${input.entityComplaintDate}; ${waitDays}-day response window does not expire until ${expiryDate} and no dissatisfied reply has been recorded.`
      ],
      assumptions
    };
  }

  // 5. 90-day filing window from expiry of timeline or last RE communication, whichever is later
  const lastCommValid =
    input.entityLastCommunicationDate && parseUtcCalendarDate(input.entityLastCommunicationDate)
      ? input.entityLastCommunicationDate
      : null;

  let windowAnchorDate = expiryDate;
  if (lastCommValid) {
    const diff = diffCalendarDays(expiryDate, lastCommValid)!;
    if (diff > 0) {
      windowAnchorDate = lastCommValid;
    }
  }

  const filingDeadlineDate = addCalendarDays(
    windowAnchorDate,
    scheme.filingWindowDaysAfterExpiryOrLastComm
  )!;

  const daysPastFilingDeadline = diffCalendarDays(filingDeadlineDate, evalDate)!;
  if (daysPastFilingDeadline > 0) {
    return {
      outcome: "POTENTIALLY_TIME_BARRED",
      applicableScheme: scheme.schemeId,
      schemeEffectiveDate: scheme.effectiveFrom,
      transitionDate: RB_IOS_2026_TRANSITION_DATE,
      sourceUrl,
      isGuaranteedAcceptability: false,
      earliestEligibleFilingDate: dissatisfied ? input.entityComplaintDate! : expiryDate,
      filingDeadlineDate,
      missingInformation: [],
      reasons: [
        `The ${scheme.filingWindowDaysAfterExpiryOrLastComm}-day filing window measured from ${windowAnchorDate} ended on ${filingDeadlineDate} (${daysPastFilingDeadline} day(s) prior to ${evalDate}).`
      ],
      assumptions
    };
  }

  reasons.push(
    dissatisfied
      ? `Dissatisfied response received following prior complaint on ${input.entityComplaintDate}; within ${scheme.filingWindowDaysAfterExpiryOrLastComm}-day window ending ${filingDeadlineDate}.`
      : `Applicable ${waitDays}-day response timeline expired on ${expiryDate}; within ${scheme.filingWindowDaysAfterExpiryOrLastComm}-day filing window ending ${filingDeadlineDate}.`
  );

  return {
    outcome: "POTENTIALLY_ELIGIBLE",
    applicableScheme: scheme.schemeId,
    schemeEffectiveDate: scheme.effectiveFrom,
    transitionDate: RB_IOS_2026_TRANSITION_DATE,
    sourceUrl,
    isGuaranteedAcceptability: false,
    earliestEligibleFilingDate: dissatisfied ? input.entityComplaintDate! : expiryDate,
    filingDeadlineDate,
    missingInformation: [],
    reasons,
    assumptions
  };
}

