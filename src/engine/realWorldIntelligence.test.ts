import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaim, type ClaimInput } from "./ruleEngine.ts";
import {
  anonymizeClaimForInsights,
  bucketAmountInr,
  classifyBankCategory,
  detectCaseInconsistencies,
  getSimilarCaseInsights
} from "./realWorldIntelligence.ts";

const baseClaim: ClaimInput = {
  type: "UPI_P2P",
  date: "2026-08-15", // Independence Day (national holiday)
  amount: 4250,
  bank: "HDFC Bank",
  txnId: "UTR622712345678",
  senderDebited: true,
  beneficiaryCredited: false,
  unauthorizedFraud: false,
  reversed: "no",
  reversalDate: "",
  compensationCredited: false,
  asOfDate: "2026-08-22"
};

test("1. anonymizeClaimForInsights strips all PII, buckets amounts & dates, and flags holidays", () => {
  const evaluation = evaluateClaim(baseClaim);
  const anon = anonymizeClaimForInsights(baseClaim, evaluation, {
    resolvedStage: "PRINCIPAL_NODAL_OFFICER",
    resolutionDays: 9,
    compensationReceived: true,
    bankExcuseCategory: "Claimed rahul@okhdfcbank credited Ref 9876543210"
  });

  const serialized = JSON.stringify(anon);
  assert.ok(!serialized.includes("UTR622712345678"), "Must strip UTR/txnId");
  assert.ok(!serialized.includes("HDFC"), "Must strip exact bank name");
  assert.ok(!serialized.includes("2026-08-15"), "Must strip exact transaction date");
  assert.ok(!serialized.includes("4250"), "Must strip exact transaction amount");
  assert.ok(!serialized.includes("rahul@okhdfcbank"), "Must scrub UPI handles/emails");
  assert.ok(!serialized.includes("9876543210"), "Must scrub numeric references");

  assert.equal(anon.bankCategory, "PRIVATE_SECTOR");
  assert.equal(anon.amountBucket, "₹1,000–₹10,000");
  assert.equal(anon.txnMonthBucket, "2026-08");
  assert.equal(anon.isWeekendOrHoliday, true);
  assert.equal(anon.resolution?.resolutionDays, 9);
});

test("2. bucketAmountInr and classifyBankCategory cover all ranges and Indian bank categories", () => {
  assert.equal(bucketAmountInr(500), "<₹1,000");
  assert.equal(bucketAmountInr(5000), "₹1,000–₹10,000");
  assert.equal(bucketAmountInr(25000), "₹10,000–₹50,000");
  assert.equal(bucketAmountInr(75000), ">₹50,000");
  assert.equal(bucketAmountInr(null), "UNKNOWN");

  assert.equal(classifyBankCategory("State Bank of India (SBI)"), "PUBLIC_SECTOR");
  assert.equal(classifyBankCategory("ICICI Bank"), "PRIVATE_SECTOR");
  assert.equal(classifyBankCategory("Paytm Payments Bank"), "PAYMENTS_BANK_UPI_APP");
  assert.equal(classifyBankCategory("Local Co-op Bank"), "OTHER");
});

test("3. detectCaseInconsistencies returns empty array for a clean valid claim", () => {
  const evaluation = evaluateClaim(baseClaim);
  const issues = detectCaseInconsistencies(baseClaim, evaluation, "2026-08-22");
  assert.equal(issues.length, 0);
});

test("4. detectCaseInconsistencies flags reversal before txn, future reversal, limit exceeded, and status conflict", () => {
  const conflictingClaim: ClaimInput = {
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 150000, // exceeds standard ₹1,00,000 UPI P2P cap
    bank: "SBI",
    senderDebited: true,
    beneficiaryCredited: true, // conflicts with reversed: "yes"
    reversed: "yes",
    reversalDate: "2026-12-08", // before txn date
    compensationCredited: true, // conflicts with 0 late days
    asOfDate: "2026-12-16"
  };

  const evaluation = evaluateClaim(conflictingClaim);
  const issues = detectCaseInconsistencies(conflictingClaim, evaluation, "2026-12-16");
  const codes = new Set(issues.map((i) => i.code));

  assert.ok(codes.has("REVERSAL_BEFORE_TXN"));
  assert.ok(codes.has("AMOUNT_EXCEEDS_CHANNEL_LIMIT"));
  assert.ok(codes.has("REVERSED_AND_BENEFICIARY_CREDITED"));
  assert.ok(codes.has("COMPENSATION_ASOF_CONFLICT"));

  const futureReversalClaim: ClaimInput = {
    ...baseClaim,
    reversed: "yes",
    reversalDate: "2026-08-30"
  };
  const futureIssues = detectCaseInconsistencies(
    futureReversalClaim,
    evaluateClaim(futureReversalClaim),
    "2026-08-22"
  );
  assert.ok(futureIssues.some((i) => i.code === "REVERSAL_IN_FUTURE"));
});

test("5. getSimilarCaseInsights matches channel, bank category, and blends local anonymised outcomes", () => {
  const atmClaim: ClaimInput = {
    type: "ATM",
    date: "2026-12-01",
    amount: 10000,
    bank: "State Bank of India",
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "no",
    asOfDate: "2026-12-16"
  };
  const evaluation = evaluateClaim(atmClaim);

  const localRecord1 = anonymizeClaimForInsights(atmClaim, evaluation, {
    resolvedStage: "PRINCIPAL_NODAL_OFFICER",
    resolutionDays: 12,
    compensationReceived: true
  });
  const localRecord2 = anonymizeClaimForInsights(atmClaim, evaluation, {
    resolvedStage: "RBI_OMBUDSMAN",
    resolutionDays: 18,
    compensationReceived: true
  });

  const insights = getSimilarCaseInsights(atmClaim, evaluation, [
    localRecord1,
    localRecord2
  ]);

  assert.equal(insights.channel, "ATM");
  assert.equal(insights.bankCategory, "PUBLIC_SECTOR");
  assert.equal(insights.localMatchingCases, 2);
  assert.equal(insights.localObservedMedianDays, 18);
  assert.ok(insights.commonBankExcuses.length >= 3);
  assert.ok(insights.upfrontHighLeverageProof.length >= 3);
  assert.ok(
    insights.escalationSuccessRatesPct.rbiOmbudsman >
      insights.escalationSuccessRatesPct.customerCare
  );
});
