import test from "node:test";
import assert from "node:assert/strict";
import { evaluateClaim } from "../../engine/ruleEngine.ts";
import { ingestEvidenceBatch } from "../ingestion/ingestionService.ts";
import { extractTransactionFromEvidence } from "../extraction/extractionService.ts";
import {
  applyUserCorrection,
  buildProvenanceRecords,
  confirmProvenanceField
} from "../provenance/provenanceStore.ts";
import { reconcileEvidence } from "../reconciliation/reconciliationService.ts";
import { buildContextualChecklist } from "../checklist/completenessService.ts";
import { buildTransactionTimeline } from "../timeline/timelineBuilder.ts";
import {
  buildEvidenceSummaryExport,
  serializeEvidenceSummaryJson
} from "../export/evidenceSummaryExport.ts";
import {
  computeEvidenceSnapshot,
  correctFieldAndReconcile,
  ingestAndExtractBatch,
  mergeReconciledIntoClaim
} from "../evidenceWorkspaceService.ts";

test("ingestion handles multi-format inputs, duplicates, scanned/encrypted/corrupt PDFs & unsupported files", async () => {
  const selectablePdfBytes = new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n(INR 1500.00 Debited via UPI UTR 412345678901 on 10/12/2026) Tj\n%%EOF"
  );
  const scannedPdfBytes = new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF"
  );
  const encryptedPdfBytes = new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF"
  );
  const corruptPdfBytes = new TextEncoder().encode("NOT A REAL PDF FILE");

  const batch = await ingestEvidenceBatch([
    {
      fileName: "stmt.pdf",
      mimeType: "application/pdf",
      bytes: selectablePdfBytes
    },
    {
      fileName: "stmt-copy.pdf",
      mimeType: "application/pdf",
      bytes: selectablePdfBytes
    },
    {
      fileName: "scanned.pdf",
      mimeType: "application/pdf",
      bytes: scannedPdfBytes
    },
    {
      fileName: "locked.pdf",
      mimeType: "application/pdf",
      bytes: encryptedPdfBytes
    },
    {
      fileName: "broken.pdf",
      mimeType: "application/pdf",
      bytes: corruptPdfBytes
    },
    {
      fileName: "alert.txt",
      text: "Acct XX1234 debited for Rs. 1,500.00 on 10/12/2026 via UPI Ref 412345678901"
    },
    {
      fileName: "malware.exe",
      mimeType: "application/x-msdownload",
      bytes: new Uint8Array([1, 2, 3])
    }
  ]);

  assert.equal(batch.items.length, 6);
  assert.equal(batch.rejected.length, 1);

  const firstPdf = batch.items[0];
  const dupPdf = batch.items[1];
  const scannedPdf = batch.items[2];
  const lockedPdf = batch.items[3];
  const brokenPdf = batch.items[4];
  const smsItem = batch.items[5];

  assert.equal(firstPdf.ingestStatus, "READY");
  assert.equal(dupPdf.isDuplicateOfEvidenceId, firstPdf.evidenceId);
  assert.equal(scannedPdf.ingestStatus, "NEEDS_OCR");
  assert.equal(lockedPdf.ingestStatus, "PASSWORD_PROTECTED");
  assert.equal(brokenPdf.ingestStatus, "CORRUPTED");
  assert.equal(smsItem.kind, "SMS_TEXT");
});

