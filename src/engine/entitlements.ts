import pricingData from "../data/pricingPlans.json" with { type: "json" };
import type { ClaimInput } from "./ruleEngine.ts";

export type PlanTier = "FREE" | "CASE_PASS" | "PRO" | "B2B_PARTNER";

export type FeatureKey =
  | "BASIC_ELIGIBILITY_CHECK"
  | "INITIAL_COMPLAINT_LETTER"
  | "MULTI_EVIDENCE_AI_ANALYSIS"
  | "AI_REPLY_REBUTTAL"
  | "OMBUDSMAN_ESCALATION_PACK"
  | "UNLIMITED_CASE_TRACKING"
  | "B2B_ORG_BRANDING_AND_EXPORT";

export interface UsageContext {
  activeDraftCount?: number;
}

export interface EntitlementResult {
  allowed: boolean;
  requiredTier: PlanTier;
  reason: string;
  isAlwaysFree: boolean;
}

export interface B2BOrgProfile {
  orgName: string;
  counselorName: string;
  caseRefPrefix: string;
}

const PLAN_STORAGE_KEY = "reclaimr_plan_tier_v1";
const B2B_ORG_STORAGE_KEY = "reclaimr_b2b_org_v1";
const FREE_DRAFT_LIMIT = 2;

const FEATURE_ACCESS_MATRIX: Record<
  FeatureKey,
  { allowedTiers: readonly PlanTier[]; requiredTier: PlanTier; isAlwaysFree: boolean }
> = {
  BASIC_ELIGIBILITY_CHECK: {
    allowedTiers: ["FREE", "CASE_PASS", "PRO", "B2B_PARTNER"],
    requiredTier: "FREE",
    isAlwaysFree: true
  },
  INITIAL_COMPLAINT_LETTER: {
    allowedTiers: ["FREE", "CASE_PASS", "PRO", "B2B_PARTNER"],
    requiredTier: "FREE",
    isAlwaysFree: true
  },
  MULTI_EVIDENCE_AI_ANALYSIS: {
    allowedTiers: ["CASE_PASS", "PRO", "B2B_PARTNER"],
    requiredTier: "CASE_PASS",
    isAlwaysFree: false
  },
  AI_REPLY_REBUTTAL: {
    allowedTiers: ["CASE_PASS", "PRO", "B2B_PARTNER"],
    requiredTier: "CASE_PASS",
    isAlwaysFree: false
  },
  OMBUDSMAN_ESCALATION_PACK: {
    allowedTiers: ["CASE_PASS", "PRO", "B2B_PARTNER"],
    requiredTier: "CASE_PASS",
    isAlwaysFree: false
  },
  UNLIMITED_CASE_TRACKING: {
    allowedTiers: ["PRO", "B2B_PARTNER"],
    requiredTier: "PRO",
    isAlwaysFree: false
  },
  B2B_ORG_BRANDING_AND_EXPORT: {
    allowedTiers: ["B2B_PARTNER"],
    requiredTier: "B2B_PARTNER",
    isAlwaysFree: false
  }
};

export function getUpgradeReason(featureKey: FeatureKey): string {
  switch (featureKey) {
    case "BASIC_ELIGIBILITY_CHECK":
      return "Deterministic RBI TAT eligibility checks and ₹100/day compensation math are 100% Free Forever.";
    case "INITIAL_COMPLAINT_LETTER":
      return "Initial bank complaint letters in English, Hindi, and Marathi are 100% Free Forever.";
    case "MULTI_EVIDENCE_AI_ANALYSIS":
      return "Multi-document AI evidence analysis is included in the ₹99 one-time Case Pass, Pro, and B2B Desk tiers.";
    case "AI_REPLY_REBUTTAL":
      return "AI Bank Reply Intelligence & tailored rebuttal drafts unlock with the ₹99 one-time Case Pass, Pro, or B2B Desk.";
    case "OMBUDSMAN_ESCALATION_PACK":
      return "Level 2 RBI Integrated Ombudsman escalation packets & .ics deadline reminders unlock with the ₹99 one-time Case Pass, Pro, or B2B Desk.";
    case "UNLIMITED_CASE_TRACKING":
      return `Free Forever includes up to ${FREE_DRAFT_LIMIT} active offline drafts. Upgrade to Pro Consumer (₹249/mo) or B2B Desk for unlimited active case tracking.`;
    case "B2B_ORG_BRANDING_AND_EXPORT":
      return "Organization letterhead branding, counselor attribution, and bulk CSV export are available on the Consumer Help / B2B Desk tier.";
  }
}

/**
 * Pure, deterministic entitlement evaluation.
 * Core RBI rule eligibility checks and initial complaint letters are ALWAYS allowed on FREE.
 */
