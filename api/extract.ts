import {
  buildSecurityHeaders,
  createRequestId,
  UPSTREAM_EXTRACT_TIMEOUT_MS,
  validateExtractPayload
} from "../src/platform/security.ts";
import { recordTelemetry } from "../src/platform/observabilityAndSync.ts";

export const config = {
  runtime: "edge"
};

export interface ExtractionResponse {
  type: "UPI_P2P" | "UPI_MERCHANT" | "IMPS" | "ATM" | "CARD" | null;
  status: "failed" | "pending" | null;
  date: string | null;
  amount: number | null;
  bank: string | null;
  txn_id: string | null;
  confidence: Record<string, number>;
  fallbackToManual: boolean;
  requestId?: string;
}

const SYSTEM_PROMPT = `Extract payment failure details from this Indian bank/UPI screenshot.
Return ONLY valid JSON matching:
{"type":"UPI_P2P|UPI_MERCHANT|IMPS|ATM|CARD|null","status":"failed|pending|null","date":"YYYY-MM-DD|null","amount":number|null,"bank":"string|null","txn_id":"string|null","confidence":{"type":0-1,"date":0-1,"amount":0-1,"txn_id":0-1}}
Do not guess missing fields; set uncertain fields to null with confidence < 0.6.`;

function fallbackPayload(requestId: string): ExtractionResponse {
  return {
    type: null,
    status: null,
    date: null,
    amount: null,
    bank: null,
    txn_id: null,
    confidence: {},
    fallbackToManual: true,
    requestId
  };
}

export default async function handler(req: Request): Promise<Response> {
  const requestId = req.headers.get("x-request-id")?.trim() || createRequestId();
  const startedAt = Date.now();
  const headers = buildSecurityHeaders(requestId);

  if (req.method !== "POST") {
    recordTelemetry({
      requestId,
      category: "REQUEST",
      level: "WARN",
      operation: "api.extract.method",
      durationMs: Date.now() - startedAt,
      statusCode: 405,
      detail: `Rejected method ${req.method}`
    });
    return new Response(JSON.stringify({ error: "Method not allowed", requestId }), {
      status: 405,
      headers
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    recordTelemetry({
      requestId,
      category: "EXTRACTION",
      level: "WARN",
      operation: "api.extract.parse",
      durationMs: Date.now() - startedAt,
      statusCode: 400,
      detail: "Invalid JSON request payload"
    });
    return new Response(
      JSON.stringify({ error: "Invalid JSON payload", fallbackToManual: true, requestId }),
      { status: 400, headers }
    );
  }

  const check = validateExtractPayload(body);
  if (!check.valid) {
    recordTelemetry({
      requestId,
      category: check.statusCode === 413 || check.statusCode === 415 ? "UPLOAD" : "EXTRACTION",
      level: "WARN",
      operation: "api.extract.validate",
      durationMs: Date.now() - startedAt,
      statusCode: check.statusCode,
      detail: check.errorCode || "Validation failed"
    });
    return new Response(
      JSON.stringify({
        ...fallbackPayload(requestId),
        error: check.message,
        code: check.errorCode
      }),
      { status: check.statusCode, headers }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    recordTelemetry({
      requestId,
      category: "EXTRACTION",
      level: "INFO",
      operation: "api.extract.fallback_no_key",
      durationMs: Date.now() - startedAt,
      statusCode: 200,
      detail: "GEMINI_API_KEY not set; returning manual fallback"
    });
    return new Response(JSON.stringify(fallbackPayload(requestId)), {
      status: 200,
      headers
    });
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), UPSTREAM_EXTRACT_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: SYSTEM_PROMPT },
                { inline_data: { mime_type: check.mimeType, data: check.imageBase64 } }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0
          }
        })
      }
    );

    if (!res.ok) {
      recordTelemetry({
        requestId,
        category: "EXTERNAL_API",
        level: "ERROR",
        operation: "api.extract.gemini_status",
        durationMs: Date.now() - startedAt,
        statusCode: 200,
        detail: `Upstream Gemini HTTP ${res.status}; falling back to manual entry`
      });
      return new Response(JSON.stringify(fallbackPayload(requestId)), {
        status: 200,
        headers
      });
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(rawText);

    const payload: ExtractionResponse = {
      type: parsed.type ?? null,
      status: parsed.status ?? null,
      date: typeof parsed.date === "string" ? parsed.date : null,
      amount: typeof parsed.amount === "number" && Number.isFinite(parsed.amount) ? parsed.amount : null,
      bank: typeof parsed.bank === "string" ? parsed.bank : null,
      txn_id: typeof parsed.txn_id === "string" ? parsed.txn_id : null,
      confidence:
        parsed.confidence && typeof parsed.confidence === "object"
          ? (parsed.confidence as Record<string, number>)
          : {},
      fallbackToManual: false,
      requestId
    };

    recordTelemetry({
      requestId,
      category: "EXTRACTION",
      level: "INFO",
      operation: "api.extract.success",
      durationMs: Date.now() - startedAt,
      statusCode: 200,
      detail: `Extracted structured hints with fallbackToManual=${payload.fallbackToManual}`
    });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    recordTelemetry({
      requestId,
      category: "EXTERNAL_API",
      level: "ERROR",
      operation: isAbort ? "api.extract.timeout" : "api.extract.exception",
      durationMs: Date.now() - startedAt,
      statusCode: 200,
      detail: isAbort ? "Upstream extraction timed out; manual fallback" : "Upstream extraction failed; manual fallback"
    });
    return new Response(JSON.stringify(fallbackPayload(requestId)), {
      status: 200,
      headers
    });
  } finally {
    clearTimeout(timeoutHandle);
  }
}
