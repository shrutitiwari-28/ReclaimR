import type { EvidenceIngestStatus, EvidenceKind } from "../schemas/evidenceTypes.ts";

export interface ParsedContentResult {
  ingestStatus: EvidenceIngestStatus;
  kind: EvidenceKind;
  extractedText: string;
  message?: string;
}

export function classifyTextKind(text: string, fallbackKind: EvidenceKind = "OTHER_DOC"): EvidenceKind {
  const hasEmailMarkers =
    /\b(subject:|from:|to:|dear customer|statement period|e-statement|transaction alert)\b/i.test(text);
  if (hasEmailMarkers) return "EMAIL_TEXT";

  const hasSmsMarkers =
    /\b(acct|a\/c|upi ref|utr|rrn|debited|credited|avl bal|info:|txn)\b/i.test(text) &&
    text.trim().length <= 1000;
  if (hasSmsMarkers) return "SMS_TEXT";

  return fallbackKind;
}

function extractPlainAsciiFromPdfBytes(bytes: Uint8Array): string {
  const latin1 = new TextDecoder("latin1").decode(bytes);
  const chunks: string[] = [];

  // Pull text inside PDF literal strings "(...)"
  const parenRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(latin1)) !== null) {
    const cleaned = match[1]
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\")
      .replace(/[^\x20-\x7E\n]/g, " ")
      .trim();
    if (cleaned.length >= 2) {
      chunks.push(cleaned);
    }
  }

  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

export function parsePdfBytes(bytes: Uint8Array, kind: EvidenceKind = "PDF_RECEIPT"): ParsedContentResult {
  if (bytes.length < 8) {
    return {
      ingestStatus: "CORRUPTED",
      kind,
      extractedText: "",
      message: "PDF file is too small or truncated."
    };
  }

  const header = new TextDecoder("latin1").decode(bytes.subarray(0, 8));
  if (!header.startsWith("%PDF-")) {
    return {
      ingestStatus: "CORRUPTED",
      kind,
      extractedText: "",
      message: "File does not have a valid %PDF- header."
    };
  }

  const tail = new TextDecoder("latin1").decode(
    bytes.subarray(Math.max(0, bytes.length - 1024))
  );
  const fullSnippet = new TextDecoder("latin1").decode(
    bytes.subarray(0, Math.min(bytes.length, 65536))
  );

  // Encrypted / password-protected PDF markers
  if (/\/Encrypt\b/i.test(fullSnippet) || /\/Encrypt\b/i.test(tail)) {
    return {
      ingestStatus: "PASSWORD_PROTECTED",
      kind,
      extractedText: "",
      message: "PDF appears password-protected or encrypted. Unlock/export a readable copy or enter details manually."
    };
  }

  if (!/%%EOF/i.test(tail) && !/%%EOF/i.test(fullSnippet)) {
    return {
      ingestStatus: "CORRUPTED",
      kind,
      extractedText: "",
      message: "PDF appears incomplete or corrupted (missing EOF marker)."
    };
  }

  const extractedText = extractPlainAsciiFromPdfBytes(bytes);
  if (extractedText.length >= 12) {
    return {
      ingestStatus: "READY",
      kind,
      extractedText
    };
  }

  return {
    ingestStatus: "NEEDS_OCR",
    kind,
    extractedText: "",
    message: "No selectable text layer found in PDF (likely scanned/image or compressed stream); OCR/vision or manual entry recommended."
  };
}

export function parseTextEvidence(rawText: string, preferredKind?: EvidenceKind): ParsedContentResult {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const kind = classifyTextKind(normalized, preferredKind || "OTHER_DOC");
  return {
    ingestStatus: "READY",
    kind,
    extractedText: normalized
  };
}
