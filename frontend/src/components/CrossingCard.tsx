"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import {
  type CrossingSummary,
  getWaitStatus,
  STATUS_COLORS,
  MX_STATE_ABBR,
} from "@/lib/types";
import { Heart, TrendingUp, TrendingDown } from "lucide-react";
import { isFavorite, toggleFavorite } from "@/lib/favorites";
import { getPreferredLane } from "@/lib/preferences";
import { useState, useEffect } from "react";
import { useNow } from "@/lib/useNow";

interface CrossingCardProps {
  crossing: CrossingSummary;
  /** Called after the heart is toggled, with the card's element so the list can keep it in place */
  onFavToggle?: (card: HTMLElement | null) => void;
  /** Already formatted, e.g. "12 mi"; shown when sorting by distance */
  distance?: string;
}

const TREND_CONFIG = {
  rising: { icon: TrendingUp, color: "oklch(65% 0.17 25)" },
  falling: { icon: TrendingDown, color: "oklch(72% 0.14 148)" },
  stable: { icon: null, color: "" },
} as const;

export default function CrossingCard({ crossing, onFavToggle, distance }: CrossingCardProps) {
  const tc = useTranslations("common");
  const now = useNow();
  const tl = useTranslations("lanes.short");

  const [fav, setFav] = useState(false);
  const [preferredLane, setPreferredLane] = useState("standard_vehicle");

  useEffect(() => {
    setFav(isFavorite(crossing.id));
    setPreferredLane(getPreferredLane());
  }, [crossing.id]);

  const handleFav = (e: React.MouseEvent<HTMLButtonElement>) => {
    const card = e.currentTarget.closest<HTMLElement>("[data-crossing-card]");
    setFav(toggleFavorite(crossing.id));
    onFavToggle?.(card);
  };

  const laneLabel = (lane: { laneType: string; laneTypeLabel: string }) => {
    try {
      return tl(lane.laneType);
    } catch {
      return lane.laneTypeLabel;
    }
  };

  const openLanes = crossing.lanes.filter((l) => !l.isClosed && l.waitMinutes !== null);
  const closedLanes = crossing.lanes.filter((l) => l.isClosed);

  // The big number: the lane chosen in Settings if it reports, otherwise the slowest open lane
  const headlineLane =
    openLanes.find((l) => l.laneType === preferredLane) ??
    openLanes.reduce<(typeof openLanes)[number] | null>(
      (worst, lane) => (worst === null || (lane.waitMinutes ?? 0) > (worst.waitMinutes ?? 0) ? lane : worst),
      null
    );
  const headlineColor = headlineLane ? STATUS_COLORS[getWaitStatus(headlineLane.waitMinutes, false)] : undefined;

  const trend = crossing.trend && crossing.trend !== "stable" ? TREND_CONFIG[crossing.trend] : null;

  const formatAgo = (dateStr: string | null) => {
    if (!dateStr || now === null) return "";
    const diff = now - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return tc("justNow");
    if (mins < 60) return tc("minsAgo", { mins });
    return tc("hoursAgo", { hrs: Math.floor(diff / 3600000) });
  };

  return (
    <div className="relative h-full" data-crossing-card={crossing.id}>
      <Link
        href={`/crossing/${crossing.id}`}
        className="flex flex-col h-full rounded-card border border-subtle bg-[#0C1B30] hover:bg-[#0F2245] transition-colors"
        style={{ padding: "12px 14px", gap: 10 }}
      >
        {/* Top row: name and cities on the left, the headline wait on the right (room left for the heart) */}
        <div className="flex items-start justify-between gap-3 pr-8">
          <div className="flex-1 min-w-0">
            <div className="flex items-start gap-1.5 mb-1">
              <span
                className="font-display font-semibold text-[15px] leading-snug text-[#F1F5F9] line-clamp-2"
                style={{ letterSpacing: -0.3 }}
              >
                {crossing.name}
              </span>
              {trend && trend.icon && (
                <trend.icon size={13} className="mt-1" style={{ color: trend.color, flexShrink: 0 }} strokeWidth={2.5} />
              )}
            </div>
            <p className="text-[13px] text-[#8A9AB2] leading-snug">
              {crossing.cityMx}, {MX_STATE_ABBR[crossing.stateMx] ?? crossing.stateMx} &rarr;{" "}
              {crossing.cityUs}, {crossing.stateUs}
              {distance && (
                <span className="text-[#CBD5E1] font-medium" data-testid="distance">
                  {" "}· {distance}
                </span>
              )}
            </p>
            {crossing.openNow === false && (
              <span
                className="inline-block mt-1.5 text-[11px] font-bold uppercase"
                style={{ color: "#CBD5E1", background: "rgba(255,255,255,0.07)", borderRadius: 6, padding: "2px 7px", letterSpacing: 0.4 }}
                title={crossing.hours ?? undefined}
              >
                {tc("closedNow")}
              </span>
            )}
          </div>

          {headlineLane && (
            <div className="shrink-0 text-right">
              <div className="font-display tabular-nums leading-none" style={{ color: headlineColor, fontWeight: 700, fontSize: 24 }}>
                {headlineLane.waitMinutes}
                <span style={{ fontSize: 13, fontWeight: 500, color: "#8A9AB2", marginLeft: 2 }}>m</span>
              </div>
              <div className="text-[11px] text-[#8A9AB2] mt-1 whitespace-nowrap">
                {tc("headlineLane", { lane: laneLabel(headlineLane) })}
              </div>
            </div>
          )}
        </div>

        {/* Lane row, pinned to the bottom so cards in a row line up */}
        <div className="mt-auto flex items-center flex-wrap gap-x-3 gap-y-1.5 border-t border-white/[0.05] pt-2.5">
          {openLanes.length === 0 ? (
            <span className="text-[13px] text-[#8A9AB2]">{tc("noReports")}</span>
          ) : (
            openLanes.map((lane) => {
              const color = STATUS_COLORS[getWaitStatus(lane.waitMinutes, false)];
              return (
                <span key={lane.laneType} className="flex items-center gap-1.5">
                  <span className="rounded-full shrink-0" style={{ width: 6, height: 6, background: color }} />
                  <span className="text-[13px] text-[#94A3B8]">{laneLabel(lane)}</span>
                  <span className="text-[13px] font-semibold font-display tabular-nums" style={{ color }}>
                    {lane.waitMinutes}m
                  </span>
                </span>
              );
            })
          )}
          {closedLanes.length > 0 && (
            <span
              className="text-[12px] text-[#8A9AB2] rounded-md px-1.5 py-0.5"
              style={{ background: "rgba(255,255,255,0.05)" }}
              title={closedLanes.map(laneLabel).join(", ")}
            >
              {tc("lanesClosed", { count: closedLanes.length })}
            </span>
          )}
          <span className="text-[12px] text-[#7B8BA3] ml-auto">{formatAgo(crossing.lastUpdated)}</span>
        </div>
      </Link>

      {/* The heart sits beside the link, not inside it, so a missed tap never opens the crossing */}
      <button
        type="button"
        onClick={handleFav}
        aria-pressed={fav}
        aria-label={fav ? tc("unsave") : tc("save")}
        title={fav ? tc("unsave") : tc("save")}
        className="absolute top-1.5 right-1.5 w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/[0.06] transition-colors"
      >
        <Heart
          size={17}
          strokeWidth={2}
          style={{ color: fav ? "oklch(65% 0.17 25)" : "#7B8BA3" }}
          fill={fav ? "oklch(65% 0.17 25)" : "none"}
        />
      </button>
    </div>
  );
}
