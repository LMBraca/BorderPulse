/** Fast-lane vs. regular-lane comparison (/crossings/{id}/lane-comparison); the mobile app has the same file (lib/shared/laneCompare.ts). */
import type { LaneWaitTime } from "./types";

export interface LaneComparison {
  fastLane: string;
  baseLane: string;
  samples: number;
  medianSavedMinutes: number;
  slowerShare: number; // 0-1
}

export interface LaneComparisonResponse {
  portId: number;
  days: number;
  pairs: LaneComparison[];
}

/** "12" for 0.123, "<1" for tiny non-zero shares. */
export function formatShare(share: number): string {
  const pct = Math.round(share * 100);
  return pct === 0 && share > 0 ? "<1" : String(pct);
}

/** Live difference (base − fast) in minutes, or null if either lane has no current wait. */
export function liveSaving(lanes: LaneWaitTime[], pair: LaneComparison): number | null {
  const fast = lanes.find((l) => l.laneType === pair.fastLane);
  const base = lanes.find((l) => l.laneType === pair.baseLane);
  if (!fast || !base || fast.isClosed || base.isClosed) return null;
  if (fast.waitMinutes === null || base.waitMinutes === null) return null;
  return base.waitMinutes - fast.waitMinutes;
}
