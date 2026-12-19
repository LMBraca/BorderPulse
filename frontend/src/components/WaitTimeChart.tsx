"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { useLocale, useTranslations } from "next-intl";
import { formatHourLabel } from "@/lib/weekly";
import type { HourlyPrediction, BestTimeSuggestion } from "@/lib/types";
import { getCurrentHourInTimezone } from "@/lib/timezone";

interface WaitTimeChartProps {
  recentHistory: { observedAt: string; laneTypeId: number; waitMinutes: number | null }[];
  predictions: HourlyPrediction[];
  bestTime: BestTimeSuggestion | null;
  laneTypeId?: number;
  timezone: string;
}

interface ChartPoint {
  time: number;
  label: string;
  actual: number | null;
  predicted: number | null;
  p25: number | null;
  p75: number | null;
  confidence?: string;
}

function formatTime(ts: number, locale: string): string {
  const d = new Date(ts);
  if (d.getMinutes() === 0) return formatHourLabel(d.getHours(), locale);
  return locale.startsWith("es")
    ? d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })
    : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

/** Round-hour ticks across [min, max], about five of them. */
function hourTicks(min: number, max: number): number[] {
  const H = 3600_000;
  const spanH = (max - min) / H;
  const step = [1, 2, 3, 4, 6].find((s) => spanH / s <= 6) ?? 6;
  const first = new Date(min);
  first.setMinutes(0, 0, 0);
  let t = first.getTime() < min ? first.getTime() + H : first.getTime();
  while (new Date(t).getHours() % step !== 0) t += H;
  const ticks: number[] = [];
  for (; t <= max; t += step * H) ticks.push(t);
  return ticks;
}


import { niceScale } from "@/lib/chartScale";
import { pickInsight } from "@/lib/insight";

function ChartTooltip({ active, payload, t }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload as ChartPoint | undefined;
  if (!data) return null;

  const wait = data.actual ?? data.predicted;
  if (wait === null) return null;

  const isPrediction = data.actual === null;

  return (
    <div className="rounded-lg px-3 py-2 text-sm bg-navy-800 border border-subtle shadow-lg">
      <div className="font-display font-semibold text-white">
        {data.label}: {isPrediction ? "~" : ""}{Math.round(wait)} min
      </div>
      {isPrediction && data.p25 !== null && data.p75 !== null && (
        <div className="text-xs text-slate-400">
          {t("range", { min: data.p25, max: data.p75 })}
        </div>
      )}
      <div className="text-xs text-[#8A9AB2] mt-0.5">
        {isPrediction ? t("forecast") : t("actual")}
        {isPrediction && data.confidence && ` · ${
          data.confidence === "high" ? t("reliable") : data.confidence === "medium" ? t("moderate") : t("limitedData")
        }`}
      </div>
    </div>
  );
}

