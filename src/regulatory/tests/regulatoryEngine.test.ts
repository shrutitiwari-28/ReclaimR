import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { FAILED_TRANSACTION_RULES } from "../datasets/failedTransactionRules.ts";
import { evaluateRegulatoryApplicability } from "../services/applicabilityService.ts";
import { calculateTatTimeline } from "../services/tatCalculationService.ts";
import { calculatePotentialCompensation } from "../services/compensationService.ts";
import { evaluateAuditableClaim } from "../services/regulatoryExplanationService.ts";
import { evaluateOmbudsmanEligibility } from "../services/ombudsmanEligibilityService.ts";
import { evaluateClaim } from "../../engine/ruleEngine.ts";

test("every verified payment subtype matches expected TAT and compensation rate", () => {
  const expectedTatBySubtype: Record<string, number> = {
    CASH_NOT_DISPENSED_AFTER_DEBIT: 5,
    CARD_TO_CARD_BENEFICIARY_NOT_CREDITED: 1,
    POS_NO_MERCHANT_CONFIRMATION: 5,
    ECOMMERCE_NO_MERCHANT_CONFIRMATION: 5,
    IMPS_BENEFICIARY_NOT_CREDITED: 1,
    UPI_P2P_BENEFICIARY_NOT_CREDITED: 1,
    UPI_MERCHANT_NO_CONFIRMATION: 5,
    APBS_BENEFICIARY_CREDIT_DELAYED: 1,
    NACH_CREDIT_OR_REVERSAL_DELAYED: 1,
    NACH_DEBIT_DESPITE_REVOCATION: 1
  };

  for (const [subtype, expectedTat] of Object.entries(expectedTatBySubtype)) {
    const rule = FAILED_TRANSACTION_RULES.find((r) => r.incidentSubtype === subtype);
    assert.ok(rule, `Missing rule for subtype ${subtype}`);
    assert.equal(rule.verificationStatus, "VERIFIED");
    assert.equal(rule.tatValue, expectedTat);
    assert.equal(rule.compensationPerDayInr, 100);
  }
});

test("TAT boundary conditions: exact deadline, overdue reversal, unreversed active, future, invalid", () => {
  const onDeadline = calculateTatTimeline({
    transactionDate: "2026-12-01",
    tatDays: 5,
    reversed: "yes",
    reversalDate: "2026-12-06"
  });
  assert.equal(onDeadline.isValid, true);
  assert.equal(onDeadline.tatDeadline, "2026-12-06");
  assert.equal(onDeadline.daysDelayed, 0);

  const lateReversal = calculateTatTimeline({
    transactionDate: "2026-12-01",
    tatDays: 1,
    reversed: "yes",
    reversalDate: "2026-12-04"
  });
  assert.equal(lateReversal.isValid, true);
  assert.equal(lateReversal.tatDeadline, "2026-12-02");
  assert.equal(lateReversal.daysDelayed, 2);

  const activeUnreversed = calculateTatTimeline({
    transactionDate: "2026-12-10",
    tatDays: 5,
    reversed: "no",
    asOfDate: "2026-12-14"
  });
  assert.equal(activeUnreversed.isValid, true);
  assert.equal(activeUnreversed.daysDelayed, 0);
  assert.equal(activeUnreversed.isWithinTatWindow, true);

  const futureTxn = calculateTatTimeline({
    transactionDate: "2026-12-20",
    tatDays: 5,
    reversed: "no",
    asOfDate: "2026-12-16"
  });
  assert.equal(futureTxn.isValid, false);

  const invalidDate = calculateTatTimeline({
    transactionDate: "2026-02-30",
    tatDays: 5,
    reversed: "no",
    asOfDate: "2026-03-05"
  });
  assert.equal(invalidDate.isValid, false);
});

test("compensation calculation enforces potential-only framing and flags ambiguous recipient", () => {
  const posRule = FAILED_TRANSACTION_RULES.find(
    (r) => r.incidentSubtype === "POS_NO_MERCHANT_CONFIRMATION"
  )!;
  const posTimeline = calculateTatTimeline({
    transactionDate: "2026-12-01",
    tatDays: 5,
    reversed: "no",
    asOfDate: "2026-12-08"
  });
  const posComp = calculatePotentialCompensation({
    rule: posRule,
    tatResult: posTimeline,
    claimantRole: "ORIGINATOR"
  });
  assert.equal(posComp.canDetermineAmount, true);
  assert.equal(posComp.daysDelayed, 2);
  assert.equal(posComp.potentialCompensationInr, 200);
  assert.equal(posComp.isGuaranteedEntitlement, false);

  const c2cRule = FAILED_TRANSACTION_RULES.find(
    (r) => r.incidentSubtype === "CARD_TO_CARD_BENEFICIARY_NOT_CREDITED"
  )!;
  const c2cTimeline = calculateTatTimeline({
    transactionDate: "2026-12-01",
    tatDays: 1,
    reversed: "no",
    asOfDate: "2026-12-04"
  });
  const c2cComp = calculatePotentialCompensation({
    rule: c2cRule,
    tatResult: c2cTimeline
  });
  assert.equal(c2cComp.canDetermineAmount, false);
  assert.equal(c2cComp.requiresManualReview, true);
  assert.equal(c2cComp.isGuaranteedEntitlement, false);
});

