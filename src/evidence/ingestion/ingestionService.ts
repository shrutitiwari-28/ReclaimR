import type { EvidenceIngestStatus, EvidenceItem, EvidenceKind } from "../schemas/evidenceTypes.ts";
import { computeSha256Hex, validateEvidenceFile, validatePastedText } from "./fileValidation.ts";
import { parsePdfBytes, parseTextEvidence } from "./pdfAndTextParser.ts";

export interface RawEvidenceInput {
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  bytes?: Uint8Array;
  text?: string;
  preferredKind?: EvidenceKind;
  caseId?: string;
}

export interface IngestBatchResult {
  items: EvidenceItem[];
  rejected: Array<{
    sourceName: string;
    reason: string;
  }>;
}

let seq = 1;
function nextEvidenceId(): string {
  seq += 1;
  return `ev_${Date.now().toString(36)}_${seq.toString(36)}`;
}

export async function ingestEvidenceBatch(
  inputs: RawEvidenceInput[],
  existingItems: EvidenceItem[] = []
): Promise<IngestBatchResult> {
  const seenHashes = new Map<string, string>();
  for (const existing of existingItems) {
    if (existing.sha256Hash && !seenHashes.has(existing.sha256Hash)) {
      seenHashes.set(existing.sha256Hash, existing.evidenceId);
    }
  }

  const items: EvidenceItem[] = [];
  const rejected: Array<{ sourceName: string; reason: string }> = [];
  const nowIso = new Date().toISOString();

  for (const input of inputs) {
    const label = input.fileName || input.preferredKind || "pasted-evidence";

    if (typeof input.text === "string" && !input.bytes) {
      const textCheck = validatePastedText(input.text);
      if (!textCheck.valid) {
        rejected.push({ sourceName: label, reason: textCheck.reason || "Invalid text input." });
        continue;
      }

      const utf8Bytes = new TextEncoder().encode(input.text.trim());
      const sha256Hash = await computeSha256Hex(utf8Bytes);
      const parsed = parseTextEvidence(input.text, input.preferredKind);
      const evidenceId = nextEvidenceId();
      const duplicateOf = seenHashes.get(sha256Hash) ?? null;
      if (!duplicateOf) seenHashes.set(sha256Hash, evidenceId);

      items.push({
        evidenceId,
        caseId: input.caseId,
        kind: parsed.kind,
        fileName: input.fileName,
        mimeType: input.mimeType || "text/plain",
        sizeBytes: utf8Bytes.byteLength,
        sha256Hash,
        isDuplicateOfEvidenceId: duplicateOf,
        ingestStatus: parsed.ingestStatus,
        ingestMessage: duplicateOf
          ? `Exact duplicate of ${duplicateOf} (kept as separate record for auditability).`
          : parsed.message,
        extractedTextPreview: parsed.extractedText.slice(0, 600),
        uploadedAt: nowIso
      });
      continue;
    }

    const bytes = input.bytes;
    const sizeBytes = bytes ? bytes.byteLength : (input.sizeBytes ?? 0);
    const fileCheck = validateEvidenceFile({
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes,
      preferredKind: input.preferredKind
    });

    if (!fileCheck.valid || !fileCheck.kind) {
      rejected.push({
        sourceName: label,
        reason: fileCheck.reason || "Unsupported or invalid file."
      });
      continue;
    }

    const evidenceId = nextEvidenceId();
    const sha256Hash = bytes ? await computeSha256Hex(bytes) : `meta_${sizeBytes}_${label}`;
    const duplicateOf = seenHashes.get(sha256Hash) ?? null;
    if (!duplicateOf && bytes) seenHashes.set(sha256Hash, evidenceId);

    let ingestStatus: EvidenceIngestStatus = "READY";
    let ingestMessage: string | undefined;
    let extractedTextPreview: string | undefined;

    if (fileCheck.kind === "PDF_RECEIPT" || fileCheck.kind === "PDF_STATEMENT") {
      if (!bytes) {
        ingestStatus = "NEEDS_OCR";
        ingestMessage = "PDF bytes unavailable in offline metadata; vision/OCR or manual entry required.";
      } else {
        const pdfRes = parsePdfBytes(bytes, fileCheck.kind);
        ingestStatus = pdfRes.ingestStatus;
        ingestMessage = pdfRes.message;
        extractedTextPreview = pdfRes.extractedText.slice(0, 600) || undefined;
      }
    } else if (fileCheck.kind === "OTHER_DOC" && bytes) {
      const txtRes = parseTextEvidence(new TextDecoder("utf-8", { fatal: false }).decode(bytes), "OTHER_DOC");
      ingestStatus = txtRes.ingestStatus;
      extractedTextPreview = txtRes.extractedText.slice(0, 600) || undefined;
    }

    if (duplicateOf) {
      ingestMessage = `Duplicate file matching ${duplicateOf} (SHA-256 match).`;
    }

    items.push({
      evidenceId,
      caseId: input.caseId,
      kind: fileCheck.kind,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes,
      sha256Hash,
      isDuplicateOfEvidenceId: duplicateOf,
      ingestStatus,
      ingestMessage,
      extractedTextPreview,
      uploadedAt: nowIso
    });
  }

  return { items, rejected };
}
