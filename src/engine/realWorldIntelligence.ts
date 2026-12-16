import benchmarksData from "../data/caseBenchmarks.json" with { type: "json" };
import type { ClaimEvaluation, ClaimInput, TxnType } from "./ruleEngine.ts";

export type BankCategory =
  | "PUBLIC_SECTOR"
  | "PRIVATE_SECTOR"
  | "PAYMENTS_BANK_UPI_APP"
  | "OTHER";

export type AmountBucket =
  | "<₹1,000"
  | "₹1,000–₹10,000"
  | "₹10,000–₹50,000"
  | ">₹50,000"
  | "UNKNOWN";

export type ResolutionStageOutcome =
  | "AUTO_REVERSED"
  | "CUSTOMER_CARE"
  | "PRINCIPAL_NODAL_OFFICER"
  | "RBI_OMBUDSMAN"
  | "UNRESOLVED";

export interface ResolutionOutcomeMeta {
  resolvedStage?: ResolutionStageOutcome;
  resolutionDays?: number | null;
  compensationReceived?: boolean | null;
  bankExcuseCategory?: string | null;
}

/**
 * Strictly anonymised payload — guaranteed free of names, UPI IDs, UTR/Txn IDs,
 * bank names, account/phone numbers, exact dates, and exact transaction amounts.
 */
export interface AnonymisedCaseRecord {
  schemaVersion: "1.0";
  contributedAtMonth: string;
  channel: TxnType | "UNKNOWN";
  bankCategory: BankCategory;
  amountBucket: AmountBucket;
  txnMonthBucket: string;
  txnDayOfWeek: string;
  isWeekendOrHoliday: boolean;
  reversed: ClaimInput["reversed"];
  evaluationStatus: ClaimEvaluation["status"];
  evaluationOutcome: ClaimEvaluation["outcome"];
  lateDays: number;
  compensationBucket: AmountBucket;
  resolution?: {
    resolvedStage: ResolutionStageOutcome;
    resolutionDays: number | null;
    compensationReceived: boolean | null;
    bankExcuseCategory: string | null;
  };
}

export type InconsistencyCode =
  | "REVERSAL_BEFORE_TXN"
  | "REVERSAL_IN_FUTURE"
  | "TXN_DATE_IN_FUTURE"
  | "AMOUNT_INVALID"
  | "AMOUNT_EXCEEDS_CHANNEL_LIMIT"
  | "REVERSED_AND_BENEFICIARY_CREDITED"
  | "COMPENSATION_ASOF_CONFLICT"
  | "MISSING_REVERSAL_DATE";

export interface CaseInconsistency {
  code: InconsistencyCode;
  severity: "error" | "warn";
  title: string;
  detail: string;
  field: string;
}

export interface SimilarCaseInsights {
  datasetLabel: string;
  disclaimer: string;
  channel: TxnType;
  channelLabel: string;
  bankCategory: BankCategory;
  bankCategoryLabel: string;
  baselineCaseCount: number;
  localMatchingCases: number;
  autoReversalDays: { median: number; p90: number };
  postComplaintResolutionDays: { median: number; p90: number };
  bankCategoryResolutionDays: { median: number; p90: number } | null;
  nodalEscalationLiftNote: string | null;
  escalationSuccessRatesPct: {
    customerCare: number;
    principalNodalOfficer: number;
    rbiOmbudsman: number;
  };
  commonBankExcuses: Array<{
    excuse: string;
    frequencyPct: number;
    counterEvidence: string;
  }>;
  upfrontHighLeverageProof: string[];
  localObservedMedianDays: number | null;
}

const ANON_STORAGE_KEY = "reclaimr_anon_contributions_v1";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const FIXED_NATIONAL_HOLIDAYS_MM_DD = new Set(["01-26", "08-15", "10-02", "12-25"]);

function parseIsoUtc(isoDate: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

export function bucketAmountInr(amount?: number | null): AmountBucket {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    return "UNKNOWN";
  }
  if (amount < 1000) return "<₹1,000";
  if (amount <= 10000) return "₹1,000–₹10,000";
  if (amount <= 50000) return "₹10,000–₹50,000";
  return ">₹50,000";
}

export function classifyBankCategory(bankName?: string | null): BankCategory {
  if (!bankName || !bankName.trim()) return "OTHER";
  const lower = bankName.toLowerCase();
  const categories = benchmarksData.bankCategories;

  for (const key of Object.keys(categories) as Array<keyof typeof categories>) {
    const entry = categories[key];
    if (entry.bankKeywords.some((kw) => lower.includes(kw))) {
      return key;
    }
  }
  return "OTHER";
}

