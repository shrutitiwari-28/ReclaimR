export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp"
] as const;

// ~4 MB binary encoded as base64 (~5.6M chars) keeps edge/serverless payload safe
export const MAX_IMAGE_BASE64_CHARS = 5_600_000;
export const UPSTREAM_EXTRACT_TIMEOUT_MS = 12_000;

export interface SessionPrincipal {
  userId: string;
  authMode: "LOCAL_DEVICE_ONLY" | "SERVER_SESSION";
  issuedAt: string;
  serverAuthConfigured: boolean;
}

export function createLocalSessionPrincipal(userId = "local-device-user"): SessionPrincipal {
  const cleanId = (userId || "local-device-user").trim().slice(0, 64) || "local-device-user";
  return {
    userId: cleanId,
    authMode: "LOCAL_DEVICE_ONLY",
    issuedAt: new Date().toISOString(),
    serverAuthConfigured: false
  };
}

export function assertRecordOwner(
  ownerId: string | null | undefined,
  principal: SessionPrincipal
): { ok: boolean; reason?: string } {
  if (!ownerId || !ownerId.trim()) {
    return { ok: false, reason: "Missing record owner identifier" };
  }
  if (ownerId.trim() !== principal.userId) {
    return { ok: false, reason: "Record owner does not match active session" };
  }
  return { ok: true };
}

export function maskSensitiveText(input: string): string {
  if (!input) return "";
  return input
    // Mask long numeric/alphanumeric UTR/RRN/reference tokens (8+ digits)
    .replace(/\b\d{8,22}\b/g, (m) => `${"*".repeat(Math.max(4, m.length - 4))}${m.slice(-4)}`)
    // Mask Indian 10-digit mobile numbers
    .replace(/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, "******XXXX")
    // Mask account numbers after keywords
    .replace(/\b(a\/c|acct|account|card)\s*(?:no\.?|number|#|:)?\s*[A-Za-z0-9X*-]{4,}/gi, "$1 ****");
}

export function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function buildSecurityHeaders(requestId: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Request-Id": requestId
  };
}

export interface ExtractValidationResult {
  valid: boolean;
  statusCode: number;
  errorCode?: string;
  message?: string;
  mimeType: string;
  imageBase64: string;
}

export function validateExtractPayload(rawBody: unknown): ExtractValidationResult {
  if (!rawBody || typeof rawBody !== "object") {
    return {
      valid: false,
      statusCode: 400,
      errorCode: "INVALID_JSON_BODY",
      message: "Request body must be a JSON object.",
      mimeType: "image/png",
      imageBase64: ""
    };
  }

  const record = rawBody as Record<string, unknown>;
  const imageBase64 = typeof record.imageBase64 === "string" ? record.imageBase64.trim() : "";
  const rawMime = typeof record.mimeType === "string" ? record.mimeType.trim().toLowerCase() : "image/png";
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;

  if (!imageBase64) {
    return {
      valid: false,
      statusCode: 400,
      errorCode: "MISSING_IMAGE",
      message: "imageBase64 is required for screenshot extraction.",
      mimeType,
      imageBase64: ""
    };
  }

  if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
    return {
      valid: false,
      statusCode: 413,
      errorCode: "PAYLOAD_TOO_LARGE",
      message: "Encoded image exceeds maximum allowed size.",
      mimeType,
      imageBase64: ""
    };
  }

  if (!/^[A-Za-z0-9+/=_-]+$/.test(imageBase64)) {
    return {
      valid: false,
      statusCode: 400,
      errorCode: "INVALID_BASE64",
      message: "imageBase64 contains invalid characters.",
      mimeType,
      imageBase64: ""
    };
  }

  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return {
      valid: false,
      statusCode: 415,
      errorCode: "UNSUPPORTED_MEDIA_TYPE",
      message: "Only PNG, JPEG, and WEBP images are supported.",
      mimeType,
      imageBase64: ""
    };
  }

  return {
    valid: true,
    statusCode: 200,
    mimeType,
    imageBase64
  };
}