test("scope, exclusions, missing reversal date, fraud track, and manual review routing", () => {
  const nonDomestic = evaluateRegulatoryApplicability({
    paymentSystem: "UPI_P2P",
    transactionDate: "2026-12-01",
    senderDebited: true,
    isDomestic: false,
    reversed: "no"
  });
  assert.equal(nonDomestic.outcome, "OUTSIDE_VERIFIED_RULE_SCOPE");

  const credited = evaluateRegulatoryApplicability({
    paymentSystem: "IMPS",
    transactionDate: "2026-12-01",
    senderDebited: true,
    beneficiaryCredited: true,
    reversed: "no"
  });
  assert.equal(credited.outcome, "OUTSIDE_VERIFIED_RULE_SCOPE");

  const customerError = evaluateRegulatoryApplicability({
    paymentSystem: "UPI_P2P",
    transactionDate: "2026-12-01",
    senderDebited: true,
    customerAttributableFailure: true,
    reversed: "no"
  });
  assert.equal(customerError.outcome, "OUTSIDE_VERIFIED_RULE_SCOPE");

  const fraud = evaluateRegulatoryApplicability({
    paymentSystem: "UPI_MERCHANT",
    transactionDate: "2026-12-01",
    senderDebited: true,
    unauthorizedOrFraud: true,
    reversed: "no"
  });
  assert.equal(fraud.outcome, "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT");

  const missingRevDate = evaluateRegulatoryApplicability({
    paymentSystem: "ATM_MICRO_ATM",
    transactionDate: "2026-12-01",
    senderDebited: true,
    reversed: "yes",
    reversalDate: null
  });
  assert.equal(missingRevDate.outcome, "INSUFFICIENT_EVIDENCE");
  assert.ok(missingRevDate.missingFields.includes("reversalDate"));

  const aepsManual = evaluateAuditableClaim({
    paymentSystem: "AEPS",
    transactionDate: "2026-12-01",
    senderDebited: true,
    reversed: "no",
    asOfDate: "2026-12-10"
  });
  assert.equal(aepsManual.outcome, "MANUAL_REVIEW_REQUIRED");
});

test("Ombudsman eligibility handles RB-IOS 2021 vs 2026 transition, timelines, and filing window", () => {
  const preTransition = evaluateOmbudsmanEligibility({
    entityCoveredByScheme: true,
    submittedComplaintToEntity: true,
    hasProofOfPriorComplaint: true,
    entityComplaintDate: "2026-05-01",
    complaintReceivedOrFilingDate: "2026-06-15",
    asOfDate: "2026-06-15"
  });
  assert.equal(preTransition.applicableScheme, "RB_IOS_2021");
  assert.equal(preTransition.outcome, "POTENTIALLY_ELIGIBLE");
  assert.equal(preTransition.isGuaranteedAcceptability, false);

  const postTransitionTooEarly = evaluateOmbudsmanEligibility({
    entityCoveredByScheme: true,
    submittedComplaintToEntity: true,
    hasProofOfPriorComplaint: true,
    entityComplaintDate: "2026-08-01",
    complaintReceivedOrFilingDate: "2026-08-15",
    asOfDate: "2026-08-15"
  });
  assert.equal(postTransitionTooEarly.applicableScheme, "RB_IOS_2026");
  assert.equal(postTransitionTooEarly.outcome, "NOT_YET_ELIGIBLE");
  assert.equal(postTransitionTooEarly.earliestEligibleFilingDate, "2026-08-31");

  const postTransitionLaterComm = evaluateOmbudsmanEligibility({
    entityCoveredByScheme: true,
    submittedComplaintToEntity: true,
    hasProofOfPriorComplaint: true,
    entityComplaintDate: "2026-07-05",
    entityLastCommunicationDate: "2026-09-01",
    complaintReceivedOrFilingDate: "2026-10-01",
    asOfDate: "2026-10-01"
  });
  assert.equal(postTransitionLaterComm.applicableScheme, "RB_IOS_2026");
  assert.equal(postTransitionLaterComm.outcome, "POTENTIALLY_ELIGIBLE");
  // 90 days after 2026-09-01 is 2026-11-30
  assert.equal(postTransitionLaterComm.filingDeadlineDate, "2026-11-30");

  const timeBarred = evaluateOmbudsmanEligibility({
    entityCoveredByScheme: true,
    submittedComplaintToEntity: true,
    hasProofOfPriorComplaint: true,
    entityComplaintDate: "2026-07-01",
    complaintReceivedOrFilingDate: "2026-12-15",
    asOfDate: "2026-12-15"
  });
  assert.equal(timeBarred.outcome, "POTENTIALLY_TIME_BARRED");
});

test("legacy ruleEngine compatibility and en/hi/mr locale parity", () => {
  const legacyRes = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-01",
    amount: 500,
    senderDebited: true,
    reversed: "no",
    asOfDate: "2026-12-04"
  });
  assert.equal(legacyRes.status, "OVERDUE_CLAIM_READY");
  assert.equal(legacyRes.lateDays, 2);
  assert.equal(legacyRes.compensationInr, 200);
  assert.equal(legacyRes.isGuaranteedEntitlement, false);

  const i18nDir = path.resolve("src/i18n");
  const en = JSON.parse(fs.readFileSync(path.join(i18nDir, "en.json"), "utf8").replace(/^\uFEFF/, ""));
  const hi = JSON.parse(fs.readFileSync(path.join(i18nDir, "hi.json"), "utf8").replace(/^\uFEFF/, ""));
  const mr = JSON.parse(fs.readFileSync(path.join(i18nDir, "mr.json"), "utf8").replace(/^\uFEFF/, ""));

  const enKeys = Object.keys(en);
  assert.deepEqual(Object.keys(hi), enKeys);
  assert.deepEqual(Object.keys(mr), enKeys);

  for (const key of enKeys) {
    assert.equal(typeof en[key], "string");
    assert.equal(typeof hi[key], "string");
    assert.equal(typeof mr[key], "string");
    assert.ok(en[key].trim().length > 0);
    assert.ok(hi[key].trim().length > 0);
    assert.ok(mr[key].trim().length > 0);
  }
});


