import { del, get, set } from "idb-keyval";
import { maskSensitiveText } from "./security.ts";

export type TelemetryCategory =
  | "REQUEST"
  | "UPLOAD"
  | "EXTRACTION"
  | "SYNC"
  | "EXTERNAL_API";

export type TelemetryLevel = "INFO" | "WARN" | "ERROR";

export interface TelemetryEvent {
  id: string;
  requestId: string;
  timestamp: string;
  category: TelemetryCategory;
  level: TelemetryLevel;
  operation: string;
  durationMs?: number;
  statusCode?: number;
  detailSummary: string;
}

export interface SyncJobRecord {
  id: string;
  kind: "EXTRACTION_JOB" | "CLAIM_SNAPSHOT";
  createdAt: string;
  attempts: number;
  maxAttempts: number;
  status: "PENDING" | "RETRYING" | "FAILED" | "SYNCED";
  lastErrorSummary?: string;
  payload: Record<string, unknown>;
}

const SYNC_RECORDS_KEY = "reclaimr_sync_records_v1";
const MAX_TELEMETRY_EVENTS = 200;
const telemetryBuffer: TelemetryEvent[] = [];

export function recordTelemetry(params: {
  requestId: string;
  category: TelemetryCategory;
  level?: TelemetryLevel;
  operation: string;
  durationMs?: number;
  statusCode?: number;
  detail: string;
}): TelemetryEvent {
  const event: TelemetryEvent = {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    requestId: params.requestId,
    timestamp: new Date().toISOString(),
    category: params.category,
    level: params.level ?? "INFO",
    operation: params.operation,
    durationMs: params.durationMs,
    statusCode: params.statusCode,
    detailSummary: maskSensitiveText(params.detail).slice(0, 240)
  };
  telemetryBuffer.push(event);
  if (telemetryBuffer.length > MAX_TELEMETRY_EVENTS) {
    telemetryBuffer.splice(0, telemetryBuffer.length - MAX_TELEMETRY_EVENTS);
  }
  return event;
}

export function getRecentTelemetry(limit = 50): TelemetryEvent[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_TELEMETRY_EVENTS));
  return telemetryBuffer.slice(-safeLimit);
}

export function getTelemetrySummary() {
  const errors = telemetryBuffer.filter((e) => e.level === "ERROR");
  const latencies = telemetryBuffer
    .map((e) => e.durationMs)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  const avgDurationMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((acc, v) => acc + v, 0) / latencies.length)
      : 0;

  return {
    totalEvents: telemetryBuffer.length,
    errorCount: errors.length,
    uploadErrors: errors.filter((e) => e.category === "UPLOAD").length,
    extractionErrors: errors.filter((e) => e.category === "EXTRACTION").length,
    syncErrors: errors.filter((e) => e.category === "SYNC").length,
    externalApiErrors: errors.filter((e) => e.category === "EXTERNAL_API").length,
    avgDurationMs
  };
}

export function buildHealthStatus(options?: {
  geminiKeyConfigured?: boolean;
  storageAvailable?: boolean;
}) {
  const telemetry = getTelemetrySummary();
  const storageAvailable = options?.storageAvailable ?? true;
  const geminiKeyConfigured = options?.geminiKeyConfigured ?? false;

  return {
    status: storageAvailable ? "ok" : "degraded",
    service: "reclaimr",
    timestamp: new Date().toISOString(),
    checks: {
      ruleEngine: "ok",
      evidenceEngine: "ok",
      localStorage: storageAvailable ? "ok" : "unavailable",
      aiExtractionProvider: geminiKeyConfigured ? "configured" : "fallback_manual"
    },
    metrics: {
      recentEvents: telemetry.totalEvents,
      recentErrors: telemetry.errorCount,
      avgDurationMs: telemetry.avgDurationMs
    }
  };
}

export async function listSyncRecords(): Promise<SyncJobRecord[]> {
  return (await get<SyncJobRecord[]>(SYNC_RECORDS_KEY)) ?? [];
}

