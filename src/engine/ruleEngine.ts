import rulesData from "../data/rules.json" with { type: "json" };

export type TxnType = "UPI_P2P" | "UPI_MERCHANT" | "IMPS" | "ATM" | "CARD";
export type ReversalAnswer = "yes" | "no" | "unsure";

export type ClaimStatus =
  | "INSUFFICIENT_EVIDENCE"
  | "NOT_ELIGIBLE"
  | "OUT_OF_SCOPE_FRAUD"
  | "CLOCK_ACTIVE"
  | "REVERSED_CHECK_PENALTY"
  | "OVERDUE_CLAIM_READY";

export interface ClaimInput {
  type: TxnType | null;
  date: string | null;
  amount: number | null;
  bank?: string;
  txnId?: string;
  senderDebited: boolean | null;
  beneficiaryCredited: boolean | null;
  unauthorizedFraud?: boolean;
  reversed: ReversalAnswer;
  reversalDate?: string | null;
  compensationCredited?: boolean | null;
  asOfDate?: string;
}

export interface ClaimEvaluation {
  status: ClaimStatus;
  circular: string;
  tatDays: number | null;
  deadline: string | null;
  calculationEndDate: string | null;
  lateDays: number;
  compensationInr: number;
  missingFields: string[];
  assumptions: string[];
  reasonKey: string;
}

const MS_PER_DAY = 86_400_000;

function toUtcDayMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function addCalendarDays(isoDate: string, days: number): string {
  const dt = new Date(toUtcDayMs(isoDate) + days * MS_PER_DAY);
  return dt.toISOString().slice(0, 10);
}

function diffCalendarDays(laterIso: string, earlierIso: string): number {
  return Math.floor((toUtcDayMs(laterIso) - toUtcDayMs(earlierIso)) / MS_PER_DAY);
}

export function evaluateClaim(input: ClaimInput): ClaimEvaluation {
  const todayIso = input.asOfDate ?? new Date().toISOString().slice(0, 10);
  const baseAssumptions = [
    "TAT deadlines are evaluated in calendar days under RBI Circular DPSS.CO.PD.No.629/02.01.014/2019-20.",
    "Compensation is ₹100 per day for delays beyond the prescribed TAT for eligible failed transactions."
  ];

  if (input.unauthorizedFraud) {
    return {
      status: "OUT_OF_SCOPE_FRAUD",
      circular: rulesData.circular,
      tatDays: null,
      deadline: null,
      calculationEndDate: null,
      lateDays: 0,
      compensationInr: 0,
      missingFields: [],
      assumptions: [
        ...baseAssumptions,
        "Unauthorised/fraudulent electronic transactions are outside TAT Circular DPSS.CO.PD.No.629."
      ],
      reasonKey: "fraud_outside_tat"
    };
  }

  const missing: string[] = [];
  if (!input.type) missing.push("type");
  if (!input.date) missing.push("date");
  if (input.senderDebited === null) missing.push("senderDebited");
  if (input.beneficiaryCredited === null) missing.push("beneficiaryCredited");
  if (input.reversed === "unsure") missing.push("reversed");
  if (input.reversed === "yes" && !input.reversalDate) missing.push("reversalDate");

  if (missing.length > 0) {
    return {
      status: "INSUFFICIENT_EVIDENCE",
      circular: rulesData.circular,
      tatDays: input.type ? rulesData.channels[input.type].tatDays : null,
      deadline: null,
      calculationEndDate: null,
      lateDays: 0,
      compensationInr: 0,
      missingFields: missing,
      assumptions: [
        ...baseAssumptions,
        "Refusing to estimate eligibility or compensation until required debit, credit, and reversal facts are confirmed."
      ],
      reasonKey: "needs_confirmation"
    };
  }

  if (input.senderDebited === false || input.beneficiaryCredited === true) {
    return {
      status: "NOT_ELIGIBLE",
      circular: rulesData.circular,
      tatDays: input.type ? rulesData.channels[input.type].tatDays : null,
      deadline: null,
      calculationEndDate: null,
      lateDays: 0,
      compensationInr: 0,
      missingFields: [],
      assumptions: [
        ...baseAssumptions,
        "Applies only when sender account is debited and beneficiary credit / cash / merchant confirmation did not occur."
      ],
      reasonKey: "not_failed_debit"
    };
  }

  const rule = rulesData.channels[input.type!];
  const deadline = addCalendarDays(input.date!, rule.tatDays);
  const endCalcDate = input.reversed === "yes" ? input.reversalDate! : todayIso;
  const lateDays = Math.max(0, diffCalendarDays(endCalcDate, deadline));
  const compensationInr = lateDays * rulesData.compensationPerDayInr;

  if (input.reversed === "no" && diffCalendarDays(todayIso, deadline) <= 0) {
    return {
      status: "CLOCK_ACTIVE",
      circular: rulesData.circular,
      tatDays: rule.tatDays,
      deadline,
      calculationEndDate: todayIso,
      lateDays: 0,
      compensationInr: 0,
      missingFields: [],
      assumptions: [
        ...baseAssumptions,
        `Reversal deadline (${deadline}) has not passed as of ${todayIso}.`
      ],
      reasonKey: "within_tat_window"
    };
  }

  return {
    status: input.reversed === "yes" ? "REVERSED_CHECK_PENALTY" : "OVERDUE_CLAIM_READY",
    circular: rulesData.circular,
    tatDays: rule.tatDays,
    deadline,
    calculationEndDate: endCalcDate,
    lateDays,
    compensationInr,
    missingFields: [],
    assumptions: [
      ...baseAssumptions,
      input.reversed === "yes"
        ? `Principal reversed on ${input.reversalDate}; checking whether ₹100/day delay compensation was credited.`
        : `Principal still unreversed as of ${todayIso}; overdue days measured through ${todayIso}.`
    ],
    reasonKey:
      input.reversed === "yes" ? "principal_reversed_check_penalty" : "principal_and_tat_overdue"
  };
}

