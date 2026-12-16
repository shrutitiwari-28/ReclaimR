import { buildSecurityHeaders, createRequestId } from "../src/platform/security.ts";
import { buildHealthStatus, recordTelemetry } from "../src/platform/observabilityAndSync.ts";

export const config = {
  runtime: "edge"
};

export default async function handler(req: Request): Promise<Response> {
  const requestId = req.headers.get("x-request-id")?.trim() || createRequestId();
  const startedAt = Date.now();
  const headers = buildSecurityHeaders(requestId);

  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method not allowed", requestId }), {
      status: 405,
      headers
    });
  }

  const health = buildHealthStatus({
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    storageAvailable: true
  });

  recordTelemetry({
    requestId,
    category: "REQUEST",
    level: "INFO",
    operation: "api.health",
    durationMs: Date.now() - startedAt,
    statusCode: 200,
    detail: `Health status ${health.status}`
  });

  return new Response(JSON.stringify({ ...health, requestId }), {
    status: health.status === "ok" ? 200 : 503,
    headers
  });
}
