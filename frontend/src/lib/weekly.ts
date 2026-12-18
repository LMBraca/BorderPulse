/**
 * Weekly pattern ("typical week") helpers; the mobile app has the same file (lib/shared/weekly.ts).
 * Input is the /crossings/{id}/history response: medians by local weekday (0 = Sunday) and hour.
 */

export interface HistoryPoint {
  hour: number;
  dayOfWeek: number;
  medianWait: number | null;
  p25Wait: number | null;
  p75Wait: number | null;
  sampleCount: number;
}

export interface HistoryResponse {
  portId: number;
  laneTypeId: number;
  data: HistoryPoint[];
  timezone?: string | null;
  days?: number | null;
}

/** Rows shown Monday → Sunday so the workweek and the weekend each read as a block. */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** A cell needs this many observations before we trust its median. */
export const MIN_SAMPLES = 3;

/** Bin edges in minutes and their colors: one blue hue, darkest = shortest (recedes on the dark card). */
export const WAIT_BIN_EDGES = [10, 20, 30, 45, 60] as const;
export const WAIT_BIN_COLORS = ["#0f4a96", "#1b64be", "#257de0", "#519ced", "#84b9f3", "#b6d5f8"] as const;
export const WAIT_BIN_LABELS = ["<10", "10–20", "20–30", "30–45", "45–60", "60+"] as const;

/** The "lightest hour" is picked from daytime hours only: 6 AM up to the 9 PM hour. */
export const DAYTIME_FROM = 6;
export const DAYTIME_TO = 22; // exclusive

export function binIndex(minutes: number): number {
  const i = WAIT_BIN_EDGES.findIndex((edge) => minutes < edge);
  return i === -1 ? WAIT_BIN_EDGES.length : i;
}

export interface Cell {
  dow: number;
  hour: number;
  median: number | null; // null = not enough data
  samples: number;
}

/** 7 rows (DAY_ORDER) × 24 hours. */
export function buildGrid(points: HistoryPoint[]): Cell[][] {
  const byKey = new Map(points.map((p) => [`${p.dayOfWeek}:${p.hour}`, p]));
  return DAY_ORDER.map((dow) =>
    Array.from({ length: 24 }, (_, hour) => {
      const p = byKey.get(`${dow}:${hour}`);
      const ok = p && p.medianWait !== null && p.sampleCount >= MIN_SAMPLES;
      return { dow, hour, median: ok ? Math.round(p!.medianWait!) : null, samples: p?.sampleCount ?? 0 };
    })
  );
}

/** Share of cells with enough data (0–1). */
export function coverage(grid: Cell[][]): number {
  const cells = grid.flat();
  return cells.filter((c) => c.median !== null).length / cells.length;
}

/** Per row, the daytime cell with the lowest median (ties: earliest hour). */
export function lightestHours(grid: Cell[][]): (Cell | null)[] {
  return grid.map((row) =>
    row
      .filter((c) => c.median !== null && c.hour >= DAYTIME_FROM && c.hour < DAYTIME_TO)
      .reduce<Cell | null>((best, c) => (best === null || c.median! < best.median! ? c : best), null)
  );
}

/** "7 AM" in English, "19:00" in Spanish. */
export function formatHourLabel(hour: number, locale: string): string {
  if (locale.startsWith("es")) return `${hour}:00`;
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? "AM" : "PM"}`;
}

/** Weekday (0 = Sunday) at the port right now. */
export function localDow(timezone: string | null | undefined, now = new Date()): number {
  try {
    const name = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: timezone ?? undefined }).format(now);
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
  } catch {
    return now.getDay();
  }
}
