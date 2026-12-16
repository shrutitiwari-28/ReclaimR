import { del, get, set } from "idb-keyval";

const DRAFTS_KEY = "reclaimr_drafts_v1";
const LEGACY_QUEUE_KEY = "reclaimr_sync_queue_v1";

export interface QueuedExtractionJob {
  id: string;
  imageBase64: string;
  mimeType: string;
  createdAt: string;
}

// Strictly in-memory queue: uploaded screenshot base64/blobs are NEVER persisted to IndexedDB or localStorage.
let inMemoryExtractionQueue: QueuedExtractionJob[] = [];

function stripSensitiveMediaFields<T>(draft: T): T {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) return draft;
  const sanitized = { ...(draft as Record<string, unknown>) };
  delete sanitized.imageBase64;
  delete sanitized.previewUrl;
  delete sanitized.rawOcr;
  delete sanitized.rawExtraction;
  return sanitized as T;
}

export async function purgeLegacyDiskQueue(): Promise<void> {
  try {
    await del(LEGACY_QUEUE_KEY);
  } catch {
    // Ignore when IndexedDB is unavailable (e.g., private browsing or Node test runtime)
  }
}

export async function saveDraftClaim<T>(id: string, draft: T): Promise<void> {
  try {
    const drafts = (await get<Record<string, T>>(DRAFTS_KEY)) ?? {};
    drafts[id] = stripSensitiveMediaFields(draft);
    await set(DRAFTS_KEY, drafts);
  } catch (err) {
    const isQuota =
      err instanceof Error &&
      (err.name === "QuotaExceededError" || /quota/i.test(err.message));
    throw new Error(
      isQuota
        ? "Browser storage quota exceeded — draft could not be saved locally."
        : "Local browser storage unavailable — draft could not be saved."
    );
  }
}

export async function listDraftClaims<T>(): Promise<Record<string, T>> {
  try {
    return (await get<Record<string, T>>(DRAFTS_KEY)) ?? {};
  } catch {
    return {};
  }
}

export async function enqueueExtractionJob(job: QueuedExtractionJob): Promise<void> {
  inMemoryExtractionQueue = [...inMemoryExtractionQueue, job];
}

export async function getQueuedExtractionJobs(): Promise<QueuedExtractionJob[]> {
  return [...inMemoryExtractionQueue];
}

export async function clearQueuedExtractionJobs(): Promise<void> {
  inMemoryExtractionQueue = [];
  await purgeLegacyDiskQueue();
}

export async function drainQueuedExtractionJobs(
  processor: (job: QueuedExtractionJob) => Promise<{ ok: boolean; retryable: boolean }>
): Promise<{ processed: number; failed: number; remaining: number }> {
  const snapshot = [...inMemoryExtractionQueue];
  if (snapshot.length === 0) {
    return { processed: 0, failed: 0, remaining: 0 };
  }

  const stillPending: QueuedExtractionJob[] = [];
  let processed = 0;
  let failed = 0;

  for (const job of snapshot) {
    const result = await processor(job);
    if (result.ok) {
      processed += 1;
    } else if (result.retryable) {
      failed += 1;
      stillPending.push(job);
    } else {
      failed += 1;
    }
  }

  inMemoryExtractionQueue = stillPending;
  return {
    processed,
    failed,
    remaining: stillPending.length
  };
}
