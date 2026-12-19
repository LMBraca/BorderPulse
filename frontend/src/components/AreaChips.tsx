"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

interface Props {
  areas: string[];
  selected: string | null;
  onSelect: (area: string | null) => void;
}

/** Horizontally scrolling filter chips: "All areas" plus one chip per metro area. */
export default function AreaChips({ areas, selected, onSelect }: Props) {
  const t = useTranslations("home");
  const ta = useTranslations("areas");
  const row = useRef<HTMLDivElement>(null);

  // Keep the selected chip visible, e.g. when the page opens on ?area=
  useEffect(() => {
    const center = () => {
      const box = row.current;
      const el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!el || !box) return;
      const e = el.getBoundingClientRect();
      const r = box.getBoundingClientRect();
      box.scrollLeft += e.left - r.left - (r.width - e.width) / 2;
    };
    center();
    // Web fonts can widen the chips after first paint; recenter once they load
    document.fonts?.ready.then(center);
  }, [selected, areas.length]);

  if (areas.length === 0) return null;

  const chip = (key: string, label: string, active: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-area={key}
      className="shrink-0 text-[13px] font-medium transition-colors whitespace-nowrap"
      style={{
        padding: "8px 14px",
        borderRadius: 999,
        border: `1px solid ${active ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.07)"}`,
        background: active ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.03)",
        color: active ? "#F1F5F9" : "#94A3B8",
      }}
    >
      {label}
    </button>
  );

  return (
    <div
      ref={row}
      className="flex gap-1.5 overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0 lg:flex-wrap"
      style={{ scrollbarWidth: "none" }}
      role="toolbar"
      aria-label={t("allAreas")}
    >
      {chip("all", t("allAreas"), selected === null, () => onSelect(null))}
      {areas.map((a) => chip(a, ta.has(a) ? ta(a) : a, selected === a, () => onSelect(selected === a ? null : a)))}
    </div>
  );
}