test("extraction, provenance, correction history, conflict reconciliation, checklist, timeline & export work end-to-end", async () => {
  const snap1 = await ingestAndExtractBatch({
    inputs: [
      {
        fileName: "sms.txt",
        text: "Acct XX8899 debited for Rs. 2,500.00 on 01/12/2026 UPI Ref 998877665544"
      },
      {
        fileName: "receipt.txt",
        text: "Amount Rs. 3,000.00 on 01/12/2026 UPI Ref 998877665544"
      }
    ],
    existingItems: [],
    existingExtractions: {},
    existingProvenance: [],
    hintsByIndex: {
      0: { reversalStatus: "UNKNOWN" },
      1: { amount: "3000.00", reversalStatus: "UNKNOWN" }
    }
  });

  const ev1 = snap1.items[0];
  const ev2 = snap1.items[1];

  // Unknown must remain UNKNOWN, never guessed as false
  assert.equal(snap1.extractionsByEvidenceId[ev1.evidenceId].reversalStatus, "UNKNOWN");
  // Raw amount preserved separately from normalised INR number
  assert.equal(snap1.extractionsByEvidenceId[ev1.evidenceId].rawAmountText, "2,500.00");
  assert.equal(snap1.extractionsByEvidenceId[ev1.evidenceId].amountInr, 2500);
  assert.equal(snap1.extractionsByEvidenceId[ev1.evidenceId].transactionDate, "2026-12-01");

  // Confidence is never proof of authenticity
  assert.equal(snap1.provenanceRecords[0].isAuthenticityProof, false);

  // Conflict detected across evidence sources
  assert.equal(snap1.reconciliation.matchedGroups.length, 1);
  assert.equal(
    snap1.reconciliation.conflicts.some((c) => c.fieldPath === "amountInr"),
    true
  );

  // User corrects amount on ev1 and re-runs reconciliation
  const snap2 = correctFieldAndReconcile({
    items: snap1.items,
    extractionsByEvidenceId: snap1.extractionsByEvidenceId,
    provenanceRecords: snap1.provenanceRecords,
    evidenceId: ev1.evidenceId,
    fieldPath: "amountInr",
    nextNormalisedValue: 2500,
    note: "Verified against bank statement"
  });

  const correctedRec = snap2.provenanceRecords.find(
    (r) => r.evidenceId === ev1.evidenceId && r.fieldPath === "amountInr"
  );
  assert.equal(correctedRec?.verificationStatus, "USER_CORRECTED");
  assert.equal(correctedRec?.correctionHistory.length, 1);
  assert.equal(snap2.reconciliation.reconciledFacts.amountInr.value, 2500);
  assert.equal(snap2.reconciliation.reconciledFacts.amountInr.isUserConfirmed, true);

  // Optional fields missing must not block user
  assert.equal(snap2.checklist.isBlocked, false);
  assert.equal(
    snap2.checklist.items.some((i) => i.requirement === "OPTIONAL" && !i.satisfied),
    true
  );

  // Timeline events carry sourceType and sourceRefId
  assert.equal(snap2.timeline.length > 0, true);
  assert.equal(
    snap2.timeline.every((t) => Boolean(t.sourceType) && Boolean(t.sourceRefId)),
    true
  );

  // Traceable export clearly marked as generated summary
  assert.equal(snap2.summaryExport.isGeneratedSummary, true);
  const parsedJson = JSON.parse(snap2.summaryJson);
  assert.equal(parsedJson.isGeneratedSummary, true);

  // Reconciled claim merges cleanly into Phase 1 evaluation
  const mergedClaim = mergeReconciledIntoClaim(
    {
      type: "UPI_P2P",
      date: "2026-12-01",
      amount: 3000,
      bank: "HDFC Bank",
      txnId: "",
      senderDebited: true,
      beneficiaryCredited: false,
      unauthorizedFraud: false,
      reversed: "no",
      reversalDate: "",
      compensationCredited: false,
      asOfDate: "2026-12-16"
    },
    snap2.reconciliation.reconciledFacts ? snap2.reconciliation : computeEvidenceSnapshot({
      items: snap2.items,
      extractionsByEvidenceId: snap2.extractionsByEvidenceId,
      provenanceRecords: snap2.provenanceRecords
    }).reconciliation
  );
  assert.equal(mergedClaim.amount, 2500);
  assert.equal(mergedClaim.txnId, "998877665544");
  const evalOut = evaluateClaim(mergedClaim);
  assert.ok(evalOut.status.length > 0);

  // Direct store helpers sanity check
  const directExt = extractTransactionFromEvidence(ev2, { reversalStatus: "UNKNOWN" });
  const directProv = confirmProvenanceField(
    buildProvenanceRecords({
      evidenceId: ev2.evidenceId,
      sourceLabel: "receipt.txt",
      extracted: directExt
    }),
    ev2.evidenceId,
    "transactionDate"
  );
  const directReport = reconcileEvidence([ev2], directProv);
  const directChecklist = buildContextualChecklist("UPI", directReport);
  const directTimeline = buildTransactionTimeline({ items: [ev2], report: directReport });
  const directSummary = buildEvidenceSummaryExport({
    items: [ev2],
    report: directReport,
    checklist: directChecklist,
    timeline: directTimeline
  });
  assert.equal(typeof serializeEvidenceSummaryJson(directSummary), "string");
  assert.equal(
    applyUserCorrection(directProv, {
      evidenceId: ev2.evidenceId,
      fieldPath: "amountInr",
      nextNormalisedValue: 3000
    }).some((r) => r.fieldPath === "amountInr" && r.correctionHistory.length === 1),
    true
  );
});
