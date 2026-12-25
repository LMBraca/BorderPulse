export interface LaneWaitTime {
  laneType: string;
  laneTypeId: number;
  laneTypeLabel: string;
  waitMinutes: number | null;
  lanesOpen: number | null;
  maxLanes: number | null;
  isClosed: boolean;
  updatedAt: string | null;
  updateTime: string | null;
}

export interface CrossingSummary {
  id: number;
  name: string;
  cityUs: string;
  cityMx: string;
  stateUs: string;
  stateMx: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  lanes: LaneWaitTime[];
  trend: "rising" | "falling" | "stable" | null;
  lastUpdated: string | null;
  area: string | null; // metro-area slug, e.g. "el-paso-juarez"
  hours: string | null; // CBP's posted hours, e.g. "6 am-10 pm"
  portStatus: string | null;
  openNow: boolean | null; // null when the hours can't be interpreted
  notice: string | null; // CBP construction notice
}

export interface CrossingDetail extends CrossingSummary {
  nameEs: string;
  stateMx: string;
  timezone: string;
  recentHistory: {
    observedAt: string;
    laneTypeId: number;
    waitMinutes: number | null;
  }[];
  cameras?: CameraLink[]; // official live-camera pages (absent from older API versions)
}

export interface CameraLink {
  url: string;
  nameEn: string;
  nameEs: string;
}

export interface CrossingMapMarker {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  worstWait: number | null;
  status: "green" | "yellow" | "red" | "unknown";
}

export interface HourlyPrediction {
  hour: number;
  predictedWait: number;
  p25Wait: number | null;
  p75Wait: number | null;
  confidence: "low" | "medium" | "high";
  sampleCount: number;
  nEff?: number | null;
  nowcasted?: boolean | null;
}

export interface BestTimeSuggestion {
  bestHour: number | null;
  bestWait: number | null;
  currentWait: number | null;
  message: string;
  confidence: string;
}

export interface PredictionResponse {
  portId: number;
  laneTypeId: number;
  date: string;
  hourly: HourlyPrediction[];
  bestTime: BestTimeSuggestion | null;
  isHoliday?: boolean | null;
}

/** Set when the API didn't answer and the page shows its last good copy: when that was live, and its age at render time. */
export interface SavedCopy {
  at: number; // ms epoch
  mins: number;
}

/** Age of a saved copy in minutes. now is null while the page hydrates (see useNow). */
export function savedMinutes(saved: SavedCopy, now: number | null): number {
  return now === null ? saved.mins : Math.max(saved.mins, Math.floor((now - saved.at) / 60000));
}

export type WaitStatus = "green" | "yellow" | "red" | "unknown" | "closed";

export function getWaitStatus(
  minutes: number | null,
  isClosed?: boolean
): WaitStatus {
  if (isClosed) return "closed";
  if (minutes === null) return "unknown";
  if (minutes <= 20) return "green";
  if (minutes <= 45) return "yellow";
  return "red";
}

export interface TranslatableString {
  key: string;
  values?: Record<string, string | number>;
}

export function formatWaitI18n(
  minutes: number | null,
  isClosed?: boolean
): TranslatableString {
  if (isClosed) return { key: "closed" };
  if (minutes === null) return { key: "na" };
  if (minutes === 0) return { key: "noWait" };
  return { key: "minValue", values: { mins: minutes } };
}

export function formatTimeAgoI18n(
  dateStr: string | null
): TranslatableString {
  if (!dateStr) return { key: "noData" };
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return { key: "justNow" };
  if (mins < 60) return { key: "minsAgo", values: { mins } };
  const hrs = Math.floor(mins / 60);
  return { key: "hoursAgo", values: { hrs } };
}

export function formatWait(
  minutes: number | null,
  isClosed?: boolean
): string {
  if (isClosed) return "Closed";
  if (minutes === null) return "N/A";
  if (minutes === 0) return "No wait";
  return `${minutes} min`;
}

export function formatTimeAgo(dateStr: string | null): string {
  if (!dateStr) return "No data";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export const LANE_LABELS: Record<string, string> = {
  standard_vehicle: "Standard",
  sentri: "SENTRI",
  ready_lane: "Ready Lane",
  pedestrian: "Pedestrian",
  pedestrian_ready: "Ped. Ready Lane",
  commercial: "Commercial",
};

export const STATUS_COLORS: Record<WaitStatus, string> = {
  green: "oklch(72% 0.14 148)",
  yellow: "oklch(78% 0.14 68)",
  red: "oklch(65% 0.17 25)",
  unknown: "#7B8BA3",
  closed: "#4B5563",
};

export const MX_STATE_ABBR: Record<string, string> = {
  "Baja California": "BC",
  "Baja California Sur": "BCS",
  Sonora: "Son.",
  Chihuahua: "Chih.",
  Coahuila: "Coah.",
  "Nuevo Leon": "NL",
  "Nuevo León": "NL",
  Tamaulipas: "Tamps.",
};
