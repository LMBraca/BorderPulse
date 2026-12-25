"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import { getCrossing } from "@/lib/api";
import { embedLanes, type EmbedTheme } from "@/lib/embed";
import { SITE_URL } from "@/lib/site";
import { getWaitStatus, savedMinutes, STATUS_COLORS, type CrossingDetail, type SavedCopy } from "@/lib/types";
import { useNow } from "@/lib/useNow";

const THEMES = {
  dark: { bg: "#0C1B30", text: "#F1F5F9", muted: "#94A3B8", faint: "#8A9AB2", rule: "rgba(255,255,255,0.07)", link: "#60A5FA", warn: "#FACC15" },
  light: { bg: "#FFFFFF", text: "#0F172A", muted: "#475569", faint: "#64748B", rule: "#E2E8F0", link: "#1D4ED8", warn: "#A16207" },
};

interface Props {
  crossingId: number;
  initial: CrossingDetail | null;
  initialSaved: SavedCopy | null;
  locale: "en" | "es";
  theme: EmbedTheme;
  /** Rows chosen by the widget builder (null: pick from the crossing's data) */
  lanes: string[] | null;
}

export default function EmbedCard({ crossingId, initial, initialSaved, locale, theme, lanes }: Props) {
  const t = useTranslations("embed");
  const tl = useTranslations("lanes.full");
  const tc = useTranslations("common");
  const now = useNow();
  const [crossing, setCrossing] = useState<CrossingDetail | null>(initial);
  const [saved, setSaved] = useState(initialSaved);
  const c = THEMES[theme];

  useEffect(() => {
    const load = () =>
      getCrossing(crossingId)
        .then((live) => {
          setCrossing(live);
          setSaved(null);
        })
        .catch(() => undefined);
    if (!initial || initialSaved) load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [crossingId, initial, initialSaved]);

  // Keep the rows from the first render so the card never changes height inside the host's iframe
  const rows = useMemo(() => lanes ?? embedLanes(initial?.lanes ?? crossing?.lanes ?? []), [lanes, initial, crossing === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const pageUrl = `${SITE_URL}/${locale}/crossing/${crossingId}`;
  const latest = crossing?.lanes.reduce<string | null>((m, l) => (l.updatedAt && (!m || l.updatedAt > m) ? l.updatedAt : m), null) ?? null;
  const ago = (() => {
    if (!latest || now === null) return "";
    const mins = Math.floor((now - new Date(latest).getTime()) / 60000);
    if (mins < 1) return tc("justNow");
    if (mins < 60) return tc("minsAgo", { mins });
    return tc("hoursAgo", { hrs: Math.floor(mins / 60) });
  })();

  return (
    <div lang={locale} className="min-h-screen flex flex-col" style={{ background: c.bg, color: c.text, padding: "12px 16px" }} data-testid="embed">
      {!crossing ? (
        <p className="text-[13px] m-auto" style={{ color: c.muted }}>{t("unavailable")}</p>
      ) : (
        <>
          <a href={pageUrl} target="_blank" rel="noopener" className="block hover:underline" style={{ color: c.text }}>
            <span className="font-display font-bold text-[15px] block truncate" style={{ letterSpacing: -0.3 }}>
              {locale === "es" ? crossing.nameEs || crossing.name : crossing.name}
            </span>
          </a>
          <span className="text-[11px] block truncate" style={{ color: c.faint }}>
            {crossing.cityMx} → {crossing.cityUs}
          </span>

          <ul className="mt-2" style={{ borderTop: `1px solid ${c.rule}` }}>
            {rows.map((code) => {
              const lane = crossing.lanes.find((l) => l.laneType === code);
              const status = getWaitStatus(lane?.waitMinutes ?? null, lane?.isClosed);
              const value = lane?.isClosed ? tc("closed") : lane?.waitMinutes != null ? `${lane.waitMinutes} min` : "—";
              return (
                <li key={code} className="flex items-center justify-between" style={{ height: 30, borderBottom: `1px solid ${c.rule}` }} data-lane={code}>
                  <span className="text-[12px]" style={{ color: c.muted }}>{tl(code)}</span>
                  <span className="flex items-center gap-1.5 text-[14px] font-bold tabular-nums">
                    <span aria-hidden className="inline-block w-2 h-2 rounded-full" style={{ background: STATUS_COLORS[status] }} />
                    {value}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mt-auto pt-2 flex items-center justify-between text-[11px]" style={{ color: c.faint }}>
            {saved ? (
              <span className="font-semibold" style={{ color: c.warn }} data-testid="saved-notice">{t("saved", { mins: savedMinutes(saved, now) })}</span>
            ) : (
              <span>{ago ? t("updated", { ago }) : ""}</span>
            )}
            <a href={pageUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: c.link }}>
              {t("poweredBy")} <ExternalLink size={11} aria-hidden />
            </a>
          </div>
        </>
      )}
    </div>
  );
}
