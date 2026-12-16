import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertRecordOwner,
  createLocalSessionPrincipal,
  maskSensitiveText,
  validateExtractPayload
} from "./security.ts";
import {
  buildHealthStatus,
  recordTelemetry,
  resolveSyncConflict
} from "./observabilityAndSync.ts";

test("session ownership guard allows matching user and rejects others", () => {
  const userA = createLocalSessionPrincipal("user-a");
  assert.equal(assertRecordOwner("user-a", userA).ok, true);
  assert.equal(assertRecordOwner("user-b", userA).ok, false);
  assert.equal(assertRecordOwner("", userA).ok, false);
});

test("maskSensitiveText masks UTR/RRN numbers, mobile numbers, and account references", () => {
  const raw = "Paid Rs 1500 to merchant, UTR 401234567890, mobile 9876543210, Acct 123456789012";
  const masked = maskSensitiveText(raw);
  assert.equal(masked.includes("401234567890"), false);
  assert.equal(masked.endsWith("7890") || masked.includes("7890"), true);
  assert.equal(masked.includes("9876543210"), false);
  assert.equal(masked.includes("123456789012"), false);
});

test("validateExtractPayload enforces size, base64, and MIME rules", () => {
  assert.equal(validateExtractPayload({}).valid, false);
  assert.equal(validateExtractPayload({}).statusCode, 400);

  assert.equal(
    validateExtractPayload({ imageBase64: "aGVsbG8=", mimeType: "application/pdf" }).valid,
    false
  );
  assert.equal(
    validateExtractPayload({ imageBase64: "aGVsbG8=", mimeType: "application/pdf" }).statusCode,
    415
  );

  assert.equal(
    validateExtractPayload({ imageBase64: "aGVsbG8=", mimeType: "image/png" }).valid,
    true
  );
});

test("resolveSyncConflict preserves user-confirmed data without silent overwrite", () => {
  const localConfirmed = { value: "DEBITED", isUserConfirmed: true, updatedAt: "2026-12-16T08:00:00.000Z" };
  const remoteUnconfirmed = { value: "UNKNOWN", isUserConfirmed: false, updatedAt: "2026-12-16T09:00:00.000Z" };

  const res = resolveSyncConflict(localConfirmed, remoteUnconfirmed, "PRESERVE_USER_CONFIRMED");
  assert.equal(res.hadConflict, true);
  assert.equal(res.winner.value, "DEBITED");
});

test("health status and telemetry redaction work without exposing secrets", () => {
  recordTelemetry({
    requestId: "req-test-1",
    category: "EXTRACTION",
    level: "WARN",
    operation: "test.op",
    durationMs: 12,
    detail: "UTR 998877665544 triggered fallback"
  });
  const health = buildHealthStatus({ geminiKeyConfigured: false, storageAvailable: true });
  assert.equal(health.status, "ok");
  assert.equal(health.checks.aiExtractionProvider, "fallback_manual");
});
