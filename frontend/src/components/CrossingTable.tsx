"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowUp } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useNow } from "@/lib/useNow";
import { type CrossingSummary, getWaitStatus, STATUS_COLORS } from "@/lib/types";

const LANES = ["standard_vehicle", "sentri", "ready_lane", "pedestrian", "pedestrian_ready", "commercial"] as const;

export interface TableRow {
  crossing: CrossingSummary;
  distance?: string;
}

/** Every crossing on one screen: a column per lane, sortable by any lane's wait. */
export default function CrossingTable({ rows }: { rows: TableRow[] }) {
  const t = useTranslations("table");
  const tc = useTranslations("common");
  const now = useNow();
  const tl = useTranslations("lanes.short");
  const [sortLane, setSortLane] = useState<string | null>(null);

  // Only lanes that at least one listed crossing reports
  const lanes = useMemo(
    () => LANES.filter((code) => rows.some((r) => r.crossing.lanes.some((l) => l.laneType === code && (l.waitMinutes !== null || l.isClosed)))),
    [rows]
  );

  const sorted = useMemo(() => {
    if (!sortLane) return rows;
    const key = (r: TableRow) => {
      const l = r.crossing.lanes.find((x) => x.laneType === sortLane);
      return l && !l.isClosed && l.waitMinutes !== null ? l.waitMinutes : Number.POSITIVE_INFINITY;
    };
    return [...rows].sort((a, b) => key(a) - key(b)); // stable: ties keep the incoming order
  }, [rows, sortLane]);

  const showDistance = rows.some((r) => r.distance);

  return (
    <div className="relative mt-4 mb-[18px]">
    <div
      className="overflow-x-auto"
      style={{ background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14 }}
      data-testid="crossing-table"
    >
      <table className="w-full text-[13px] border-collapse">
        <thead>
          <tr className="text-[11px] uppercase text-[#8A9AB2]" style={{ letterSpacing: 0.6 }}>
            <th className="text-left font-bold px-3 py-2.5 sticky left-0 bg-[#0C1B30] z-10">
              <button type="button" onClick={() => setSortLane(null)} className="uppercase font-bold" aria-pressed={sortLane === null}>
                {t("crossing")}
              </button>
            </th>
            {showDistance && <th className="text-right font-bold px-2 py-2.5 whitespace-nowrap">{t("distance")}</th>}
            {lanes.map((code) => (
              <th key={code} className="text-right font-bold px-2 py-2.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setSortLane(sortLane === code ? null : code)}
                  aria-pressed={sortLane === code}
                  title={t("sortBy", { lane: tl(code) })}
                  data-sort={code}
                  className="inline-flex items-center gap-0.5 uppercase font-bold"
                  style={{ color: sortLane === code ? "#F1F5F9" : undefined }}
                >
                  {tl(code)}
                  {sortLane === code && <ArrowUp size={10} aria-hidden />}
                </button>
              </th>
            ))}
            <th className="hidden sm:table-cell text-right font-bold px-3 py-2.5 whitespace-nowrap">{t("updated")}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ crossing: c, distance }) => (
            <tr key={c.id} className="border-t border-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.02)]" data-row={c.id}>
              <td className="px-3 py-2.5 sticky left-0 bg-[#0C1B30] z-10 min-w-[130px] max-w-[150px] sm:max-w-[240px]">
                <Link href={`/crossing/${c.id}`} className="block text-[#F1F5F9] font-semibold leading-snug line-clamp-2 hover:underline">
                  {c.name}
                </Link>
                <span className="block text-[11px] text-[#8A9AB2] truncate">
                  {c.cityMx} → {c.cityUs}
                  {c.openNow === false && <span className="ml-1 font-bold uppercase text-[#94A3B8]">· {tc("closedNow")}</span>}
                </span>
              </td>
              {showDistance && <td className="px-2 py-2 text-right text-[#94A3B8] whitespace-nowrap">{distance}</td>}
              {lanes.map((code) => {
                const l = c.lanes.find((x) => x.laneType === code);
                if (!l || (l.waitMinutes === null && !l.isClosed)) {
                  return <td key={code} className="px-2 py-2 text-right text-[#7B8BA3]">—</td>;
                }
                const status = getWaitStatus(l.waitMinutes, l.isClosed);
                return (
                  <td key={code} className="px-2 py-2 text-right whitespace-nowrap tabular-nums">
                    <span className="inline-flex items-center gap-1.5 justify-end">
                      <span aria-hidden style={{ width: 6, height: 6, borderRadius: 3, background: STATUS_COLORS[status] }} />
                      <span className={l.isClosed ? "text-[#8A9AB2]" : "text-[#CBD5E1] font-semibold"}>
                        {l.isClosed ? tc("closed") : `${l.waitMinutes}m`}
                      </span>
                    </span>
                  </td>
                );
              })}
              <td className="hidden sm:table-cell px-3 py-2 text-right text-[11px] text-[#8A9AB2] whitespace-nowrap">{timeAgo(c.lastUpdated, tc, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {/* Phones: a fade at the right edge says the table scrolls sideways */}
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-px right-px w-8 sm:hidden"
      style={{ background: "linear-gradient(to right, rgba(12,27,48,0), #0C1B30)", borderTopRightRadius: 13, borderBottomRightRadius: 13 }}
    />
    </div>
  );
}

function timeAgo(iso: string | null, tc: ReturnType<typeof useTranslations>, now: number | null): string {
  if (!iso) return "—";
  if (now === null) return "";
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return tc("justNow");
  if (mins < 60) return tc("minsAgo", { mins });
  return tc("hoursAgo", { hrs: Math.floor(mins / 60) });
}
