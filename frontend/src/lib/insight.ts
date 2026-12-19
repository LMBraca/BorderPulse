/**
 * Which one-line insight to show above the wait chart. Shared by the website and the app (keep both copies identical).
 *
 * - "rising": the forecast climbs 15+ min within the next 4 hours, and waiting until later doesn't save much (< 15 min)
 * - "later":  a later hour today is clearly shorter (5+ min)
 * - "now":    right now beats the forecast for the rest of today by 5+ min
 * - "steady": none of the above
 */
export type Insight =
  | { kind: "rising"; peak: number; hour: number }
  | { kind: "later"; hour: number; wait: number; savings: number; current: number }
  | { kind: "now" }
  | { kind: "steady" };

export function pickInsight(opts: {
  current: number;
  bestWait: number;
  bestHour: number;
  currentHour: number;
  predictions: { hour: number; predictedWait: number | null }[];
}): Insight {
  const { current, bestWait, bestHour, currentHour, predictions } = opts;
  const savings = current - bestWait;

  let peak: { hour: number; wait: number } | null = null;
  for (const p of predictions) {
    if (p.predictedWait === null || p.hour <= currentHour || p.hour > currentHour + 4) continue;
    if (!peak || p.predictedWait > peak.wait) peak = { hour: p.hour, wait: p.predictedWait };
  }

  if (peak && peak.wait - current >= 15 && savings < 15) return { kind: "rising", peak: Math.round(peak.wait), hour: peak.hour };
  if (savings >= 5 && bestHour > currentHour) {
    return { kind: "later", hour: bestHour, wait: Math.round(bestWait), savings: Math.round(savings), current: Math.round(current) };
  }
  if (savings <= -5) return { kind: "now" };
  return { kind: "steady" };
}
