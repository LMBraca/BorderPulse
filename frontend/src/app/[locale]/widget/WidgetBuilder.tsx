"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { EMBED_WIDTH, embedHeight, embedLanes, type EmbedTheme } from "@/lib/embed";
import { getCrossing, getCrossings } from "@/lib/api";
import { SITE_NAME } from "@/lib/site";
import type { CrossingSummary, LaneWaitTime } from "@/lib/types";

const card = { background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" };
const label = "block text-[11px] font-bold text-[#8A9AB2] uppercase mb-1.5";
const control = "w-full px-3 py-2 rounded-lg text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]";
const controlStyle = { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)" };

/** Pick a crossing, language and theme; preview the widget and copy its embed code. */
export default function WidgetBuilder({ crossings: initial, siteUrl }: { crossings: CrossingSummary[]; siteUrl: string }) {
  const t = useTranslations("widget");
  const locale = useLocale();
  const [crossings, setCrossings] = useState(initial);
  // The server couldn't load the list: fetch it here so the picker isn't left empty
  useEffect(() => {
    if (initial.length === 0) getCrossings().then(setCrossings).catch(() => undefined);
  }, [initial]);
  const sorted = useMemo(() => [...crossings].sort((a, b) => a.name.localeCompare(b.name)), [crossings]);
  const [crossingId, setCrossingId] = useState<number>(sorted.find((c) => c.id === 1)?.id ?? sorted[0]?.id ?? 1);
  const [lang, setLang] = useState<"en" | "es">(locale === "es" ? "es" : "en");
  const [theme, setTheme] = useState<EmbedTheme>("dark");
  const [copied, setCopied] = useState(false);

  // Deep link from a crossing page: /widget?crossing=20
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("crossing"));
    if (id && crossings.some((c) => c.id === id)) setCrossingId(id);
  }, [crossings]);

  // Same data the widget renders (the detail view), so the rows and the height agree
  const crossing = crossings.find((c) => c.id === crossingId);
  const [detailLanes, setDetailLanes] = useState<LaneWaitTime[] | null>(null);
  useEffect(() => {
    let live = true;
    setDetailLanes(null);
    getCrossing(crossingId)
      .then((d) => live && setDetailLanes(d.lanes))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [crossingId]);
  const rows = embedLanes(detailLanes ?? crossing?.lanes ?? []);
  const height = embedHeight(rows.length);
  const query = `lang=${lang}&theme=${theme}&lanes=${rows.join(",")}`;
  const title = t("iframeTitle", { name: crossing?.name ?? SITE_NAME });
  const code = `<iframe src="${siteUrl}/embed/${crossingId}?${query}" title="${title.replace(/"/g, "&quot;")}" width="${EMBED_WIDTH}" height="${height}" style="border:0;border-radius:14px;max-width:100%" loading="lazy"></iframe>`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-dvh pb-[110px] lg:pb-10">
      <main className="px-4 lg:px-7 pt-5">
        <div className="max-w-[900px] mx-auto">
          <h1 className="font-display font-bold text-[22px] text-[#F1F5F9]" style={{ letterSpacing: -0.5 }}>{t("heading")}</h1>
          <p className="text-[13px] text-[#94A3B8] mt-1.5 max-w-[640px]">{t("intro")}</p>

          <div className="grid gap-4 mt-5 lg:grid-cols-[1fr_auto] items-start">
            <section style={card} className="flex flex-col gap-3">
              <div>
                <label htmlFor="w-crossing" className={label} style={{ letterSpacing: 1 }}>{t("crossing")}</label>
                <select id="w-crossing" data-testid="w-crossing" value={crossingId} onChange={(e) => setCrossingId(Number(e.target.value))} className={control} style={controlStyle}>
                  {sorted.map((c) => (
                    <option key={c.id} value={c.id} className="bg-navy-800">{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="w-lang" className={label} style={{ letterSpacing: 1 }}>{t("language")}</label>
                  <select id="w-lang" data-testid="w-lang" value={lang} onChange={(e) => setLang(e.target.value as "en" | "es")} className={control} style={controlStyle}>
                    <option value="en" className="bg-navy-800">English</option>
                    <option value="es" className="bg-navy-800">Español</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="w-theme" className={label} style={{ letterSpacing: 1 }}>{t("theme")}</label>
                  <select id="w-theme" data-testid="w-theme" value={theme} onChange={(e) => setTheme(e.target.value as EmbedTheme)} className={control} style={controlStyle}>
                    <option value="dark" className="bg-navy-800">{t("dark")}</option>
                    <option value="light" className="bg-navy-800">{t("light")}</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="w-code" className={label} style={{ letterSpacing: 1 }}>{t("code")}</label>
                <textarea
                  id="w-code"
                  data-testid="w-code"
                  readOnly
                  value={code}
                  rows={2}
                  wrap="off"
                  onFocus={(e) => e.currentTarget.select()}
                  className={`${control} font-mono text-[12px] resize-none overflow-x-auto`}
                  style={controlStyle}
                />
                <div className="flex items-center justify-between mt-2 gap-3">
                  <p className="text-[12px] text-[#8A9AB2]">{t("free")}</p>
                  <button
                    onClick={copy}
                    data-testid="w-copy"
                    className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-semibold text-[#0A1628] bg-[#F1F5F9] hover:bg-white"
                  >
                    {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
                    {copied ? t("copied") : t("copy")}
                  </button>
                </div>
                <p className="sr-only" aria-live="polite">{copied ? t("copied") : ""}</p>
              </div>
            </section>

            <section>
              <p className={label} style={{ letterSpacing: 1 }}>{t("preview")}</p>
              <iframe
                key={`${crossingId}-${query}`}
                data-testid="w-preview"
                src={`/embed/${crossingId}?${query}`}
                title={title}
                width={EMBED_WIDTH}
                height={height}
                style={{ border: 0, borderRadius: 14, maxWidth: "100%", background: theme === "light" ? "#FFFFFF" : "#0C1B30" }}
              />
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
