import { get, set } from "idb-keyval";

const DRAFTS_KEY = "reclaimr_drafts_v1";
const QUEUE_KEY = "reclaimr_sync_queue_v1";
const CASES_KEY = "reclaimr_cases_v1";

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

function readLocalFallback<T>(key: string): Record<string, T> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeLocalFallback<T>(key: string, value: Record<string, T>): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export async function saveDisputeCase<T>(caseId: string, record: T): Promise<void> {
  try {
    const cases = (await get<Record<string, T>>(CASES_KEY)) ?? {};
    cases[caseId] = record;
    await set(CASES_KEY, cases);
    writeLocalFallback(CASES_KEY, cases);
  } catch {
    const cases = readLocalFallback<T>(CASES_KEY);
    cases[caseId] = record;
    writeLocalFallback(CASES_KEY, cases);
  }
}

export async function listDisputeCases<T>(): Promise<Record<string, T>> {
  try {
    const cases = await get<Record<string, T>>(CASES_KEY);
    if (cases && Object.keys(cases).length > 0) {
      return cases;
    }
    return readLocalFallback<T>(CASES_KEY);
  } catch {
    return readLocalFallback<T>(CASES_KEY);
  }
}

export async function deleteDisputeCase<T>(caseId: string): Promise<void> {
  try {
    const cases = (await get<Record<string, T>>(CASES_KEY)) ?? {};
    delete cases[caseId];
    await set(CASES_KEY, cases);
    writeLocalFallback(CASES_KEY, cases);
  } catch {
    const cases = readLocalFallback<T>(CASES_KEY);
    delete cases[caseId];
    writeLocalFallback(CASES_KEY, cases);
  }
}