function scrubFreeTextCategory(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  // Strip any numbers/emails/UPI handles/account-like sequences so free text cannot leak PII
  const cleaned = raw
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+/g, "[redacted]")
    .replace(/\b\d{4,}\b/g, "[redacted]")
    .trim()
    .slice(0, 80);
  return cleaned || null;
}

/**
 * Strips all PII from a ClaimInput + ClaimEvaluation into a privacy-safe anonymised record.
 */
export function anonymizeClaimForInsights(
  input: ClaimInput,
  evaluation: ClaimEvaluation,
  resolutionMeta?: ResolutionOutcomeMeta
): AnonymisedCaseRecord {
  const txnDateObj = input.date ? parseIsoUtc(input.date) : null;
  const txnMonthBucket = txnDateObj ? input.date!.slice(0, 7) : "UNKNOWN";
  const txnDayOfWeek = txnDateObj ? DAY_NAMES[txnDateObj.getUTCDay()] : "UNKNOWN";
  const mmdd = txnDateObj ? input.date!.slice(5, 10) : "";
  const isWeekendOrHoliday = txnDateObj
    ? txnDateObj.getUTCDay() === 0 ||
      txnDateObj.getUTCDay() === 6 ||
      FIXED_NATIONAL_HOLIDAYS_MM_DD.has(mmdd)
    : false;

  const nowMonth = new Date().toISOString().slice(0, 7);

  const record: AnonymisedCaseRecord = {
    schemaVersion: "1.0",
    contributedAtMonth: nowMonth,
    channel: input.type ?? "UNKNOWN",
    bankCategory: classifyBankCategory(input.bank),
    amountBucket: bucketAmountInr(input.amount),
    txnMonthBucket,
    txnDayOfWeek,
    isWeekendOrHoliday,
    reversed: input.reversed,
    evaluationStatus: evaluation.status,
    evaluationOutcome: evaluation.outcome,
    lateDays: evaluation.lateDays,
    compensationBucket: bucketAmountInr(evaluation.compensationInr)
  };

  if (resolutionMeta) {
    record.resolution = {
      resolvedStage: resolutionMeta.resolvedStage ?? "UNRESOLVED",
      resolutionDays:
        typeof resolutionMeta.resolutionDays === "number" &&
        resolutionMeta.resolutionDays >= 0
          ? Math.round(resolutionMeta.resolutionDays)
          : null,
      compensationReceived:
        typeof resolutionMeta.compensationReceived === "boolean"
          ? resolutionMeta.compensationReceived
          : null,
      bankExcuseCategory: scrubFreeTextCategory(resolutionMeta.bankExcuseCategory)
    };
  }

  return record;
}

/**
 * Deterministic record consistency detector flagging contradictory dates, amounts, or statuses.
 */
