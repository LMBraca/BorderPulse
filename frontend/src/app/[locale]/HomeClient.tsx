"use client";

import { useState, useEffect, useCallback, useMemo, useLayoutEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import CrossingCard from "@/components/CrossingCard";
import AreaChips from "@/components/AreaChips";
import CrossingTable from "@/components/CrossingTable";
import { getHomeView, setHomeView, type HomeView } from "@/lib/preferences";
import { areasWestToEast } from "@/lib/areas";
import { formatDistance, sortByDistance, type LatLon } from "@/lib/geo";
import { getCrossings } from "@/lib/api";
import { getFavorites } from "@/lib/favorites";
import type { CrossingSummary, SavedCopy } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import { Link } from "@/i18n/navigation";
import SiteFooter from "@/components/SiteFooter";
import SavedNotice from "@/components/SavedNotice";
import { foldText } from "@/lib/text";
import { Search, RefreshCw, AlertTriangle, LocateFixed, LayoutGrid, Rows3 } from "lucide-react";

/** Home list. The server passes the crossings it rendered with, so the first paint (and search engines) get real data. */
export default function HomeClient({ initialCrossings, initialSaved }: { initialCrossings: CrossingSummary[] | null; initialSaved: SavedCopy | null }) {
  const t = useTranslations("home");
  const ta = useTranslations("areas");
  const now = useNow();
  const tc = useTranslations("common");
  const locale = useLocale();

  const [crossings, setCrossings] = useState<CrossingSummary[]>(initialCrossings ?? []);
  const [saved, setSaved] = useState(initialSaved);
  const [loading, setLoading] = useState(!initialCrossings);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [favIds, setFavIds] = useState<number[]>([]);
  const [lastFetch, setLastFetch] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const [view, setView] = useState<HomeView>("cards");
  useEffect(() => setView(getHomeView()), []);
  const chooseView = (v: HomeView) => {
    setView(v);
    setHomeView(v);
  };

  // ?area=<slug> makes a filtered view shareable
  useEffect(() => {
    setArea(new URLSearchParams(window.location.search).get("area"));
  }, []);
  const selectArea = (next: string | null) => {
    setArea(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("area", next);
    else url.searchParams.delete("area");
    window.history.replaceState(null, "", url);
  };
  const areas = useMemo(() => areasWestToEast(crossings), [crossings]);

  // "Near me": sort by distance from the browser's location
  const [here, setHere] = useState<LatLon | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<"denied" | "unavailable" | null>(null);
  const toggleNearMe = () => {
    if (here) {
      setHere(null);
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocError("unavailable");
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setHere({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocError(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
    );
  };

  const fetchData = useCallback(async () => {
    try {
      const data = await getCrossings();
      setCrossings(data);
      setSaved(null);
      setLastFetch(new Date().toISOString());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // A failed refresh keeps the crossings already on screen; the error only replaces an empty list.
  const failed = error && crossings.length === 0;

  // Find the most recent CBP data timestamp across all crossings
  const dataLastUpdated = crossings.reduce<string | null>((latest, c) => {
    if (c.lastUpdated && (!latest || c.lastUpdated > latest)) return c.lastUpdated;
    return latest;
  }, null);

  const CBP_STALE_THRESHOLD = 30 * 60 * 1000; // 30 minutes
  const dataAge = dataLastUpdated && now !== null ? now - new Date(dataLastUpdated).getTime() : null;
  const isCbpStale = now !== null && crossings.length > 0 && (dataAge === null || dataAge > CBP_STALE_THRESHOLD);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  useEffect(() => {
    fetchData();
    setFavIds(getFavorites());
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Saving a crossing adds it to the Saved section above. Keep the card that was tapped where it is on screen.
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null);
  const refreshFavs = (card?: HTMLElement | null) => {
    anchor.current = card ? { el: card, top: card.getBoundingClientRect().top } : null;
    setFavIds(getFavorites());
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (a && a.el.isConnected) window.scrollBy(0, a.el.getBoundingClientRect().top - a.top);
  }, [favIds]);

  const filtered = crossings.filter((c) => {
    if (area && c.area !== area) return false;
    if (!search) return true;
    // Accent-insensitive, so "juarez" finds Juárez
    const q = foldText(search.trim());
    return [c.name, c.cityUs, c.cityMx, c.stateUs].some((v) => foldText(v).includes(q));
  });

  const nearest = here ? sortByDistance(filtered, here) : null;
  const favorites = filtered.filter((c) => favIds.includes(c.id));
  // Saved crossings also stay in their state group, so saving one never moves the list
  const grouped = filtered.reduce<Record<string, CrossingSummary[]>>((acc, c) => {
    const key = (c.stateUs || "Other").toUpperCase();
    if (!acc[key]) acc[key] = [];
    acc[key].push(c);
    return acc;
  }, {});

  const stateOrder = ["CA", "AZ", "NM", "TX"];
  const sortedStates = Object.keys(grouped).sort((a, b) => {
    const aIdx = stateOrder.indexOf(a);
    const bIdx = stateOrder.indexOf(b);
    const aRank = aIdx === -1 ? 99 : aIdx;
    const bRank = bIdx === -1 ? 99 : bIdx;
    return aRank - bRank;
  });

  return (
    <div className="flex flex-col min-h-dvh pb-[110px] lg:pb-10">
      <header
        className="sticky top-0 z-40 border-b border-subtle"
        style={{ background: "rgba(6,14,26,0.96)", backdropFilter: "blur(16px)", padding: "14px 16px 12px" }}
      >
        <div className="max-w-[1200px] mx-auto lg:px-7">
          {/* Row 1: name, view toggle, refresh */}
          <div className="flex items-center gap-2 lg:gap-3 mb-3">
            {/* Mobile: logo + wordmark */}
            <div className="lg:hidden flex items-center gap-2 min-w-0">
              <Image src="/brand/logo-light.png" alt="" width={28} height={28} priority className="shrink-0" />
              <h1 className="font-display font-bold text-[19px] text-[#F1F5F9] whitespace-nowrap" style={{ letterSpacing: -0.5 }}>
                {tc("appName")}
              </h1>
            </div>
            {/* Desktop: section heading */}
            <h1 className="hidden lg:block font-display font-bold text-[18px] text-[#F1F5F9] flex-1" style={{ letterSpacing: -0.3 }}>
              {t("allCrossings")}
            </h1>
            <div
              className="flex items-center ml-auto shrink-0"
              role="group"
              style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: 2 }}
            >
              {([["cards", LayoutGrid, t("viewCards")], ["table", Rows3, t("viewTable")]] as const).map(([v, Icon, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => chooseView(v)}
                  aria-pressed={view === v}
                  aria-label={label}
                  title={label}
                  data-view={v}
                  className="w-9 h-8 flex items-center justify-center transition-colors"
                  style={{
                    borderRadius: 8,
                    background: view === v ? "rgba(255,255,255,0.12)" : "transparent",
                    color: view === v ? "#F1F5F9" : "#8A9AB2",
                  }}
                >
                  <Icon size={16} />
                </button>
              ))}
            </div>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label={tc("refresh")}
              title={tc("refresh")}
              className="h-9 min-w-9 px-2.5 flex items-center justify-center gap-1.5 text-[13px] text-[#CBD5E1] disabled:opacity-50 transition-colors hover:bg-white/[0.08] shrink-0"
              style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10 }}
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
              <span className="hidden sm:inline">{tc("refresh")}</span>
            </button>
          </div>

          {/* Row 2: search, with Near me beside it so its label always fits */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 lg:flex-none lg:w-[360px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "#8A9AB2" }} />
              <input
                type="text"
                placeholder={t("searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={t("searchPlaceholder")}
                className="w-full h-10 text-[14px] text-[#F1F5F9] placeholder:text-[#8A9AB2] focus:outline-none focus:border-white/20"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 10,
                  padding: "0 36px 0 36px",
                }}
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label={tc("clear")}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[14px] text-[#8A9AB2] hover:text-[#F1F5F9]"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              onClick={toggleNearMe}
              disabled={locating}
              aria-pressed={!!here}
              data-testid="near-me"
              className="h-10 px-3 flex items-center gap-1.5 text-[13px] font-medium disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              style={{
                background: here ? "rgba(96,165,250,0.14)" : "rgba(255,255,255,0.05)",
                border: `1px solid ${here ? "rgba(96,165,250,0.35)" : "rgba(255,255,255,0.08)"}`,
                color: here ? "#93C5FD" : "#CBD5E1",
                borderRadius: 10,
              }}
            >
              <LocateFixed size={15} className={locating ? "animate-pulse" : ""} />
              {t("nearMe")}
            </button>
          </div>

          {/* Row 3 (phones): one scrolling row of area chips. On desktop they sit below the header instead. */}
          <div className="mt-3 lg:hidden">
            <AreaChips areas={areas} selected={area} onSelect={selectArea} />
          </div>
        </div>
      </header>

      {saved && <SavedNotice saved={saved} />}

      {isCbpStale && (
        <div className="bg-yellow-400/10 border-b border-yellow-400/20 px-4 lg:px-8 py-2.5">
          <div className="max-w-5xl mx-auto flex items-center gap-2">
            <AlertTriangle size={14} className="text-yellow-400 shrink-0" />
            <p className="text-xs text-yellow-400/90">
              {dataAge !== null
                ? tc("cbpStale", {
                    time: dataAge >= 86400000
                      ? tc("daysAgo", { days: Math.floor(dataAge / 86400000), hrs: Math.floor((dataAge % 86400000) / 3600000) })
                      : dataAge >= 3600000
                        ? tc("hoursAgo", { hrs: Math.floor(dataAge / 3600000) })
                        : tc("minsAgo", { mins: Math.floor(dataAge / 60000) })
                  })
                : tc("cbpNoData")}
            </p>
          </div>
        </div>
      )}

      <main className="flex-1 px-4 lg:px-7">
        <div className="max-w-[1200px] mx-auto">
          {/* Desktop: area chips wrap here and scroll away with the page, keeping the sticky header short */}
          <div className="hidden lg:block mt-4">
            <AreaChips areas={areas} selected={area} onSelect={selectArea} />
          </div>
          {loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 mt-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="skeleton h-[88px] rounded-card" />
              ))}
            </div>
          )}

          {failed && (
            <div className="mt-12 text-center">
              <p className="text-[#8A9AB2] text-sm">{t("loadError")}</p>
              <button
                onClick={fetchData}
                className="mt-3 px-4 py-2 text-[#94A3B8] text-sm font-medium transition-colors"
                style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 8 }}
              >
                {tc("retry")}
              </button>
            </div>
          )}

          {(locating || locError) && (
            <p className="mt-3 text-[13px] text-[#8A9AB2]" role="status">
              {locating ? t("locating") : locError === "denied" ? t("locationDenied") : t("locationUnavailable")}
            </p>
          )}

          {!loading && !failed && view === "table" && filtered.length > 0 && (
            <CrossingTable
              rows={
                nearest
                  ? nearest.map(({ item, km }) => ({ crossing: item, distance: formatDistance(km, locale) }))
                  : [...favorites, ...sortedStates.flatMap((s) => grouped[s].filter((c) => !favIds.includes(c.id)))].map((c) => ({ crossing: c }))
              }
            />
          )}

          {!loading && !failed && view === "cards" && nearest && (
            <section className="mt-4 mb-[18px]">
              <p className="text-[11px] font-bold text-[#7B8BA3] uppercase mb-2 pl-0.5" style={{ letterSpacing: 1.2 }}>
                {t("nearest")}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {nearest.map(({ item, km }) => (
                  <CrossingCard key={item.id} crossing={item} onFavToggle={refreshFavs} distance={formatDistance(km, locale)} />
                ))}
              </div>
            </section>
          )}

          {!loading && !failed && view === "cards" && !nearest && (
            <>
              {favorites.length > 0 && (
                <section className="mt-4 mb-[18px]">
                  <p className="text-[11px] font-bold text-[#7B8BA3] uppercase mb-2 pl-0.5" style={{ letterSpacing: 1.2 }}>
                    {t("favorites")}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                    {favorites.map((c) => (
                      <CrossingCard key={c.id} crossing={c} onFavToggle={refreshFavs} />
                    ))}
                  </div>
                </section>
              )}

              {sortedStates.map((state) => (
                <section key={state} className="mb-[18px]">
                  <p className="text-[11px] font-bold text-[#7B8BA3] uppercase mb-2 pl-0.5" style={{ letterSpacing: 1.2 }}>
                    {t(`states.${state}`) || state}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                    {grouped[state].map((c) => (
                      <CrossingCard key={c.id} crossing={c} onFavToggle={refreshFavs} />
                    ))}
                  </div>
                </section>
              ))}

            </>
          )}

          {!loading && !failed && filtered.length === 0 && search && (
            <div className="mt-16 text-center">
              <p className="text-[#7B8BA3] text-sm">{t("noResults", { query: search })}</p>
            </div>
          )}

          {crossings.length > 0 && (
            <nav className="mt-8 mb-4" aria-labelledby="by-city" data-testid="by-city">
              <p id="by-city" className="text-[11px] font-bold text-[#7B8BA3] uppercase mb-2 pl-0.5" style={{ letterSpacing: 1.2 }}>
                {t("byCity")}
              </p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                {areas.map((slug) => (
                  <li key={slug}>
                    <Link href={`/city/${slug}`} className="text-[14px] text-[#94A3B8] hover:text-[#E2E8F0] hover:underline">
                      {ta(slug)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <SiteFooter />
        </div>
      </main>
    </div>
  );
}