export async function enqueueSyncRecord(
  kind: SyncJobRecord["kind"],
  payload: Record<string, unknown>,
  maxAttempts = 3
): Promise<SyncJobRecord> {
  const existing = await listSyncRecords();
  const record: SyncJobRecord = {
    id: `sync_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    createdAt: new Date().toISOString(),
    attempts: 0,
    maxAttempts: Math.max(1, maxAttempts),
    status: "PENDING",
    payload
  };
  existing.push(record);
  await set(SYNC_RECORDS_KEY, existing);
  return record;
}

export async function markSyncAttemptResult(
  id: string,
  succeeded: boolean,
  errorDetail?: string
): Promise<SyncJobRecord | null> {
  const records = await listSyncRecords();
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) return null;

  const current = records[idx];
  const nextAttempts = current.attempts + 1;
  const updated: SyncJobRecord = succeeded
    ? {
        ...current,
        attempts: nextAttempts,
        status: "SYNCED",
        lastErrorSummary: undefined
      }
    : {
        ...current,
        attempts: nextAttempts,
        status: nextAttempts >= current.maxAttempts ? "FAILED" : "RETRYING",
        lastErrorSummary: errorDetail ? maskSensitiveText(errorDetail).slice(0, 160) : "Sync error"
      };

  records[idx] = updated;
  await set(SYNC_RECORDS_KEY, records);
  return updated;
}

export function resolveSyncConflict<T extends { updatedAt?: string; isUserConfirmed?: boolean }>(
  localItem: T,
  remoteItem: T,
  strategy: "PRESERVE_USER_CONFIRMED" | "LATEST_TIMESTAMP" = "PRESERVE_USER_CONFIRMED"
): { winner: T; hadConflict: boolean; resolutionReason: string } {
  const sameRef = JSON.stringify(localItem) === JSON.stringify(remoteItem);
  if (sameRef) {
    return {
      winner: localItem,
      hadConflict: false,
      resolutionReason: "Identical local and remote state"
    };
  }

  if (strategy === "PRESERVE_USER_CONFIRMED") {
    if (localItem.isUserConfirmed && !remoteItem.isUserConfirmed) {
      return {
        winner: localItem,
        hadConflict: true,
        resolutionReason: "Preserved user-confirmed local value over unconfirmed remote state"
      };
    }
    if (remoteItem.isUserConfirmed && !localItem.isUserConfirmed) {
      return {
        winner: remoteItem,
        hadConflict: true,
        resolutionReason: "Adopted user-confirmed remote value"
      };
    }
  }

  const localTs = Date.parse(localItem.updatedAt ?? "") || 0;
  const remoteTs = Date.parse(remoteItem.updatedAt ?? "") || 0;
  if (localTs >= remoteTs) {
    return {
      winner: localItem,
      hadConflict: true,
      resolutionReason: "Preserved newer or equal local timestamp without silent loss"
    };
  }
  return {
    winner: remoteItem,
    hadConflict: true,
    resolutionReason: "Adopted newer remote timestamp"
  };
}

export async function exportLocalReclaimrData(): Promise<Record<string, unknown>> {
  const keys = [
    "reclaimr_drafts_v1",
    "reclaimr_sync_queue_v1",
    "reclaimr_evidence_session_v1",
    SYNC_RECORDS_KEY
  ];
  const snapshot: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    storageScope: "browser_local_indexeddb"
  };
  for (const key of keys) {
    snapshot[key] = (await get(key)) ?? null;
  }
  return snapshot;
}

export async function clearLocalReclaimrData(): Promise<void> {
  const keys = [
    "reclaimr_drafts_v1",
    "reclaimr_sync_queue_v1",
    "reclaimr_evidence_session_v1",
    SYNC_RECORDS_KEY
  ];
  for (const key of keys) {
    await del(key);
  }
}