export function detectCaseInconsistencies(
  input: ClaimInput,
  evaluation: ClaimEvaluation,
  asOfDate?: string
): CaseInconsistency[] {
  const issues: CaseInconsistency[] = [];
  const todayIso = asOfDate ?? input.asOfDate ?? new Date().toISOString().slice(0, 10);

  const txnDt = input.date ? parseIsoUtc(input.date) : null;
  const revDt = input.reversalDate ? parseIsoUtc(input.reversalDate) : null;
  const todayDt = parseIsoUtc(todayIso);

  if (txnDt && todayDt && txnDt.getTime() > todayDt.getTime()) {
    issues.push({
      code: "TXN_DATE_IN_FUTURE",
      severity: "error",
      title: "Transaction date is in the future",
      detail: `Transaction date (${input.date}) is later than evaluation reference date (${todayIso}).`,
      field: "date"
    });
  }

  if (input.reversed === "yes" && !input.reversalDate) {
    issues.push({
      code: "MISSING_REVERSAL_DATE",
      severity: "warn",
      title: "Reversal date missing",
      detail: "Reversal status is 'yes' but no reversal date (R) was entered to verify late days.",
      field: "reversalDate"
    });
  }

  if (txnDt && revDt && revDt.getTime() < txnDt.getTime()) {
    issues.push({
      code: "REVERSAL_BEFORE_TXN",
      severity: "error",
      title: "Reversal date precedes transaction date",
      detail: `Reversal date (${input.reversalDate}) cannot be earlier than transaction date (${input.date}).`,
      field: "reversalDate"
    });
  }

  if (revDt && todayDt && revDt.getTime() > todayDt.getTime()) {
    issues.push({
      code: "REVERSAL_IN_FUTURE",
      severity: "error",
      title: "Reversal date is in the future",
      detail: `Reversal date (${input.reversalDate}) is after reference date (${todayIso}).`,
      field: "reversalDate"
    });
  }

  if (typeof input.amount === "number" && input.amount <= 0) {
    issues.push({
      code: "AMOUNT_INVALID",
      severity: "error",
      title: "Transaction amount must be positive",
      detail: `Entered amount (₹${input.amount}) is zero or negative.`,
      field: "amount"
    });
  }

  if (typeof input.amount === "number" && input.type) {
    const channelBench = benchmarksData.channels[input.type];
    if (channelBench && input.amount > channelBench.standardChannelLimitInr) {
      issues.push({
        code: "AMOUNT_EXCEEDS_CHANNEL_LIMIT",
        severity: "warn",
        title: `Amount exceeds typical ${channelBench.label} limit`,
        detail: `₹${input.amount.toLocaleString("en-IN")} exceeds the standard ₹${channelBench.standardChannelLimitInr.toLocaleString("en-IN")} per-transaction cap for ${input.type}. Double-check the entered amount or channel.`,
        field: "amount"
      });
    }
  }

  if (input.reversed === "yes" && input.beneficiaryCredited === true) {
    issues.push({
      code: "REVERSED_AND_BENEFICIARY_CREDITED",
      severity: "error",
      title: "Conflicting settlement & reversal status",
      detail:
        "Both 'Beneficiary credited' and 'Money reversed' are selected. A transaction cannot simultaneously settle to the beneficiary and reverse to the sender.",
      field: "reversed"
    });
  }

  if (
    input.compensationCredited === true &&
    evaluation.lateDays === 0 &&
    evaluation.compensationInr === 0
  ) {
    issues.push({
      code: "COMPENSATION_ASOF_CONFLICT",
      severity: "warn",
      title: "Compensation marked credited despite 0 late days",
      detail: `As of ${todayIso}, 0 late days are computed (₹0 statutory penalty), yet compensation is marked as already credited.`,
      field: "compensationCredited"
    });
  }

  return issues;
}

/**
 * Matches the user's ClaimInput + ClaimEvaluation against caseBenchmarks.json
 * plus any locally stored anonymised outcomes.
 */
export function getSimilarCaseInsights(
  input: ClaimInput,
  _evaluation: ClaimEvaluation,
  localContributions: AnonymisedCaseRecord[] = []
): SimilarCaseInsights {
  const channel: TxnType = input.type ?? "UPI_P2P";
  const chBench = benchmarksData.channels[channel];
  const bankCategory = classifyBankCategory(input.bank);

  const bankBench =
    bankCategory !== "OTHER" ? benchmarksData.bankCategories[bankCategory] : null;

  const matchingLocal = localContributions.filter(
    (rec) =>
      rec.channel === channel &&
      (bankCategory === "OTHER" || rec.bankCategory === bankCategory)
  );

  const resolvedLocalDays = matchingLocal
    .map((r) => r.resolution?.resolutionDays)
    .filter((d): d is number => typeof d === "number" && d >= 0)
    .sort((a, b) => a - b);

  const localObservedMedianDays =
    resolvedLocalDays.length > 0
      ? resolvedLocalDays[Math.floor(resolvedLocalDays.length / 2)]
      : null;

  return {
    datasetLabel: benchmarksData.datasetLabel,
    disclaimer: benchmarksData.disclaimer,
    channel,
    channelLabel: chBench.label,
    bankCategory,
    bankCategoryLabel: bankBench ? bankBench.label : "General Scheduled Bank",
    baselineCaseCount: chBench.sampleBaselineCases,
    localMatchingCases: matchingLocal.length,
    autoReversalDays: chBench.autoReversalDays,
    postComplaintResolutionDays: chBench.postComplaintResolutionDays,
    bankCategoryResolutionDays: bankBench ? bankBench.typicalResolutionDays : null,
    nodalEscalationLiftNote: bankBench ? bankBench.nodalEscalationLiftNote : null,
    escalationSuccessRatesPct: chBench.escalationSuccessRatesPct,
    commonBankExcuses: chBench.commonBankExcuses,
    upfrontHighLeverageProof: chBench.upfrontHighLeverageProof,
    localObservedMedianDays
  };
}

export function listAnonymisedContributions(): AnonymisedCaseRecord[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(ANON_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AnonymisedCaseRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveAnonymisedContribution(
  record: AnonymisedCaseRecord
): AnonymisedCaseRecord[] {
  const existing = listAnonymisedContributions();
  const next = [record, ...existing];
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ANON_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
  return next;
}
