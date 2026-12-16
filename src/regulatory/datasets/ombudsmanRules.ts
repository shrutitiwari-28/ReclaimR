import type { OmbudsmanSchemeRule } from "../schemas/regulatoryTypes.ts";

export const OMBUDSMAN_SCHEMES: Record<"RB_IOS_2021" | "RB_IOS_2026", OmbudsmanSchemeRule> = {
  RB_IOS_2021: {
    schemeId: "RB_IOS_2021",
    sourceId: "RB_IOS_2026_SCHEME",
    effectiveFrom: "2021-11-12",
    effectiveTo: "2026-06-30",
    defaultResponseWaitDays: 30,
    filingWindowDaysAfterExpiryOrLastComm: 90,
    requiresPriorComplaintToRegulatedEntity: true,
    requiresProofOfPriorComplaint: true,
    verificationStatus: "PARTIALLY_VERIFIED",
    lastReviewedDate: "2026-12-16",
    transitionNotes: [
      "Repealed for new complaints on July 1, 2026 under RB-IOS, 2026 transition provisions.",
      "Continues to govern complaints received before July 1, 2026, appeals arising from decisions under RB-IOS, 2021, and execution of awards thereunder."
    ]
  },
  RB_IOS_2026: {
    schemeId: "RB_IOS_2026",
    sourceId: "RB_IOS_2026_SCHEME",
    effectiveFrom: "2026-07-01",
    effectiveTo: null,
    defaultResponseWaitDays: 30,
    filingWindowDaysAfterExpiryOrLastComm: 90,
    requiresPriorComplaintToRegulatedEntity: true,
    requiresProofOfPriorComplaint: true,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16",
    transitionNotes: [
      "Effective July 1, 2026 for new complaints under the Reserve Bank – Integrated Ombudsman Scheme, 2026.",
      "Requires prior complaint to the Regulated Entity with proof, expiry of 30 days or longer applicable RBI/NPCI/card-network timeline (unless dissatisfied reply already received), and filing within 90 days from timeline expiry or last RE communication, whichever is later."
    ]
  }
};

export const RB_IOS_2026_TRANSITION_DATE = "2026-07-01";

export function selectOmbudsmanScheme(params: {
  complaintReceivedDate?: string;
  isAppealFrom2021Decision?: boolean;
  isAwardExecutionUnder2021?: boolean;
}): OmbudsmanSchemeRule {
  if (params.isAppealFrom2021Decision || params.isAwardExecutionUnder2021) {
    return OMBUDSMAN_SCHEMES.RB_IOS_2021;
  }
  if (params.complaintReceivedDate && params.complaintReceivedDate < RB_IOS_2026_TRANSITION_DATE) {
    return OMBUDSMAN_SCHEMES.RB_IOS_2021;
  }
  return OMBUDSMAN_SCHEMES.RB_IOS_2026;
}
