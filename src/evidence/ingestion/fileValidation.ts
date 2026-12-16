import type { EvidenceKind } from "../schemas/evidenceTypes.ts";

export const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface FileValidationResult {
  valid: boolean;
  kind: EvidenceKind | null;
  reason?: string;
}

const MIME_TO_KIND: Record<string, EvidenceKind> = {
  "image/png": "SCREENSHOT",
  "image/jpeg": "SCREENSHOT",
  "image/jpg": "SCREENSHOT",
  "image/webp": "SCREENSHOT",
  "application/pdf": "PDF_RECEIPT",
  "text/plain": "OTHER_DOC"
};

const EXT_TO_KIND: Record<string, EvidenceKind> = {
  ".png": "SCREENSHOT",
  ".jpg": "SCREENSHOT",
  ".jpeg": "SCREENSHOT",
  ".webp": "SCREENSHOT",
  ".pdf": "PDF_RECEIPT",
  ".txt": "OTHER_DOC"
};

function getLowerExtension(fileName?: string): string {
  if (!fileName) return "";
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : "";
}

export function validateEvidenceFile(params: {
  fileName?: string;
  mimeType?: string;
  sizeBytes: number;
  preferredKind?: EvidenceKind;
}): FileValidationResult {
  const { fileName, mimeType, sizeBytes, preferredKind } = params;

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      kind: null,
      reason: "File is empty or has an invalid size."
    };
  }

  if (sizeBytes > MAX_EVIDENCE_FILE_BYTES) {
    return {
      valid: false,
      kind: null,
      reason: `File exceeds the 10 MB limit (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB).`
    };
  }

  const normalizedMime = (mimeType || "").toLowerCase().trim();
  const ext = getLowerExtension(fileName);

  const inferredKind =
    (normalizedMime && MIME_TO_KIND[normalizedMime]) ||
    (ext && EXT_TO_KIND[ext]) ||
    null;

  if (!inferredKind) {
    return {
      valid: false,
      kind: null,
      reason: `Unsupported file type (${normalizedMime || ext || "unknown"}). Supported: PNG, JPG, WEBP, PDF, TXT.`
    };
  }

  if (
    preferredKind &&
    (preferredKind === "PDF_STATEMENT" || preferredKind === "PDF_RECEIPT") &&
    inferredKind === "PDF_RECEIPT"
  ) {
    return { valid: true, kind: preferredKind };
  }

  return { valid: true, kind: inferredKind };
}

export function validatePastedText(text: string, maxChars = 25000): {
  valid: boolean;
  reason?: string;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, reason: "Pasted text is empty." };
  }
  if (trimmed.length > maxChars) {
    return {
      valid: false,
      reason: `Text exceeds maximum length of ${maxChars} characters.`
    };
  }
  return { valid: true };
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic 64-char hex digest if WebCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < copy.length; i++) {
    h1 ^= copy[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= copy[copy.length - 1 - i];
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const part = (n: number) => n.toString(16).padStart(8, "0");
  return `${part(h1)}${part(h2)}${part(h1 ^ h2)}${part((h1 + h2) >>> 0)}${part(h2)}${part(h1)}${part((h1 * 31) >>> 0)}${part((h2 * 17) >>> 0)}`;
}
