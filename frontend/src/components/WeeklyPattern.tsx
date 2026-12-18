"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getHistory } from "@/lib/api";
import {
  type Cell,
  type HistoryResponse,
  WAIT_BIN_COLORS,
  WAIT_BIN_LABELS,
  binIndex,
  buildGrid,
  coverage,
  formatHourLabel,
  lightestHours,
  localDow,
} from "@/lib/weekly";

interface Props {
  crossingId: number;
  lane: string;
  laneLabel: string;
  timezone: string;
}

const CARD = { background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" };
const EMPTY_CELL = "rgba(255,255,255,0.03)";
const RING = "#F1F5F9";

/** Weekday × hour heatmap of typical waits, with each day's lightest daytime hour ringed. */
export default function WeeklyPattern({ crossingId, lane, laneLabel, timezone }: Props) {
  const t = useTranslations("weekly");
  const locale = useLocale();
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{ cell: Cell; x: number; y: number } | null>(null);

  useEffect(() => {
    let live = true;
    setHistory(null);
    setFailed(false);
    getHistory(crossingId, lane)
      .then((h) => live && setHistory(h))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [crossingId, lane]);

  const grid = useMemo(() => (history ? buildGrid(history.data) : null), [history]);
  const best = useMemo(() => (grid ? lightestHours(grid) : []), [grid]);
  const today = localDow(history?.timezone ?? timezone);
  const weeks = Math.round((history?.days ?? 56) / 7);

  if (failed) return null;

  const dayName = (dow: number) => t(`days.${dow}`);
  const describe = (c: Cell) =>
    c.median === null
      ? t("cellNoData", { day: dayName(c.dow), hour: formatHourLabel(c.hour, locale) })
      : t("cell", { day: dayName(c.dow), hour: formatHourLabel(c.hour, locale), mins: c.median });

  return (
    <section className="mb-3" style={CARD} data-testid="weekly-pattern">
      <p className="text-[10px] text-[#334155] uppercase font-bold mb-1" style={{ letterSpacing: 0.8 }}>
        {t("title")}
      </p>
      <p className="text-[11px] text-[#475569] mb-3">{t("subtitle", { lane: laneLabel, weeks })}</p>

      {!grid && <div className="skeleton h-[150px] rounded-lg" />}

      {grid && coverage(grid) < 0.5 && (
        <p className="text-[12px] text-[#64748B] py-6 text-center" data-testid="weekly-not-enough">
          {t("notEnough")}
        </p>
      )}

      {grid && coverage(grid) >= 0.5 && (
        <>
          {/* Grid */}
          <div className="relative" onPointerLeave={() => setHover(null)}>
            <div
              role="img"
              aria-label={t("gridLabel")}
              className="grid"
              style={{ gridTemplateColumns: "30px repeat(24, minmax(0, 1fr))", gap: 2 }}
            >
              {grid.map((row, r) => (
                <div key={row[0].dow} className="contents">
                  <span
                    className="text-[10px] self-center"
                    style={{ color: row[0].dow === today ? "#F1F5F9" : "#475569", fontWeight: row[0].dow === today ? 700 : 400 }}
                  >
                    {dayName(row[0].dow)}
                  </span>
                  {row.map((c) => {
                    const isBest = best[r] !== null && best[r]!.hour === c.hour;
                    return (
                      <div
                        key={c.hour}
                        data-cell={`${c.dow}-${c.hour}`}
                        data-best={isBest || undefined}
                        onPointerEnter={(e) => {
                          const box = (e.currentTarget.offsetParent as HTMLElement | null)?.getBoundingClientRect();
                          const me = e.currentTarget.getBoundingClientRect();
                          if (!box) return;
                          const x = Math.min(Math.max(me.left - box.left + me.width / 2, 80), box.width - 80);
                          setHover({ cell: c, x, y: me.top - box.top });
                        }}
                        style={{
                          height: 16,
                          borderRadius: 3,
                          background: c.median === null ? EMPTY_CELL : WAIT_BIN_COLORS[binIndex(c.median)],
                          boxShadow: isBest ? `0 0 0 2px ${RING}` : undefined,
                          position: "relative",
                          zIndex: isBest ? 1 : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              ))}

              {/* Hour axis */}
              <span />
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="text-[9px] text-[#334155] text-center whitespace-nowrap overflow-visible">
                  {h % 6 === 0 ? (locale.startsWith("es") ? h : formatHourLabel(h, locale).replace(" ", "").toLowerCase().replace("m", "")) : ""}
                </span>
              ))}
            </div>

            {hover && (
              <div
                role="tooltip"
                className="absolute pointer-events-none text-[11px] text-[#F1F5F9] whitespace-nowrap"
                style={{
                  left: hover.x,
                  top: hover.y - 8,
                  transform: "translate(-50%, -100%)",
                  background: "#122855",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 8,
                  padding: "4px 8px",
                  zIndex: 5,
                }}
              >
                {describe(hover.cell)}
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 text-[10px] text-[#64748B]">
            <span className="flex items-center gap-1">
              {t("shorter")}
              {WAIT_BIN_COLORS.map((c, i) => (
                <span key={c} title={`${WAIT_BIN_LABELS[i]} ${t("minutes")}`} style={{ width: 14, height: 10, borderRadius: 2, background: c, display: "inline-block" }} />
              ))}
              {t("longer")}
              <span className="ml-1">({WAIT_BIN_LABELS[0]} … {WAIT_BIN_LABELS[WAIT_BIN_LABELS.length - 1]} {t("minutes")})</span>
            </span>
            <span className="flex items-center gap-1">
              <span style={{ width: 10, height: 10, borderRadius: 2, background: EMPTY_CELL, border: "1px solid rgba(255,255,255,0.08)", display: "inline-block" }} />
              {t("noData")}
            </span>
          </div>

          {/* Lightest hour per day: the text version of the rings */}
          <p className="text-[10px] text-[#334155] uppercase font-bold mt-4 mb-2 flex items-center gap-1.5" style={{ letterSpacing: 0.8 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, boxShadow: `0 0 0 2px ${RING}`, display: "inline-block" }} />
            {t("lightest")}
          </p>
          <div className="grid grid-cols-7 gap-1" data-testid="lightest-hours">
            {grid.map((row, r) => {
              const b = best[r];
              const isToday = row[0].dow === today;
              return (
                <div
                  key={row[0].dow}
                  className="text-center rounded-lg py-1.5"
                  style={{ background: isToday ? "rgba(255,255,255,0.06)" : "transparent" }}
                >
                  <div className="text-[10px]" style={{ color: isToday ? "#F1F5F9" : "#475569", fontWeight: isToday ? 700 : 400 }}>
                    {isToday ? t("today") : dayName(row[0].dow)}
                  </div>
                  <div className="text-[11px] text-[#CBD5E1] font-semibold">{b ? formatHourLabel(b.hour, locale) : "—"}</div>
                  <div className="text-[10px] text-[#64748B]">{b ? `~${b.median} ${t("minutes")}` : ""}</div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
