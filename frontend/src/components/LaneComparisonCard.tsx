"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { getLaneComparison } from "@/lib/api";
import { formatShare, liveSaving, type LaneComparisonResponse } from "@/lib/laneCompare";
import type { LaneWaitTime } from "@/lib/types";

interface Props {
  crossingId: number;
  lanes: LaneWaitTime[];
}

/** Do SENTRI / Ready Lane / Ped Ready actually beat the regular lane here? Hidden when there's no data. */
export default function LaneComparisonCard({ crossingId, lanes }: Props) {
  const t = useTranslations("laneCompare");
  const tl = useTranslations("lanes");
  const [data, setData] = useState<LaneComparisonResponse | null>(null);

  useEffect(() => {
    let live = true;
    getLaneComparison(crossingId)
      .then((d) => live && setData(d))
      .catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [crossingId]);

  if (!data || data.pairs.length === 0) return null;

  return (
    <section
      className="mb-3"
      data-testid="lane-comparison"
      style={{ background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" }}
    >
      <p className="text-[11px] text-[#7B8BA3] uppercase font-bold mb-3" style={{ letterSpacing: 0.8 }}>
        {t("title")}
      </p>
      <div className="flex flex-col gap-3">
        {data.pairs.map((p) => {
          const fast = tl(`full.${p.fastLane}`);
          const base = tl(`full.${p.baseLane}`);
          const now = liveSaving(lanes, p);
          const saved = Math.round(p.medianSavedMinutes);
          return (
            <div key={p.fastLane} data-pair={p.fastLane} className="pb-3 border-b border-[rgba(255,255,255,0.04)] last:border-b-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[14px] font-semibold text-[#F1F5F9]">{t("pair", { fast, base })}</p>
                {/* The live difference is the most useful number, so it gets the badge */}
                {now !== null && (
                  <span
                    className="shrink-0 inline-flex items-center gap-1 text-[13px] font-semibold rounded-md px-2 py-0.5 text-right"
                    style={
                      now > 0
                        ? { color: "oklch(72% 0.14 148)", background: "rgba(98,197,148,0.12)" }
                        : now < 0
                          ? { color: "oklch(78% 0.14 68)", background: "rgba(212,168,71,0.12)" }
                          : { color: "#CBD5E1", background: "rgba(255,255,255,0.06)" }
                    }
                    data-flip={now < 0 || undefined}
                  >
                    {now < 0 && <AlertTriangle size={12} aria-hidden />}
                    {now > 0 ? t("nowFaster", { mins: now }) : now < 0 ? t("nowSlower", { mins: -now, base }) : t("nowSame")}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#94A3B8] mt-1">
                {saved > 0 ? t("saves", { mins: saved }) : t("noSaving")}
                {" · "}
                {p.slowerShare > 0
                  ? t("slower", { base, pct: formatShare(p.slowerShare) })
                  : t("neverSlower", { base, days: data.days })}
              </p>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-[#7B8BA3] mt-3">{t("footnote", { days: data.days })}</p>
    </section>
  );
}
