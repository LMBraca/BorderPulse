"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { savedMinutes } from "@/lib/types";
import type { SavedCopy } from "@/lib/types";
import { useNow } from "@/lib/useNow";

/** Says that the wait times on screen are a saved copy and how old it is. Shown until the browser gets live data. */
export default function SavedNotice({ saved }: { saved: SavedCopy }) {
  const t = useTranslations("common");
  const now = useNow();
  return (
    <div role="status" data-testid="saved-notice" className="bg-yellow-400/10 border-b border-yellow-400/20 px-4 lg:px-8 py-2.5">
      <div className="max-w-5xl mx-auto flex items-center gap-2">
        <AlertTriangle size={14} className="text-yellow-400 shrink-0" aria-hidden />
        <p className="text-xs text-yellow-400/90">{t("savedCopy", { mins: savedMinutes(saved, now) })}</p>
      </div>
    </div>
  );
}
