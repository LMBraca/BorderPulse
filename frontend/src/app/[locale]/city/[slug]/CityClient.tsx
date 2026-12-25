"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";
import { Link } from "@/i18n/navigation";
import CrossingCard from "@/components/CrossingCard";
import FreshnessIndicator from "@/components/FreshnessIndicator";
import SavedNotice from "@/components/SavedNotice";
import { getCrossings } from "@/lib/api";
import { areasWestToEast } from "@/lib/areas";
import type { CrossingSummary, SavedCopy } from "@/lib/types";

/** One metro area's crossings, refreshed every minute like the home list. */
export default function CityClient({ slug, initialCrossings, initialSaved }: { slug: string; initialCrossings: CrossingSummary[] | null; initialSaved: SavedCopy | null }) {
  const t = useTranslations("seo");
  const th = useTranslations("home");
  const ta = useTranslations("areas");
  const [all, setAll] = useState<CrossingSummary[] | null>(initialCrossings);
  const [saved, setSaved] = useState(initialSaved);

  useEffect(() => {
    const load = () =>
      getCrossings()
        .then((live) => {
          setAll(live);
          setSaved(null);
        })
        .catch(() => undefined);
    if (!initialCrossings || initialSaved) load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [initialCrossings, initialSaved]);

  const inArea = useMemo(() => (all ?? []).filter((c) => c.area === slug), [all, slug]);
  const others = useMemo(() => areasWestToEast(all ?? []).filter((a) => a !== slug), [all, slug]);
  const area = ta(slug);
  const latest = inArea.reduce<string | null>((m, c) => (c.lastUpdated && (!m || c.lastUpdated > m) ? c.lastUpdated : m), null);

  return (
    <div className="min-h-dvh pb-[110px] lg:pb-10">
      {saved && <SavedNotice saved={saved} />}
      <main className="px-4 lg:px-7 pt-4">
        <div className="max-w-[1200px] mx-auto">
          {/* Phones have no sidebar, so the page carries the brand like Home does */}
          <Link href="/" className="lg:hidden inline-flex items-center gap-2 mb-3" aria-label="CronoBorder">
            <Image src="/brand/logo-light.png" alt="" width={26} height={26} className="shrink-0" />
            <span className="font-display font-bold text-[17px] text-[#F1F5F9]" style={{ letterSpacing: -0.4 }}>CronoBorder</span>
          </Link>
          <div>
            <Link
              href={`/?area=${slug}`}
              className="inline-flex items-center gap-1.5 h-9 -ml-1 px-1 text-[14px] text-[#94A3B8] hover:text-[#E2E8F0]"
              data-testid="city-back"
            >
              <ArrowLeft size={16} aria-hidden /> {th("allCrossings")}
            </Link>
          </div>
          <h1 className="font-display font-bold text-[24px] text-[#F1F5F9] mt-2" style={{ letterSpacing: -0.5 }}>
            {t("cityHeading", { area })}
          </h1>
          <p className="text-[13px] text-[#94A3B8] mt-1.5 max-w-[640px]">{t("cityIntro", { area, count: inArea.length })}</p>
          <div className="mt-2">
            <FreshnessIndicator lastUpdated={null} dataLastUpdated={latest} />
          </div>

          {all === null ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 mt-4">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-[88px] rounded-card" />)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 mt-4" data-testid="city-crossings">
              {inArea.map((c) => (
                <CrossingCard key={c.id} crossing={c} />
              ))}
            </div>
          )}

          {others.length > 0 && (
            <nav className="mt-8" aria-labelledby="other-cities">
              <p id="other-cities" className="text-[11px] font-bold text-[#7B8BA3] uppercase mb-2 pl-0.5" style={{ letterSpacing: 1.2 }}>
                {t("otherCities")}
              </p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                {others.map((a) => (
                  <li key={a}>
                    <Link href={`/city/${a}`} className="text-[14px] text-[#94A3B8] hover:text-[#E2E8F0] hover:underline">
                      {ta(a)}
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
