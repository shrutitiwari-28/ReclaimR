import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaim, type ClaimInput } from "./ruleEngine.ts";
import {
  buildRebuttalLetter,
  classifyBankReplyLocally,
  crossCheckBankReply,
  type BankReplyAnalysis
} from "./disputeCopilot.ts";

const overdueUpiClaim: ClaimInput = {
  type: "UPI_P2P",
  date: "2026-12-10",
  amount: 2500,
  bank: "HDFC Bank",
  txnId: "UTR634512345678",
  senderDebited: true,
  beneficiaryCredited: false,
  unauthorizedFraud: false,
  reversed: "no",
  reversalDate: "",
  asOfDate: "2026-12-16"
};

test("1. Claimed Beneficiary Credited triggers DEMAND_SWITCH_PROOF and cites T+1 & ₹500", () => {
  const evaluation = evaluateClaim(overdueUpiClaim);
  const analysis = classifyBankReplyLocally(
    "Dear customer, your transaction was successfully credited to beneficiary account. Ref SR998877.",
    "en",
    overdueUpiClaim,
    evaluation
  );
  assert.equal(analysis.bankReasonCategory, "Claimed Beneficiary Credited");

  const crossCheck = crossCheckBankReply(analysis, overdueUpiClaim, evaluation);
  assert.equal(crossCheck.recommendedAction, "DEMAND_SWITCH_PROOF");
  assert.equal(crossCheck.compensationInr, 500);
  assert.equal(crossCheck.lateDays, 5);
  assert.match(crossCheck.deterministicCounterArgument, /DPSS\.CO\.PD\.No\.629/);
  assert.ok(crossCheck.contradictions.some((c) => c.includes("beneficiary")));
});

test("2. Cited Internal TAT triggers ESCALATE_TO_NODAL_OFFICER and overrides working-day SLA", () => {
  const evaluation = evaluateClaim(overdueUpiClaim);
  const analysis = classifyBankReplyLocally(
    "Please wait 7-10 working days as per our internal TAT for reconciliation.",
    "en",
    overdueUpiClaim,
    evaluation
  );
  assert.equal(analysis.bankReasonCategory, "Cited Internal TAT");

  const crossCheck = crossCheckBankReply(analysis, overdueUpiClaim, evaluation);
  assert.equal(crossCheck.recommendedAction, "ESCALATE_TO_NODAL_OFFICER");
  assert.match(crossCheck.deterministicCounterArgument, /calendar days/);
});

test("3. Generic Closure Without Reason recommends FILE_RBI_OMBUDSMAN", () => {
  const evaluation = evaluateClaim(overdueUpiClaim);
  const analysis: BankReplyAnalysis = {
    bankReasonCategory: "Generic Closure Without Reason",
    bankClaimedFacts: ["Ticket closed on 2026-12-15"],
    jargonDecoded: "Bank closed the ticket without explanation.",
    weaknessesAndContradictions: [],
    missingBankProof: [],
    quotedRejectionExcerpt: "Your complaint has been closed. Regret inconvenience.",
    source: "gemini"
  };

  const crossCheck = crossCheckBankReply(analysis, overdueUpiClaim, evaluation);
  assert.equal(crossCheck.recommendedAction, "FILE_RBI_OMBUDSMAN");
  assert.equal(crossCheck.recommendedEscalationLevel, "L2_OMBUDSMAN");
});

test("4. Insufficient evidence forces SUBMIT_MISSING_INFO regardless of bank reply", () => {
  const incompleteClaim: ClaimInput = {
    ...overdueUpiClaim,
    reversed: "unsure"
  };
  const evaluation = evaluateClaim(incompleteClaim);
  const analysis = classifyBankReplyLocally(
    "Transaction successfully credited to beneficiary.",
    "en",
    incompleteClaim,
    evaluation
  );

  const crossCheck = crossCheckBankReply(analysis, incompleteClaim, evaluation);
  assert.equal(crossCheck.recommendedAction, "SUBMIT_MISSING_INFO");
  assert.equal(crossCheck.compensationInr, 0);
});

test("5. Rebuttal letter quotes bank rejection, circular, and supports EN/HI/MR", () => {
  const evaluation = evaluateClaim(overdueUpiClaim);
  const analysis = classifyBankReplyLocally(
    "Please contact the merchant directly for refund.",
    "en",
    overdueUpiClaim,
    evaluation
  );
  const crossCheck = crossCheckBankReply(analysis, overdueUpiClaim, evaluation);

  const enLetter = buildRebuttalLetter({
    locale: "en",
    level: "L1_NODAL",
    claim: overdueUpiClaim,
    evaluation,
    analysis,
    crossCheck
  });
  assert.match(enLetter.subject, /Blamed Customer\/Merchant/);
  assert.match(enLetter.body, /₹500/);
  assert.match(enLetter.body, /DPSS\.CO\.PD\.No\.629/);
  assert.match(enLetter.body, /Please contact the merchant directly/);

  const hiLetter = buildRebuttalLetter({
    locale: "hi",
    level: "L2_OMBUDSMAN",
    claim: overdueUpiClaim,
    evaluation,
    analysis,
    crossCheck
  });
  assert.match(hiLetter.body, /लोकपाल/);
  assert.match(hiLetter.body, /₹500/);

  const mrLetter = buildRebuttalLetter({
    locale: "mr",
    level: "L1_NODAL",
    claim: overdueUpiClaim,
    evaluation,
    analysis,
    crossCheck
  });
  assert.match(mrLetter.body, /नोडल अधिकारी/);
  assert.match(mrLetter.body, /₹500/);
});
