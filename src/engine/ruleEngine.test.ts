import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaim } from "./ruleEngine.ts";

test("1. UPI P2P (T+1) unreversed calculates ₹100/day past T+1", () => {
  const res = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "no",
    asOfDate: "2026-12-16"
  });
  assert.equal(res.status, "OVERDUE_CLAIM_READY");
  assert.equal(res.deadline, "2026-12-11");
  assert.equal(res.lateDays, 5);
  assert.equal(res.compensationInr, 500);
});

test("2. UPI P2P reversed late flags penalty check up to reversal date", () => {
  const res = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-01",
    amount: 4000,
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "yes",
    reversalDate: "2026-12-06",
    asOfDate: "2026-12-16"
  });
  assert.equal(res.status, "REVERSED_CHECK_PENALTY");
  assert.equal(res.deadline, "2026-12-02");
  assert.equal(res.lateDays, 4);
  assert.equal(res.compensationInr, 400);
});

test("3. UPI Merchant (T+5) inside window returns CLOCK_ACTIVE with ₹0", () => {
  const res = evaluateClaim({
    type: "UPI_MERCHANT",
    date: "2026-12-13",
    amount: 1200,
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "no",
    asOfDate: "2026-12-16"
  });
  assert.equal(res.status, "CLOCK_ACTIVE");
  assert.equal(res.deadline, "2026-12-18");
  assert.equal(res.lateDays, 0);
  assert.equal(res.compensationInr, 0);
});

test("4. IMPS reversed on T+1 deadline has 0 late days and ₹0 compensation", () => {
  const res = evaluateClaim({
    type: "IMPS",
    date: "2026-12-10",
    amount: 10000,
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "yes",
    reversalDate: "2026-12-11",
    asOfDate: "2026-12-16"
  });
  assert.equal(res.status, "REVERSED_CHECK_PENALTY");
  assert.equal(res.deadline, "2026-12-11");
  assert.equal(res.lateDays, 0);
  assert.equal(res.compensationInr, 0);
});

test("5. Unsure reversal status returns INSUFFICIENT_EVIDENCE instead of guessing", () => {
  const res = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    senderDebited: true,
    beneficiaryCredited: false,
    reversed: "unsure",
    asOfDate: "2026-12-16"
  });
  assert.equal(res.status, "INSUFFICIENT_EVIDENCE");
  assert.ok(res.missingFields.includes("reversed"));
  assert.equal(res.compensationInr, 0);
});

test("6. Beneficiary credited or unauthorized fraud is refused under TAT circular", () => {
  const credited = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    senderDebited: true,
    beneficiaryCredited: true,
    reversed: "no",
    asOfDate: "2026-12-16"
  });
  assert.equal(credited.status, "NOT_ELIGIBLE");

  const fraud = evaluateClaim({
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    senderDebited: true,
    beneficiaryCredited: false,
    unauthorizedFraud: true,
    reversed: "no",
    asOfDate: "2026-12-16"
  });
  assert.equal(fraud.status, "OUT_OF_SCOPE_FRAUD");
});
