import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessFeature,
  canSaveAdditionalDraft,
  exportDraftsToCsv,
  getUpgradeReason,
  PRICING_CATALOG
} from "./entitlements.ts";
import { evaluateClaim, type ClaimInput } from "./ruleEngine.ts";
import { buildComplaintLetter } from "./complaintLetter.ts";

test("1. Ethical guarantee: core eligibility check and initial complaint letter are NEVER gated on FREE", () => {
  const elig = canAccessFeature("FREE", "BASIC_ELIGIBILITY_CHECK");
  const letter = canAccessFeature("FREE", "INITIAL_COMPLAINT_LETTER");

  assert.equal(elig.allowed, true);
  assert.equal(elig.isAlwaysFree, true);
  assert.equal(letter.allowed, true);
  assert.equal(letter.isAlwaysFree, true);
  assert.match(PRICING_CATALOG.ethicalPledge, /100% Free Forever/);
});

test("2. FREE tier gates escalation/AI/B2B features and enforces 2-draft offline limit", () => {
  assert.equal(canAccessFeature("FREE", "MULTI_EVIDENCE_AI_ANALYSIS").allowed, false);
  assert.equal(canAccessFeature("FREE", "AI_REPLY_REBUTTAL").allowed, false);
  assert.equal(canAccessFeature("FREE", "OMBUDSMAN_ESCALATION_PACK").allowed, false);
  assert.equal(canAccessFeature("FREE", "UNLIMITED_CASE_TRACKING", { activeDraftCount: 2 }).allowed, false);
  assert.equal(canAccessFeature("FREE", "B2B_ORG_BRANDING_AND_EXPORT").allowed, false);

  assert.equal(canSaveAdditionalDraft("FREE", 0).allowed, true);
  assert.equal(canSaveAdditionalDraft("FREE", 1).allowed, true);
  assert.equal(canSaveAdditionalDraft("FREE", 2).allowed, false);
  assert.match(getUpgradeReason("OMBUDSMAN_ESCALATION_PACK"), /₹99/);
});

test("3. CASE_PASS unlocks single-case AI & Ombudsman escalation features", () => {
  assert.equal(canAccessFeature("CASE_PASS", "MULTI_EVIDENCE_AI_ANALYSIS").allowed, true);
  assert.equal(canAccessFeature("CASE_PASS", "AI_REPLY_REBUTTAL").allowed, true);
  assert.equal(canAccessFeature("CASE_PASS", "OMBUDSMAN_ESCALATION_PACK").allowed, true);

  assert.equal(canAccessFeature("CASE_PASS", "UNLIMITED_CASE_TRACKING").allowed, false);
  assert.equal(canAccessFeature("CASE_PASS", "B2B_ORG_BRANDING_AND_EXPORT").allowed, false);
});

test("4. PRO unlocks unlimited case tracking; B2B_PARTNER unlocks org branding & CSV export", () => {
  assert.equal(canAccessFeature("PRO", "UNLIMITED_CASE_TRACKING").allowed, true);
  assert.equal(canSaveAdditionalDraft("PRO", 50).allowed, true);
  assert.equal(canAccessFeature("PRO", "B2B_ORG_BRANDING_AND_EXPORT").allowed, false);

  assert.equal(canAccessFeature("B2B_PARTNER", "UNLIMITED_CASE_TRACKING").allowed, true);
  assert.equal(canAccessFeature("B2B_PARTNER", "B2B_ORG_BRANDING_AND_EXPORT").allowed, true);
});

test("5. B2B letterhead injection and bulk CSV export work cleanly", () => {
  const claim: ClaimInput = {
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    bank: "HDFC Bank",
    txnId: "UTR123456789012",
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "no",
    asOfDate: "2026-12-16"
  };
  const evaluation = evaluateClaim(claim);
  const org = {
    orgName: "Janata Consumer Aid Clinic",
    counselorName: "Adv. Meera Deshmukh",
    caseRefPrefix: "CAC-2026"
  };

  const letter = buildComplaintLetter({
    locale: "en",
    level: "L1_NODAL",
    claim,
    evaluation,
    orgBranding: org
  });
  assert.match(letter.body, /JANATA CONSUMER AID CLINIC/);
  assert.match(letter.body, /CAC-2026-UTR123456789012/);
  assert.match(letter.body, /Adv\. Meera Deshmukh/);

  const csv = exportDraftsToCsv({ claim_1: claim }, org);
  assert.match(csv, /^OrgCaseRef,Organization,Counselor,DraftId,/);
  assert.match(csv, /CAC-2026-001,Janata Consumer Aid Clinic,Adv\. Meera Deshmukh,claim_1,UPI_P2P,HDFC Bank/);
});