export function canAccessFeature(
  plan: PlanTier,
  featureKey: FeatureKey,
  usageContext?: UsageContext
): EntitlementResult {
  const rule = FEATURE_ACCESS_MATRIX[featureKey];
  const allowed = rule.allowedTiers.includes(plan);

  if (allowed) {
    return {
      allowed: true,
      requiredTier: rule.requiredTier,
      reason: rule.isAlwaysFree
        ? getUpgradeReason(featureKey)
        : `Included in your active ${plan} plan.`,
      isAlwaysFree: rule.isAlwaysFree
    };
  }

  let reason = getUpgradeReason(featureKey);
  if (
    featureKey === "UNLIMITED_CASE_TRACKING" &&
    typeof usageContext?.activeDraftCount === "number"
  ) {
    reason = `You currently have ${usageContext.activeDraftCount} saved draft(s) (Free limit: ${FREE_DRAFT_LIMIT}). Upgrade to Pro or B2B Desk for unlimited active cases.`;
  }

  return {
    allowed: false,
    requiredTier: rule.requiredTier,
    reason,
    isAlwaysFree: false
  };
}

export function canSaveAdditionalDraft(
  plan: PlanTier,
  currentDraftCount: number
): { allowed: boolean; maxDrafts: number | null; reason: string } {
  const planMeta = pricingData.plans.find((p) => p.id === plan);
  const maxDrafts = planMeta?.maxActiveDrafts ?? null;
  if (maxDrafts === null || currentDraftCount < maxDrafts) {
    return {
      allowed: true,
      maxDrafts,
      reason: maxDrafts === null ? "Unlimited drafts enabled." : `Within ${maxDrafts}-draft limit.`
    };
  }
  return {
    allowed: false,
    maxDrafts,
    reason: `Free/current tier supports up to ${maxDrafts} active drafts. Upgrade to Pro Consumer or B2B Desk for unlimited cases.`
  };
}

export function getActivePlan(): PlanTier {
  try {
    if (typeof localStorage === "undefined") return "FREE";
    const stored = localStorage.getItem(PLAN_STORAGE_KEY);
    if (
      stored === "FREE" ||
      stored === "CASE_PASS" ||
      stored === "PRO" ||
      stored === "B2B_PARTNER"
    ) {
      return stored;
    }
    return "FREE";
  } catch {
    return "FREE";
  }
}

export function activateDemoPlan(plan: PlanTier): PlanTier {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PLAN_STORAGE_KEY, plan);
    }
  } catch {
    // Ignore storage errors in private/restricted environments
  }
  return plan;
}

export function getB2BOrgProfile(): B2BOrgProfile {
  const fallback: B2BOrgProfile = {
    orgName: "Janata Consumer Aid Clinic",
    counselorName: "Grievance Desk Officer",
    caseRefPrefix: "CAC-2026"
  };
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(B2B_ORG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<B2BOrgProfile>;
    return {
      orgName: parsed.orgName?.trim() || fallback.orgName,
      counselorName: parsed.counselorName?.trim() || fallback.counselorName,
      caseRefPrefix: parsed.caseRefPrefix?.trim() || fallback.caseRefPrefix
    };
  } catch {
    return fallback;
  }
}

export function saveB2BOrgProfile(profile: B2BOrgProfile): B2BOrgProfile {
  const normalized: B2BOrgProfile = {
    orgName: profile.orgName.trim(),
    counselorName: profile.counselorName.trim(),
    caseRefPrefix: profile.caseRefPrefix.trim()
  };
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(B2B_ORG_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports locally saved claims to RFC 4180 CSV for B2B / NGO consumer-help desk audits.
 */
export function exportDraftsToCsv(
  drafts: Record<string, ClaimInput>,
  orgProfile?: B2BOrgProfile | null
): string {
  const headers = [
    "OrgCaseRef",
    "Organization",
    "Counselor",
    "DraftId",
    "Channel",
    "Bank",
    "TxnDate",
    "AmountINR",
    "TxnId",
    "Reversed",
    "ReversalDate"
  ];

  const prefix = orgProfile?.caseRefPrefix?.trim() || "CASE";
  const orgName = orgProfile?.orgName?.trim() || "";
  const counselor = orgProfile?.counselorName?.trim() || "";

  const rows = Object.entries(drafts).map(([id, claim], index) => {
    const orgCaseRef = `${prefix}-${String(index + 1).padStart(3, "0")}`;
    return [
      orgCaseRef,
      orgName,
      counselor,
      id,
      claim.type ?? "",
      claim.bank ?? "",
      claim.date ?? "",
      claim.amount ?? 0,
      claim.txnId ?? "",
      claim.reversed,
      claim.reversalDate ?? ""
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\r\n") + "\r\n";
}

export const PRICING_CATALOG = pricingData;