export default function WaitTimeChart({
  recentHistory,
  predictions,
  bestTime,
  laneTypeId,
  timezone,
}: WaitTimeChartProps) {
  const t = useTranslations("chart");
  const locale = useLocale();
  const formatHour = (hour: number) => formatHourLabel(hour, locale);
  const now = Date.now();
  const sixHoursAgo = now - 6 * 60 * 60 * 1000;
  const currentHour = getCurrentHourInTimezone(timezone);

  const actualPoints: ChartPoint[] = recentHistory
    .filter((d) => {
      if (d.waitMinutes === null) return false;
      if (new Date(d.observedAt).getTime() < sixHoursAgo) return false;
      if (laneTypeId !== undefined && d.laneTypeId !== laneTypeId) return false;
      return true;
    })
    .reverse()
    .map((d) => {
      const ts = new Date(d.observedAt).getTime();
      return {
        time: ts,
        label: formatTime(ts, locale),
        actual: d.waitMinutes!,
        predicted: null,
        p25: null,
        p75: null,
      };
    });

  const today = new Date();
  const hasActual = actualPoints.length > 0;
  const predictionPoints: ChartPoint[] = predictions
    .map((h) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h.hour, 0, 0);
      return {
        time: d.getTime(),
        label: formatHour(h.hour),
        actual: null,
        predicted: h.predictedWait,
        p25: h.p25Wait,
        p75: h.p75Wait,
        confidence: h.confidence,
      };
    })
    .filter((p) => (hasActual ? p.time > now : p.time >= now - 3600_000))
    .sort((a, b) => a.time - b.time);

  const bridgePoints: ChartPoint[] = [];
  if (hasActual && predictionPoints.length > 0) {
    const lastActual = actualPoints[actualPoints.length - 1];
    bridgePoints.push({
      time: now,
      label: t("now"),
      actual: lastActual.actual,
      predicted: lastActual.actual,
      p25: null,
      p75: null,
    });
  }

  const allPoints = [...actualPoints, ...bridgePoints, ...predictionPoints];

  if (allPoints.length < 2) {
    return (
      <div className="flex items-center justify-center h-48 text-[#8A9AB2] text-sm">
        {t("notEnoughData")}
      </div>
    );
  }

  const allWaits = allPoints.map((p) => p.actual ?? p.predicted ?? 0);
  const { lo: yLo, hi: yHi, ticks: yTicks } = niceScale(Math.min(...allWaits), Math.max(...allWaits));

  const nowLabel = bridgePoints.length > 0 ? t("now") : undefined;
  // A real time axis: gaps in the data keep their true width, and ticks fall on round hours
  const xMin = allPoints[0].time;
  const xMax = allPoints[allPoints.length - 1].time;
  const xTicks = hourTicks(xMin, xMax);

  return (
    <div>
      {bestTime && bestTime.bestHour != null && bestTime.bestWait != null && (() => {
        // Same rule as the app (lib/insight): a climbing forecast is called out before "steady"
        const insight = pickInsight({
          current: bestTime.currentWait ?? bestTime.bestWait!,
          bestWait: bestTime.bestWait!,
          bestHour: bestTime.bestHour!,
          currentHour,
          predictions,
        });
        const bestMessage =
          insight.kind === "rising"
            ? t("rising", { peak: insight.peak, time: formatHour(insight.hour) })
            : insight.kind === "later"
              ? t("bestLater", { time: formatHour(insight.hour), wait: insight.wait, savings: insight.savings, current: insight.current })
              : insight.kind === "now"
                ? t("bestNow")
                : t("bestStable");
        return (
          <div className="rounded-lg px-3 py-2.5 mb-3 bg-white/[0.03] border border-subtle overflow-hidden">
            <p className="text-sm text-slate-300 break-words">{bestMessage}</p>
            {bestTime.confidence === "low" && (
              <p className="text-xs text-[#8A9AB2] mt-1">{t("lowConfidenceNote")}</p>
            )}
          </div>
        );
      })()}

      <div className="h-44 sm:h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={allPoints} margin={{ top: 22, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#60A5FA" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#60A5FA" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="predictGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#CBD5E1" stopOpacity={0.16} />
                <stop offset="100%" stopColor="#94A3B8" stopOpacity={0} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={[xMin, xMax]}
              ticks={xTicks}
              tickFormatter={(v: number) => formatHour(new Date(v).getHours())}
              tick={{ fill: "#8A9AB2", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
            <YAxis
              domain={[yLo, yHi]}
              ticks={yTicks}
              allowDecimals={false}
              tick={{ fill: "#8A9AB2", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              unit="m"
            />
            <Tooltip content={<ChartTooltip t={t} />} />

            <Area
              dataKey="actual"
              stroke="#60A5FA"
              strokeWidth={2}
              fill="url(#actualGrad)"
              type="monotone"
              dot={false}
              activeDot={{ r: 3, fill: "#60A5FA", strokeWidth: 0 }}
              connectNulls={false}
            />

            <Area
              dataKey="predicted"
              stroke="#CBD5E1"
              strokeWidth={2}
              strokeDasharray="5 4"
              fill="url(#predictGrad)"
              type="monotone"
              dot={false}
              activeDot={{ r: 3, fill: "#E2E8F0", strokeWidth: 0 }}
              connectNulls={false}
            />

            {nowLabel && (
              <ReferenceLine
                x={now}
                stroke="rgba(255,255,255,0.15)"
                strokeDasharray="3 3"
                label={{
                  value: t("now"),
                  position: "top",
                  fill: "#CBD5E1",
                  fontSize: 12,
                }}
              />
            )}

          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center gap-3 mt-2">
        <div className="flex items-center gap-1">
          <div className="w-3 h-0.5 bg-blue-400 rounded-full shrink-0" />
          <span className="text-[11px] text-[#8A9AB2]">{t("actual")}</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-0.5 bg-slate-400 rounded-full shrink-0" style={{ borderTop: "1px dashed #94A3B8" }} />
          <span className="text-[11px] text-[#8A9AB2]">{t("forecastLegend")}</span>
        </div>
      </div>
    </div>
  );
}
