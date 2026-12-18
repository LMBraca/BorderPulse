import type { CrossingDetail, CrossingSummary } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
const REVALIDATE_SECONDS = 60; // live waits: the browser refreshes on its own after the first paint

/** Server-side fetch for first paint and metadata. Returns null when the API is unreachable. */
async function get<T>(path: string, revalidate = REVALIDATE_SECONDS): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { next: { revalidate } });
    return { status: res.status, data: res.ok ? ((await res.json()) as T) : null };
  } catch {
    return { status: 0, data: null };
  }
}

export async function fetchCrossings(revalidate?: number): Promise<CrossingSummary[] | null> {
  return (await get<CrossingSummary[]>("/crossings", revalidate)).data;
}

/** "missing" only when the API says the crossing doesn't exist (so the page can 404); null when the API is down. */
export async function fetchCrossing(id: number): Promise<CrossingDetail | "missing" | null> {
  if (!Number.isInteger(id) || id <= 0) return "missing";
  const { status, data } = await get<CrossingDetail>(`/crossings/${id}`);
  if (status === 404) return "missing";
  return data;
}
