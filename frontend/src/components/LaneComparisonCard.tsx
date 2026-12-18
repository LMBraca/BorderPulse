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
      <p className="text-[10px] text-[#334155] uppercase font-bold mb-3" style={{ letterSpacing: 0.8 }}>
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
              <p className="text-[13px] font-semibold text-[#F1F5F9] mb-1">{t("pair", { fast, base })}</p>
              <p className="text-[12px] text-[#94A3B8]">{saved > 0 ? t("saves", { mins: saved }) : t("noSaving")}</p>
              <p className="text-[12px] text-[#94A3B8]">
                {p.slowerShare > 0
                  ? t("slower", { base, pct: formatShare(p.slowerShare) })
                  : t("neverSlower", { base, days: data.days })}
              </p>
              {now !== null && (
                <p
                  className="text-[12px] mt-1 flex items-center gap-1.5"
                  style={{ color: now < 0 ? "oklch(78% 0.14 68)" : "#64748B", fontWeight: now < 0 ? 600 : 400 }}
                  data-flip={now < 0 || undefined}
                >
                  {now < 0 && <AlertTriangle size={12} aria-hidden />}
                  {now > 0 ? t("nowFaster", { mins: now }) : now < 0 ? t("nowSlower", { mins: -now, base }) : t("nowSame")}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[10px] text-[#334155] mt-3">{t("footnote", { days: data.days })}</p>
    </section>
  );
}
