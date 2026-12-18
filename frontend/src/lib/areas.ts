import type { CrossingSummary } from "./types";

/** Area slugs present in the data, ordered west to east (by each area's westernmost crossing). */
export function areasWestToEast(crossings: Pick<CrossingSummary, "area" | "longitude">[]): string[] {
  const west = new Map<string, number>();
  for (const c of crossings) {
    if (!c.area) continue;
    west.set(c.area, Math.min(west.get(c.area) ?? Infinity, c.longitude));
  }
  return Array.from(west.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([area]) => area);
}
