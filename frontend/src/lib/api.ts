import type {
  CrossingSummary,
  CrossingDetail,
  CrossingMapMarker,
  PredictionResponse,
} from "./types";
import type { HistoryResponse } from "./weekly";
import type { LaneComparisonResponse } from "./laneCompare";
import { ApiError, type AlertConfig, type AlertCreate, type WaitAlert } from "./alerts";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

async function fetchApi<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    next: { revalidate: 0 },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiError(res.status, `API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function postApi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiError(res.status, `API error: ${res.status} ${res.statusText}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function getCrossings(): Promise<CrossingSummary[]> {
  return fetchApi<CrossingSummary[]>("/crossings");
}

export async function getCrossing(id: number): Promise<CrossingDetail> {
  return fetchApi<CrossingDetail>(`/crossings/${id}`);
}

export async function getMapMarkers(): Promise<CrossingMapMarker[]> {
  return fetchApi<CrossingMapMarker[]>("/crossings/map");
}

export async function getHistory(
  crossingId: number,
  laneType: string = "standard_vehicle"
): Promise<HistoryResponse> {
  const params = new URLSearchParams({ lane_type: laneType });
  return fetchApi<HistoryResponse>(`/crossings/${crossingId}/history?${params.toString()}`);
}

export async function getLaneComparison(crossingId: number): Promise<LaneComparisonResponse> {
  return fetchApi<LaneComparisonResponse>(`/crossings/${crossingId}/lane-comparison`);
}

export async function getPredictions(
  crossingId: number,
  laneType: string = "standard_vehicle",
  tz?: string
): Promise<PredictionResponse> {
  const params = new URLSearchParams({ lane_type: laneType });
  if (tz) params.set("tz", tz);
  return fetchApi<PredictionResponse>(
    `/predictions/${crossingId}?${params.toString()}`
  );
}


export async function getAlertConfig(): Promise<AlertConfig> {
  return fetchApi<AlertConfig>("/alerts/config");
}

export async function createAlert(body: AlertCreate): Promise<WaitAlert> {
  return postApi<WaitAlert>("/alerts", body);
}

/** owner = this browser's Web Push endpoint */
export async function getMyAlerts(owner: string): Promise<WaitAlert[]> {
  return postApi<WaitAlert[]>("/alerts/mine", { owner });
}

export async function deleteAlert(id: number, owner: string): Promise<void> {
  await postApi<void>(`/alerts/${id}/delete`, { owner });
}
