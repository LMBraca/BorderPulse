"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { getCrossing, getPredictions } from "@/lib/api";
import { ApiError } from "@/lib/alerts";
import { formatHours } from "@/lib/hours";
import { getWaitStatus, STATUS_COLORS, MX_STATE_ABBR } from "@/lib/types";
import FreshnessIndicator from "@/components/FreshnessIndicator";
import SavedNotice from "@/components/SavedNotice";
import WeeklyPattern from "@/components/WeeklyPattern";
import LaneComparisonCard from "@/components/LaneComparisonCard";
import AlertPanel from "@/components/AlertPanel";
import WeatherWidget from "@/components/WeatherWidget";
import ExchangeRate from "@/components/ExchangeRate";
import { isFavorite, toggleFavorite } from "@/lib/favorites";
import { getPreferredLane } from "@/lib/preferences";
import dynamic from "next/dynamic";
import type { CrossingDetail, PredictionResponse, SavedCopy } from "@/lib/types";
import { ArrowLeft, Heart, Video, ExternalLink } from "lucide-react";
import { getUserTimezone } from "@/lib/timezone";
import { hasInAppHistory } from "@/lib/navHistory";

// The chart works in the visitor's time zone, so it renders in the browser only
const WaitTimeChart = dynamic(() => import("@/components/WaitTimeChart"), {
  ssr: false,
  loading: () => <div className="h-[180px]" />,
});

const TrafficMap = dynamic(() => import("@/components/TrafficMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[300px] sm:aspect-square sm:h-auto bg-navy-900/50 animate-pulse rounded-xl" />
  ),
});

type LaneTab =
  | "standard_vehicle"
  | "sentri"
  | "ready_lane"
  | "pedestrian"
  | "pedestrian_ready"
  | "commercial";

const LANE_ORDER: LaneTab[] = ["standard_vehicle", "sentri", "ready_lane", "pedestrian", "pedestrian_ready", "commercial"];

const laneHasWait = (c: CrossingDetail, lane: string) =>
  c.lanes.some((l) => l.laneType === lane && !l.isClosed && l.waitMinutes !== null);

/** The lane to open on: the given preference if it has a wait now, else the first lane (in the usual order) that does. */
function pickLane(c: CrossingDetail | null, preferred?: string): LaneTab {
  if (!c) return "standard_vehicle";
  if (preferred && laneHasWait(c, preferred)) return preferred as LaneTab;
  return (
    LANE_ORDER.find((lane) => laneHasWait(c, lane)) ??
    LANE_ORDER.find((lane) => c.lanes.some((l) => l.laneType === lane && l.isClosed)) ??
    "standard_vehicle"
  );
}

