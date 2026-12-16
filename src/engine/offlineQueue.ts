import { get, set } from "idb-keyval";

const DRAFTS_KEY = "reclaimr_drafts_v1";
const QUEUE_KEY = "reclaimr_sync_queue_v1";

export interface QueuedExtractionJob {
  id: string;
  imageBase64: string;
  mimeType: string;
  createdAt: string;
}

export async function saveDraftClaim<T>(id: string, draft: T): Promise<void> {
  const drafts = (await get<Record<string, T>>(DRAFTS_KEY)) ?? {};
  drafts[id] = draft;
  await set(DRAFTS_KEY, drafts);
}

export async function listDraftClaims<T>(): Promise<Record<string, T>> {
  return (await get<Record<string, T>>(DRAFTS_KEY)) ?? {};
}

export async function enqueueExtractionJob(job: QueuedExtractionJob): Promise<void> {
  const queue = (await get<QueuedExtractionJob[]>(QUEUE_KEY)) ?? [];
  queue.push(job);
  await set(QUEUE_KEY, queue);
}

export async function getQueuedExtractionJobs(): Promise<QueuedExtractionJob[]> {
  return (await get<QueuedExtractionJob[]>(QUEUE_KEY)) ?? [];
}

export async function clearQueuedExtractionJobs(): Promise<void> {
  await set(QUEUE_KEY, []);
}
