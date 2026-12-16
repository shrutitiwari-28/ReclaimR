import { findFailedTransactionRule } from "../datasets/failedTransactionRules.ts";
import type {
  ClaimOutcomeCode,
  FailedTransactionRule,
  IncidentSubtypeCode,
  PaymentChannelCode
} from "../schemas/regulatoryTypes.ts";
import { getSourceById } from "../sources/sourceRegistry.ts";

export interface RegulatoryClaimContext {
  paymentSystem?: PaymentChannelCode | null;
  incidentSubtype?: IncidentSubtypeCode | null;
  transactionDate?: string | null;
  amountInr?: number | null;
  isDomestic?: boolean | null;
  senderDebited?: boolean | null;
  beneficiaryCredited?: boolean | null;
  customerAttributableFailure?: boolean | null;
  unauthorizedOrFraud?: boolean | null;
  reversed?: "yes" | "no" | "unsure" | null;
  reversalDate?: string | null;
  asOfDate?: string | null;
}

export interface ApplicabilityAssessment {
  outcome: ClaimOutcomeCode;
  isApplicable: boolean;
  matchedRule: FailedTransactionRule | null;
  circular: string;
  sourceUrl: string;
  missingFields: string[];
  reasons: string[];
  assumptions: string[];
}

const DEFAULT_CIRCULAR = "RBI/2019-20/67 · DPSS.CO.PD No.629/02.01.014/2019-20";
const DEFAULT_URL = "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693&Mode=0";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function evaluateRegulatoryApplicability(
  ctx: RegulatoryClaimContext
): ApplicabilityAssessment {
  const missingFields: string[] = [];
  const reasons: string[] = [];
  const assumptions: string[] = [];

  if (!ctx.paymentSystem) missingFields.push("paymentSystem");
  if (!ctx.transactionDate || !ISO_DATE_RE.test(ctx.transactionDate)) {
    missingFields.push("transactionDate");
  }
  if (ctx.senderDebited === null || ctx.senderDebited === undefined) {
    missingFields.push("senderDebited");
  }
  if (!ctx.reversed || ctx.reversed === "unsure") {
    missingFields.push("reversed");
  }
  if (ctx.reversed === "yes" && (!ctx.reversalDate || !ISO_DATE_RE.test(ctx.reversalDate))) {
    missingFields.push("reversalDate");
  }

  if (ctx.unauthorizedOrFraud === true) {
    reasons.push(
      "Transaction is marked as unauthorised or fraudulent, which falls outside failed-payment TAT rules and requires assessment under separate RBI customer liability directions for unauthorised electronic banking transactions."
    );
    return {
      outcome: "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  if (ctx.isDomestic === false) {
    reasons.push(
      "RBI/2019-20/67 applies to domestic transactions where both originator and beneficiary are within India."
    );
    return {
      outcome: "OUTSIDE_VERIFIED_RULE_SCOPE",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }
  if (ctx.isDomestic === null || ctx.isDomestic === undefined) {
    assumptions.push(
      "Assumed domestic transaction (both originator and beneficiary within India) unless indicated otherwise."
    );
  }

  if (ctx.beneficiaryCredited === true) {
    reasons.push(
      "Beneficiary or merchant account is already marked credited; transaction is not an uncredited/unconfirmed failed payment under RBI/2019-20/67."
    );
    return {
      outcome: "OUTSIDE_VERIFIED_RULE_SCOPE",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  if (ctx.customerAttributableFailure === true) {
    reasons.push(
      "Failure is marked attributable to customer error (such as incorrect beneficiary details); RBI/2019-20/67 covers failed transactions not attributable to the customer."
    );
    return {
      outcome: "OUTSIDE_VERIFIED_RULE_SCOPE",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  if (ctx.senderDebited === false) {
    reasons.push(
      "Sender account was not debited; failed-payment reversal and delay compensation under RBI/2019-20/67 require an actual account/instrument debit."
    );
    return {
      outcome: "OUTSIDE_VERIFIED_RULE_SCOPE",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  if (missingFields.length > 0) {
    reasons.push(
      `Required factual inputs are missing or unconfirmed (${missingFields.join(", ")}); deterministic TAT determination cannot proceed without guessing.`
    );
    return {
      outcome: "INSUFFICIENT_EVIDENCE",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  const rule = findFailedTransactionRule({
    paymentSystem: ctx.paymentSystem!,
    incidentSubtype: ctx.incidentSubtype ?? undefined,
    transactionDate: ctx.transactionDate!
  });

  if (!rule) {
    reasons.push(
      `No verified rule version in registry matches ${ctx.paymentSystem} on transaction date ${ctx.transactionDate}.`
    );
    return {
      outcome: "MANUAL_REVIEW_REQUIRED",
      isApplicable: false,
      matchedRule: null,
      circular: DEFAULT_CIRCULAR,
      sourceUrl: DEFAULT_URL,
      missingFields,
      reasons,
      assumptions
    };
  }

  const source = getSourceById(rule.sourceId);
  const circular = source?.referenceNumber ?? DEFAULT_CIRCULAR;
  const sourceUrl = source?.officialUrl ?? DEFAULT_URL;

  if (
    rule.verificationStatus !== "VERIFIED" ||
    rule.tatUnit === "RAIL_SPECIFIC" ||
    rule.tatValue === null
  ) {
    reasons.push(
      rule.manualReviewReasonIfAny ??
        `Rule ${rule.ruleId} requires manual verification of sub-clause or underlying rail TAT.`
    );
    return {
      outcome: "MANUAL_REVIEW_REQUIRED",
      isApplicable: false,
      matchedRule: rule,
      circular,
      sourceUrl,
      missingFields,
      reasons,
      assumptions
    };
  }

  assumptions.push(
    "TAT deadlines are evaluated in calendar days under RBI Circular DPSS.CO.PD No.629/02.01.014/2019-20 (effective October 15, 2019)."
  );
  reasons.push(
    `Matched ${rule.ruleId} (${rule.sourceClause}) with prescribed TAT of T+${rule.tatValue} calendar day(s).`
  );

  return {
    outcome: "POTENTIALLY_COVERED_FAILED_TXN",
    isApplicable: true,
    matchedRule: rule,
    circular,
    sourceUrl,
    missingFields: [],
    reasons,
    assumptions
  };
}
