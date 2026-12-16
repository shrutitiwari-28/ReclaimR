import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaim, type ClaimInput } from "./ruleEngine.ts";
import {
  advanceCaseStage,
  createDisputeCase,
  evaluateCaseStatus,
  generateCaseCalendarIcs,
  getEscalationChecklists,
  recordBankReply,
  recordBankSubmission
} from "./caseTracker.ts";
import {
  buildNodalEscalationNotice,
  buildOmbudsmanEscalationSummary
} from "./complaintLetter.ts";

const sampleUpiClaim: ClaimInput = {
  type: "UPI_P2P",
  date: "2026-12-01",
  amount: 3500,
  bank: "HDFC Bank",
  txnId: "UTR202612019999",
  senderDebited: true,
  beneficiaryCredited: false,
  unauthorizedFraud: false,
  reversed: "no",
  reversalDate: "",
  compensationCredited: false,
  asOfDate: "2026-12-05"
};

test("1. createDisputeCase initializes DRAFT stage, title, TAT deadline, and timeline", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const c = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_test_1",
    asOfDate: "2026-12-05"
  });

  assert.equal(c.caseId, "case_test_1");
  assert.equal(c.stage, "DRAFT");
  assert.match(c.title, /HDFC Bank/);
  assert.match(c.title, /2026-12-01/);
  assert.equal(c.tatDeadline, "2026-12-02");
  assert.equal(c.timelineEvents.length, 2);
});

test("2. recordBankSubmission computes 30-day bankResponseDueDate and 1-year ombudsmanFilingDeadline", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const initial = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_test_2",
    asOfDate: "2026-12-05"
  });
  const submitted = recordBankSubmission(initial, "2026-12-05", "SR900123", "Sent via email");

  assert.equal(submitted.stage, "SUBMITTED_TO_BANK");
  assert.equal(submitted.bankComplaintDate, "2026-12-05");
  assert.equal(submitted.bankComplaintRef, "SR900123");
  assert.equal(submitted.bankResponseDueDate, "2027-01-04");
  assert.equal(submitted.ombudsmanFilingDeadline, "2028-01-04");
});

test("3. evaluateCaseStatus updates live accrued ₹100/day compensation and fires TAT_BREACHED & FOLLOW_UP_DUE", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const initial = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_test_3",
    asOfDate: "2026-12-05"
  });
  const submitted = recordBankSubmission(initial, "2026-12-05", "SR900123");

  // 10 days after complaint (2026-12-15): 13 days past T+1 deadline (2026-12-02) => ₹1300
  const liveDay10 = evaluateCaseStatus(submitted, "2026-12-15");
  assert.equal(liveDay10.liveLateDays, 13);
  assert.equal(liveDay10.liveAccruedCompensationInr, 1300);
  assert.equal(liveDay10.daysSinceBankComplaint, 10);
  assert.equal(liveDay10.ombudsmanEligible, false);
  assert.ok(liveDay10.alerts.some((a) => a.code === "TAT_BREACHED"));
  assert.ok(liveDay10.alerts.some((a) => a.code === "FOLLOW_UP_DUE"));

  // 20 days after complaint (2026-12-25): 23 days past T+1 => ₹2300, Day-15 follow-up active
  const liveDay20 = evaluateCaseStatus(submitted, "2026-12-25");
  assert.equal(liveDay20.liveLateDays, 23);
  assert.equal(liveDay20.liveAccruedCompensationInr, 2300);
  const followUp = liveDay20.alerts.find((a) => a.code === "FOLLOW_UP_DUE");
  assert.ok(followUp);
  assert.match(followUp.title, /Day-15/);
});

test("4. evaluateCaseStatus unlocks OMBUDSMAN_ELIGIBLE after 30 calendar days without resolution", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const initial = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_test_4",
    asOfDate: "2026-12-05"
  });
  const submitted = recordBankSubmission(initial, "2026-12-05", "SR900123");

  // Exactly 30 days later: 2027-01-04
  const liveDay30 = evaluateCaseStatus(submitted, "2027-01-04");
  assert.equal(liveDay30.daysSinceBankComplaint, 30);
  assert.equal(liveDay30.ombudsmanEligible, true);
  assert.ok(liveDay30.alerts.some((a) => a.code === "OMBUDSMAN_ELIGIBLE"));
  assert.ok(!liveDay30.alerts.some((a) => a.code === "FOLLOW_UP_DUE"));
});