/** Crossing page. The server passes the data it rendered with, so the first paint (and search engines) get real content. */
export default function CrossingDetailClient({ initialCrossing, initialSaved }: { initialCrossing: CrossingDetail | null; initialSaved: SavedCopy | null }) {
  const params = useParams();
  const router = useRouter();
  const crossingId = Number(params.id);
  const t = useTranslations("crossing");
  const tc = useTranslations("common");
  const tl = useTranslations("lanes");
  const ta = useTranslations("areas");
  const th = useTranslations("home");
  const locale = useLocale();

  const [crossing, setCrossing] = useState<CrossingDetail | null>(initialCrossing);
  const [saved, setSaved] = useState(initialSaved);
  const [missing, setMissing] = useState(false);
  const [predictions, setPredictions] = useState<PredictionResponse | null>(null);
  const [selectedLane, setSelectedLane] = useState<LaneTab>(() => pickLane(initialCrossing));
  const [fav, setFav] = useState(false);
  const [loading, setLoading] = useState(!initialCrossing);
  const [tz, setTz] = useState("America/Tijuana");

  useEffect(() => {
    setTz(getUserTimezone());
  }, []);

  // Once data is here, open on the lane chosen in Settings if it has a wait, and never on a lane with nothing to show
  const crossingKey = crossing?.id;
  useEffect(() => {
    if (!crossing) return;
    const preferred = getPreferredLane();
    setSelectedLane((current) =>
      laneHasWait(crossing, preferred) ? (preferred as LaneTab) : laneHasWait(crossing, current) ? current : pickLane(crossing)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crossingKey]);

  const showLive = (live: CrossingDetail) => {
    setCrossing(live);
    setSaved(null);
  };

  useEffect(() => {
    if (!crossingId) return;
    setFav(isFavorite(crossingId));

    getCrossing(crossingId)
      .then(showLive)
      .catch((err) => setMissing(err instanceof ApiError && err.status === 404))
      .finally(() => setLoading(false));

    getPredictions(crossingId, selectedLane, tz)
      .then(setPredictions)
      .catch(() => {});
  }, [crossingId, selectedLane, tz]);

  useEffect(() => {
    if (!crossingId) return;
    const interval = setInterval(() => {
      getCrossing(crossingId)
        .then(showLive)
        .catch(() => {});
    }, 60000);
    return () => clearInterval(interval);
  }, [crossingId]);

  const handleFav = () => {
    const nowFav = toggleFavorite(crossingId);
    setFav(nowFav);
  };

  if (loading) {
    return (
      <div className="min-h-dvh p-4 space-y-3 pb-24 lg:pb-0">
        <div className="max-w-2xl lg:max-w-3xl mx-auto">
          <div className="skeleton h-8 w-48 rounded-lg" />
          <div className="skeleton h-64 rounded-xl mt-4" />
          <div className="skeleton h-20 rounded-xl mt-3" />
        </div>
      </div>
    );
  }

  if (!crossing) {
    return (
      <div className="min-h-dvh flex items-center justify-center pb-24 lg:pb-0">
        <div className="text-center">
          <p className="text-[#8A9AB2] text-sm">{missing ? t("notFound") : th("loadError")}</p>
          <button
            onClick={() => router.push("/")}
            className="mt-3 text-slate-300 text-sm hover:underline"
          >
            {t("goBack")}
          </button>
        </div>
      </div>
    );
  }

  const primaryLane = crossing.lanes.find((l) => l.laneType === selectedLane);
  // Only lanes this crossing actually reports (a wait or "closed"); if none report, show them all
  const knownLanes = crossing.lanes.filter((l) => {
    try { tl(l.laneType); return true; } catch { return false; }
  });
  const reporting = knownLanes.filter((l) => l.waitMinutes !== null || l.isClosed);
  const availableLanes = (reporting.length ? reporting : knownLanes).map((l) => l.laneType as LaneTab);

  const selectedLaneTypeId = primaryLane?.laneTypeId;

  const heroMinutes = primaryLane?.waitMinutes ?? null;
  const heroIsClosed = primaryLane?.isClosed ?? false;
  const heroStatus = getWaitStatus(heroMinutes, heroIsClosed);
  const heroColor = STATUS_COLORS[heroStatus];

  return (
    <div className="min-h-dvh pb-[110px] lg:pb-10">
      {/* Sticky header */}
      <header
        className="sticky top-0 z-40 border-b border-subtle"
        style={{ background: "rgba(6,14,26,0.96)", backdropFilter: "blur(16px)", padding: "12px 16px" }}
      >
        <div className="max-w-2xl mx-auto flex items-center gap-2.5">
          <button
            // Visitors who land here from a search have no in-site page to go back to
            onClick={() => (hasInAppHistory() ? router.back() : router.push("/"))}
            aria-label={t("goBack")}
            className="shrink-0 transition-colors"
            style={{ color: "#8A9AB2", fontSize: 20, background: "none", border: "none", cursor: "pointer", padding: "4px 6px", borderRadius: 8, display: "flex", alignItems: "center" }}
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-display font-bold text-base text-[#F1F5F9] truncate" style={{ letterSpacing: -0.3 }}>
              {crossing.name}
            </h1>
            <p className="text-[12px] text-[#8A9AB2] truncate">
              {crossing.cityMx},{" "}
              {MX_STATE_ABBR[crossing.stateMx] ?? crossing.stateMx} &rarr;{" "}
              {crossing.cityUs}, {crossing.stateUs}
            </p>
          </div>
          <button
            type="button"
            onClick={handleFav}
            aria-pressed={fav}
            aria-label={fav ? tc("unsave") : tc("save")}
            title={fav ? tc("unsave") : tc("save")}
            className="shrink-0 w-10 h-10 -mr-2 flex items-center justify-center rounded-full hover:bg-white/[0.06] transition-colors"
          >
            <Heart
              size={20}
              strokeWidth={2}
              style={{ color: fav ? "oklch(65% 0.17 25)" : "#8A9AB2" }}
              fill={fav ? "oklch(65% 0.17 25)" : "none"}
            />
          </button>
        </div>
      </header>

      {saved && <SavedNotice saved={saved} />}

      <main className="px-4">
        <div className="max-w-2xl lg:max-w-3xl mx-auto">
          {/* Lane tabs — scrollable row */}
          <div
            className="flex flex-wrap gap-1.5 py-2.5"
            role="tablist"
            style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
          >
            {availableLanes.map((lane) => {
              const l = crossing.lanes.find((x) => x.laneType === lane);
              const s = getWaitStatus(l?.waitMinutes ?? null, l?.isClosed);
              const c = STATUS_COLORS[s];
              const isActive = selectedLane === lane;
              return (
                <button
                  key={lane}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedLane(lane)}
                  className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium transition-all"
                  style={{
                    padding: "7px 14px",
                    borderRadius: 10,
                    border: `1px solid ${isActive ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.07)"}`,
                    background: isActive ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.02)",
                    color: isActive ? "#F1F5F9" : "#94A3B8",
                    cursor: "pointer",
                  }}
                >
                  <span>{tl(lane)}</span>
                  {l && !l.isClosed && l.waitMinutes !== null && (
                    <span className="font-display font-bold tabular-nums" style={{ color: c }}>
                      {l.waitMinutes}m
                    </span>
                  )}
                  {l?.isClosed && (
                    <span style={{ color: "#8A9AB2" }}>{tc("closed")}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Posted hours + open now */}
          {crossing.hours && (
            <div className="flex items-center gap-2 mt-3 text-[13px]" data-testid="port-hours">
              <span className="text-[#8A9AB2]">{t("hours")}:</span>
              <span className="text-[#94A3B8] font-medium">{formatHours(crossing.hours, locale)}</span>
              {crossing.openNow !== null && (
                <span
                  className="font-bold text-[12px]"
                  style={{ color: crossing.openNow ? "oklch(72% 0.14 148)" : "#94A3B8" }}
                >
                  · {crossing.openNow ? tc("openNow") : tc("closedNow")}
                </span>
              )}
            </div>
          )}

          {crossing.notice && (
            <div
              className="mt-2.5 text-[13px] text-yellow-400/90"
              style={{ background: "rgba(250,204,21,0.08)", border: "1px solid rgba(250,204,21,0.2)", borderRadius: 10, padding: "8px 12px" }}
            >
              <span className="font-bold">{t("cbpNotice")}:</span> {crossing.notice}
            </div>
          )}

          {(crossing.cameras?.length ?? 0) > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2" data-testid="cameras">
              {crossing.cameras!.map((c) => (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] text-[#93C5FD] hover:text-[#BFDBFE] transition-colors"
                  style={{ background: "rgba(96,165,250,0.08)", border: "1px solid rgba(96,165,250,0.2)", borderRadius: 8, padding: "5px 10px" }}
                >
                  <Video size={13} aria-hidden />
                  {locale === "es" ? c.nameEs : c.nameEn}
                  <ExternalLink size={11} aria-hidden />
                </a>
              ))}
            </div>
          )}

          {/* Hero wait-time card */}
          <div
            className="overflow-hidden mt-3 mb-3"
            style={{
              background: "#0C1B30",
              border: "1px solid rgba(255,255,255,0.07)",
              borderRadius: 18,
              padding: "22px 22px 18px",
            }}
          >
            <div className="flex items-end justify-between mb-5">
              {/* Big number */}
              <div className="flex items-baseline gap-3">
                <span
                  className="font-display tabular-nums leading-none"
                  style={{ color: heroColor, fontWeight: 800, fontSize: "clamp(76px, 10vw, 88px)" }}
                >
                  {heroIsClosed ? "—" : heroMinutes !== null ? heroMinutes : "—"}
                </span>
                <div className="flex flex-col gap-1">
                  <span className="font-display text-[18px] text-[#8A9AB2]">
                    {heroIsClosed ? tc("closed") : heroMinutes !== null ? tc("min") : tc("na")}
                  </span>
                  {primaryLane?.lanesOpen != null && !heroIsClosed && (
                    <span className="text-[12px] text-[#7B8BA3]">
                      {t("lanesOpen", { count: primaryLane.lanesOpen })}
                    </span>
                  )}
                </div>
              </div>
              {/* Best time / freshness */}
              <div className="text-right pb-1 shrink-0">
                <FreshnessIndicator lastUpdated={primaryLane?.updatedAt ?? null} />
              </div>
            </div>

            <div className="overflow-hidden">
              <WaitTimeChart
                recentHistory={crossing.recentHistory}
                predictions={predictions?.hourly ?? []}
                bestTime={predictions?.bestTime ?? null}
                laneTypeId={selectedLaneTypeId}
                timezone={tz}
              />
            </div>
          </div>

          <WeeklyPattern
            crossingId={crossingId}
            lane={selectedLane}
            laneLabel={tl(`full.${selectedLane}`)}
            timezone={crossing.timezone}
          />

          <AlertPanel
            crossingId={crossingId}
            lane={selectedLane}
            laneLabel={tl(`full.${selectedLane}`)}
            currentWait={primaryLane && !primaryLane.isClosed ? primaryLane.waitMinutes : null}
          />

          <LaneComparisonCard crossingId={crossingId} lanes={crossing.lanes} />

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <div
              className="overflow-hidden"
              style={{ background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}
            >
              <p className="text-[11px] text-[#7B8BA3] uppercase font-bold mb-2" style={{ letterSpacing: 0.8 }}>
                {t("weather")}
              </p>
              <WeatherWidget latitude={crossing.latitude} longitude={crossing.longitude} />
            </div>
            <div
              className="overflow-hidden"
              style={{ background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}
            >
              <p className="text-[11px] text-[#7B8BA3] uppercase font-bold mb-2" style={{ letterSpacing: 0.8 }}>
                {t("exchangeRate") ?? "Exchange"}
              </p>
              <ExchangeRate />
            </div>
          </div>

          {/* Traffic map */}
          <div
            className="overflow-hidden mb-3"
            style={{ borderRadius: 16, border: "1px solid rgba(255,255,255,0.07)", height: 200 }}
          >
            <TrafficMap latitude={crossing.latitude} longitude={crossing.longitude} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-5 mb-8 text-[14px]">
            {crossing.area && (
              <Link href={`/city/${crossing.area}`} className="text-[#8A9AB2] hover:text-[#E2E8F0] hover:underline" data-testid="city-link">
                {t("moreInArea", { area: ta(crossing.area) })}
              </Link>
            )}
            <Link href={`/widget?crossing=${crossing.id}`} className="text-[#8A9AB2] hover:text-[#E2E8F0] hover:underline" data-testid="widget-link">
              {t("embedLink")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
