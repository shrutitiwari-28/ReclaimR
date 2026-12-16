import test from "node:test";
import assert from "node:assert/strict";
import {
  parseExtractionPayload,
  reconcileExtraction,
  requestExtraction
} from "./extractionReconciler.ts";
import {
  clearQueuedExtractionJobs,
  drainQueuedExtractionJobs,
  enqueueExtractionJob,
  getQueuedExtractionJobs
} from "./offlineQueue.ts";
import type { ClaimInput } from "./ruleEngine.ts";

test("parseExtractionPayload sanitizes malformed, invalid, and partial responses", () => {
  const fromNull = parseExtractionPayload(null);
  assert.equal(fromNull.fallbackToManual, true);
  assert.equal(fromNull.type, null);

  const fromInvalid = parseExtractionPayload({
    type: "CRYPTO_TRANSFER",
    date: "16/12/2026",
    amount: -500,
    bank: "   ",
    txn_id: "UTR123456789",
    confidence: { txn_id: 0.92, amount: 5 }
  });
  assert.equal(fromInvalid.type, null);
  assert.equal(fromInvalid.date, null);
  assert.equal(fromInvalid.amount, null);
  assert.equal(fromInvalid.bank, null);
  assert.equal(fromInvalid.txnId, "UTR123456789");
  assert.equal(fromInvalid.confidence.txnId, 0.92);
  assert.equal(fromInvalid.confidence.amount, undefined);
  assert.equal(fromInvalid.fallbackToManual, false);
});

test("reconcileExtraction protects confirmed and manually edited fields and surfaces conflicts", () => {
  const currentClaim: ClaimInput = {
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    bank: "HDFC Bank",
    txnId: "",
    senderDebited: true,
    beneficiaryCredited: false,
    unauthorizedFraud: false,
    reversed: "no",
    asOfDate: "2026-12-16"
  };

  const result = reconcileExtraction({
    currentClaim,
    currentProvenance: {
      bank: "manual",
      type: "manual",
      date: "confirmed",
      amount: "manual",
      txnId: "manual",
      reversed: "manual"
    },
    manuallyEditedFields: new Set(["amount"]),
    extracted: parseExtractionPayload({
      type: "IMPS",
      date: "2026-12-08",
      amount: 9999,
      bank: "SBI",
      txn_id: "UTR99887766",
      confidence: { type: 0.88, date: 0.71, amount: 0.65, txn_id: 0.95 }
    }),
    auditTime: "16:45"
  });

  // Confirmed date & manually edited amount are NEVER overwritten
  assert.equal(result.nextClaim.date, "2026-12-10");
  assert.equal(result.nextClaim.amount, 2500);
  assert.equal(result.nextProvenance.date, "confirmed");

  // Unprotected fields are updated and marked extracted
  assert.equal(result.nextClaim.type, "IMPS");
  assert.equal(result.nextClaim.bank, "SBI");
  assert.equal(result.nextClaim.txnId, "UTR99887766");
  assert.equal(result.nextProvenance.txnId, "extracted");

  // Conflicts surfaced cleanly
  assert.equal(result.conflicts.length, 2);
  assert.deepEqual(
    result.conflicts.map((c) => `${c.field}:${c.reason}`).sort(),
    ["amount:manually_edited", "date:confirmed"]
  );

  // Append-only audit entries only for applied fields
  assert.deepEqual(
    result.newAuditEntries.map((e) => e.field).sort(),
    ["bank", "txnId", "type"]
  );
});

test("requestExtraction handles HTTP 429, 500, malformed JSON, and timeout cleanly", async () => {
  const rateLimited = await requestExtraction({
    imageBase64: "abc",
    mimeType: "image/png",
    fetcher: async () => new Response("Too Many Requests", { status: 429 })
  });
  assert.equal(rateLimited.ok, false);
  assert.equal(rateLimited.retryable, true);
  assert.match(rateLimited.errorMessage ?? "", /429/);

  const serverError = await requestExtraction({
    imageBase64: "abc",
    mimeType: "image/png",
    fetcher: async () => new Response("Internal Error", { status: 500 })
  });
  assert.equal(serverError.ok, false);
  assert.equal(serverError.retryable, true);
  assert.match(serverError.errorMessage ?? "", /500/);

  const malformed = await requestExtraction({
    imageBase64: "abc",
    mimeType: "image/png",
    fetcher: async () => new Response("<html>Not JSON</html>", { status: 200 })
  });
  assert.equal(malformed.ok, false);
  assert.equal(malformed.retryable, false);
  assert.match(malformed.errorMessage ?? "", /malformed/i);

  const timedOut = await requestExtraction({
    imageBase64: "abc",
    mimeType: "image/png",
    timeoutMs: 15,
    fetcher: async (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Request aborted");
          err.name = "AbortError";
          reject(err);
        });
      })
  });
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.retryable, true);
  assert.match(timedOut.errorMessage ?? "", /timed out/i);
});

test("offlineQueue stays in-memory and drains retryable vs succeeded jobs on reconnect", async () => {
  await clearQueuedExtractionJobs();

  await enqueueExtractionJob({
    id: "job_1",
    imageBase64: "in_memory_only_1",
    mimeType: "image/png",
    createdAt: "2026-12-16T10:00:00.000Z"
  });
  await enqueueExtractionJob({
    id: "job_2",
    imageBase64: "in_memory_only_2",
    mimeType: "image/png",
    createdAt: "2026-12-16T10:01:00.000Z"
  });

  const queued = await getQueuedExtractionJobs();
  assert.equal(queued.length, 2);

  // First reconnect: job_1 succeeds, job_2 hits retryable failure (e.g., 429)
  const firstDrain = await drainQueuedExtractionJobs(async (job) => {
    if (job.id === "job_1") return { ok: true, retryable: false };
    return { ok: false, retryable: true };
  });
  assert.deepEqual(firstDrain, { processed: 1, failed: 1, remaining: 1 });

  const remainingJobs = await getQueuedExtractionJobs();
  assert.equal(remainingJobs.length, 1);
  assert.equal(remainingJobs[0].id, "job_2");

  // Second reconnect: job_2 succeeds
  const secondDrain = await drainQueuedExtractionJobs(async () => ({
    ok: true,
    retryable: false
  }));
  assert.deepEqual(secondDrain, { processed: 1, failed: 0, remaining: 0 });
  assert.equal((await getQueuedExtractionJobs()).length, 0);
});
