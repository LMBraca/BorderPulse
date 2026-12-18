import type { LaneWaitTime } from "./types";

/** Lanes a widget can show, in display order. */
export const EMBED_LANES = ["standard_vehicle", "sentri", "ready_lane", "pedestrian", "pedestrian_ready", "commercial"] as const;
const PASSENGER = EMBED_LANES.filter((l) => l !== "commercial");
export type EmbedTheme = "dark" | "light";
export const EMBED_WIDTH = 340;

type LaneLike = Pick<LaneWaitTime, "laneType" | "waitMinutes" | "isClosed">;
const reports = (lanes: LaneLike[], code: string) => lanes.some((l) => l.laneType === code && (l.waitMinutes !== null || l.isClosed));

/** Passenger lanes this crossing reports; commercial-only bridges get their commercial lane. */
export function embedLanes(lanes: LaneLike[]): string[] {
  const served = PASSENGER.filter((code) => reports(lanes, code));
  if (served.length) return served;
  if (reports(lanes, "commercial")) return ["commercial"];
  return ["standard_vehicle", "pedestrian"];
}

/** The `lanes` URL parameter, validated: the builder fixes the rows so the iframe height always fits. */
export function parseEmbedLanes(param: string | undefined): string[] | null {
  if (!param) return null;
  const picked = EMBED_LANES.filter((l) => param.split(",").includes(l));
  return picked.length ? picked : null;
}

/** Iframe height that fits the card without scrolling. */
export function embedHeight(rows: number): number {
  return 118 + rows * 30;
}