test("5. Unsatisfactory bank reply unlocks OMBUDSMAN_ELIGIBLE immediately and sets DEADLINE_APPROACHING near 1 year", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const initial = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_test_5",
    asOfDate: "2026-12-05"
  });
  const submitted = recordBankSubmission(initial, "2026-12-05", "SR900123");
  const replied = recordBankReply(
    submitted,
    "2026-12-10",
    "Closed without reversal or switch proof.",
    true
  );

  assert.equal(replied.stage, "OMBUDSMAN_READY");
  assert.equal(replied.ombudsmanFilingDeadline, "2027-12-10");

  // Day 11: immediately eligible even though only 5 days passed since bank complaint
  const liveImmediate = evaluateCaseStatus(replied, "2026-12-11");
  assert.equal(liveImmediate.ombudsmanEligible, true);
  assert.ok(liveImmediate.alerts.some((a) => a.code === "OMBUDSMAN_ELIGIBLE"));

  // Within 30 days of 2027-12-10 (e.g., 2027-11-25 => 15 days left)
  const liveNearExpiry = evaluateCaseStatus(replied, "2027-11-25");
  assert.equal(liveNearExpiry.daysUntilOmbudsmanDeadline, 15);
  assert.ok(liveNearExpiry.alerts.some((a) => a.code === "DEADLINE_APPROACHING"));
});

test("6. Guided checklists reflect stage progression and generateCaseCalendarIcs outputs valid RFC 5545 events", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const initial = createDisputeCase(sampleUpiClaim, evaluation, {
    caseId: "case_ics_test",
    asOfDate: "2026-12-05"
  });
  const submitted = recordBankSubmission(initial, "2026-12-05", "SR777888");
  const escalated = advanceCaseStage(submitted, "ESCALATED_NODAL", "2026-12-15", "Sent PNO notice");
  const live = evaluateCaseStatus(escalated, "2026-12-15");

  const checklists = getEscalationChecklists(escalated, live);
  assert.equal(checklists.length, 2);
  assert.equal(checklists[0].items.every((i) => i.completed), true);

  const ics = generateCaseCalendarIcs(escalated);
  assert.match(ics, /^BEGIN:VCALENDAR/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261202/); // TAT deadline
  assert.match(ics, /DTSTART;VALUE=DATE:20261212/); // Day 7 follow-up
  assert.match(ics, /DTSTART;VALUE=DATE:20261220/); // Day 15 follow-up
  assert.match(ics, /DTSTART;VALUE=DATE:20270104/); // 30-day Ombudsman unlock
  assert.match(ics, /DTSTART;VALUE=DATE:20280104/); // 1-year Ombudsman deadline
});

test("7. Nodal Officer and Ombudsman escalation letter generators support EN, HI, and MR", () => {
  const evaluation = evaluateClaim(sampleUpiClaim);
  const payload = {
    locale: "en" as const,
    claim: sampleUpiClaim,
    evaluation,
    bankComplaintDate: "2026-12-05",
    bankComplaintRef: "SR900123",
    daysElapsedSinceComplaint: 31,
    liveLateDays: 34,
    liveAccruedCompensationInr: 3400,
    asOfDate: "2027-01-05"
  };

  const nodalEn = buildNodalEscalationNotice(payload);
  assert.match(nodalEn.subject, /SR900123/);
  assert.match(nodalEn.body, /₹3400/);
  assert.match(nodalEn.body, /DPSS\.CO\.PD\.No\.629/);

  const ombEn = buildOmbudsmanEscalationSummary(payload);
  assert.match(ombEn.subject, /₹6900/); // 3500 principal + 3400 compensation
  assert.match(ombEn.body, /31 calendar days/);

  const nodalHi = buildNodalEscalationNotice({ ...payload, locale: "hi" });
  assert.match(nodalHi.body, /प्रधान नोडल अधिकारी/);
  assert.match(nodalHi.body, /₹3400/);

  const ombMr = buildOmbudsmanEscalationSummary({ ...payload, locale: "mr" });
  assert.match(ombMr.body, /लोकपाल कार्यालय/);
  assert.match(ombMr.body, /₹6900/);
});
