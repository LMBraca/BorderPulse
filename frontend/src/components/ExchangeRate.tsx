"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";

const CACHE_KEY = "bp_exchange_rate";
const CACHE_TTL = 60 * 60 * 1000;

function getCached(): { rate: number; prevRate: number | null } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.ts > CACHE_TTL) return null;
    return { rate: parsed.rate, prevRate: parsed.prevRate ?? null };
  } catch {
    return null;
  }
}

function setCache(rate: number, prevRate: number | null) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ rate, prevRate, ts: Date.now() })
    );
  } catch {}
}

export default function ExchangeRate() {
  const t = useTranslations("exchange");
  const [rate, setRate] = useState<number | null>(null);
  const [prevRate, setPrevRate] = useState<number | null>(null);

  useEffect(() => {
    const cached = getCached();
    if (cached) {
      setRate(cached.rate);
      setPrevRate(cached.prevRate);
      return;
    }

    const today = new Date();
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    fetch(
      `https://api.frankfurter.dev/v1/${fmt(weekAgo)}..${fmt(today)}?from=USD&to=MXN`
    )
      .then((r) => r.json())
      .then((data) => {
        if (data.rates) {
          const entries = Object.entries(data.rates) as [string, any][];
          const latest = entries[entries.length - 1]?.[1]?.MXN ?? null;
          const prev = entries.length >= 2 ? entries[entries.length - 2]?.[1]?.MXN : null;
          if (latest) {
            setRate(latest);
            setPrevRate(prev);
            setCache(latest, prev);
          }
        }
      })
      .catch(() => {});
  }, []);

  if (rate === null) return null;

  const change = prevRate ? rate - prevRate : null;
  const isUp = change !== null && change > 0;

  return (
    <div>
      {/* "19.99 MXN per 1 US dollar": a rate, not a price; the change is neutral since up is good for some and bad for others */}
      <p className="font-display font-bold text-[22px] text-white leading-tight tabular-nums">
        {rate.toFixed(2)} <span className="text-[13px] font-medium text-[#94A3B8]">MXN</span>
      </p>
      <p className="text-[12px] text-[#8A9AB2] mt-0.5">{t("perUsd")}</p>
      {change !== null && Math.abs(change) >= 0.005 && (
        <p className="text-[12px] text-[#94A3B8] mt-1 tabular-nums">
          {isUp ? "▲" : "▼"} {Math.abs(change).toFixed(2)} {t("today")}
        </p>
      )}
    </div>
  );
}
