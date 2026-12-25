import { cache } from "react";
import type { CrossingDetail, CrossingSummary, SavedCopy } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
const FRESH_MS = 60_000; // reuse a live answer for this long; the browser refreshes on its own after the first paint
const SAVED_MAX_MS = 30 * 60_000; // an older copy is never shown: the page loads empty and the browser fetches
const TIMEOUT_MS = 1_500; // per try; a healthy answer takes about 0.3 s
const TRIES = 2;

/** saved is set when the API didn't answer and data is the last good copy, so the page can say how old it is. */
interface Loaded<T> {
  data: T | null;
  saved: SavedCopy | null;
}

/** Last good answer per path, in this server instance's memory. Only real crossings get in, so it stays small. */
const lastGood = new Map<string, { at: number; data: unknown }>();

/** A live answer, or null when the API is unreachable, too slow or failing. */
async function getLive(path: string): Promise<{ status: number; data: unknown } | null> {
  let problem = "";
  for (let i = 0; i < TRIES; i++) {
    try {
      // Not Next's `revalidate` cache: it hands out old answers of any age, then refreshes them in the background with
      // no time limit. Vercel can pause the server mid-refresh, which fits the "fetch failed" errors of Dec 2026.
      const res = await fetch(`${API_BASE}${path}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) return { status: res.status, data: await res.json() };
      if (res.status === 404) return { status: 404, data: null };
      problem = `HTTP ${res.status}`;
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      problem = e.cause?.code ?? e.name;
    }
  }
  console.error(`[api] ${path} failed ${TRIES} times, last: ${problem}`);
  return null;
}

/** Server-side fetch for first paint and metadata, shared by both within one request. */
const get = cache(async (path: string): Promise<Loaded<unknown> & { status: number }> => {
  const kept = lastGood.get(path);
  if (kept && Date.now() - kept.at < FRESH_MS) return { status: 200, data: kept.data, saved: null };

  const live = await getLive(path);
  if (live) {
    if (live.status === 200) lastGood.set(path, { at: Date.now(), data: live.data });
    return { ...live, saved: null };
  }

  const age = kept ? Date.now() - kept.at : Infinity;
  if (kept && age < SAVED_MAX_MS) {
    return { status: 200, data: kept.data, saved: { at: kept.at, mins: Math.floor(age / 60_000) } };
  }
  return { status: 0, data: null, saved: null };
});

/** data is null when the API is down and there is no recent copy. */
export async function fetchCrossings(): Promise<Loaded<CrossingSummary[]>> {
  const { data, saved } = await get("/crossings");
  return { data: data as CrossingSummary[] | null, saved };
}

/** "missing" only when the API says the crossing doesn't exist (so the page can 404); null as in fetchCrossings. */
export async function fetchCrossing(id: number): Promise<Loaded<CrossingDetail | "missing">> {
  if (!Number.isInteger(id) || id <= 0) return { data: "missing", saved: null };
  const { status, data, saved } = await get(`/crossings/${id}`);
  return { data: status === 404 ? "missing" : (data as CrossingDetail | null), saved };
}

/** For the sitemap, which needs only ids and areas and is itself rebuilt hourly. Never use it to show waits. */
export async function fetchCrossingsHourly(): Promise<CrossingSummary[] | null> {
  try {
    const res = await fetch(`${API_BASE}/crossings`, { next: { revalidate: 3600 } });
    return res.ok ? ((await res.json()) as CrossingSummary[]) : null;
  } catch {
    return null;
  }
}
