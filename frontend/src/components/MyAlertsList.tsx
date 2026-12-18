"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BellRing } from "lucide-react";
import { deleteAlert, getAlertConfig, getCrossings, getMyAlerts } from "@/lib/api";
import type { WaitAlert } from "@/lib/alerts";
import { currentSubscription, pushSupport } from "@/lib/webpush";

/** Settings: every wait alert set in this browser, with a way to remove each. Hidden when push is off. */
export default function MyAlertsList({ groupLabelClass, cardStyle }: { groupLabelClass: string; cardStyle: React.CSSProperties }) {
  const t = useTranslations("alerts");
  const tl = useTranslations("lanes.full");
  const [enabled, setEnabled] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<WaitAlert[]>([]);
  const [names, setNames] = useState<Map<number, string>>(new Map());

  useEffect(() => {
    if (pushSupport() !== "ok") return;
    getAlertConfig()
      .then((c) => setEnabled(!!c.webPushPublicKey))
      .catch(() => undefined);
    currentSubscription().then((s) => s && setEndpoint(s.endpoint));
  }, []);

  useEffect(() => {
    if (!endpoint) return;
    getMyAlerts(endpoint).then(setAlerts).catch(() => undefined);
    getCrossings()
      .then((cs) => setNames(new Map(cs.map((c) => [c.id, c.name]))))
      .catch(() => undefined);
  }, [endpoint]);

  if (!enabled) return null;

  const remove = async (id: number) => {
    if (!endpoint) return;
    await deleteAlert(id, endpoint).catch(() => undefined);
    setAlerts(await getMyAlerts(endpoint).catch(() => alerts));
  };

  return (
    <div data-testid="my-alerts">
      <p className={groupLabelClass} style={{ letterSpacing: 1.2 }}>
        {t("settingsGroup")}
      </p>
      <div style={cardStyle}>
        <div style={{ padding: "13px 18px" }} className="flex flex-col gap-2.5">
          <p className="text-sm text-[#94A3B8] flex items-center gap-2.5">
            <BellRing size={16} className="text-[#475569]" aria-hidden /> {t("settingsTitle")}
          </p>
          {alerts.length === 0 ? (
            <p className="text-xs text-[#475569]">{t("noneBrowser")}</p>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className="flex items-center gap-3" data-testid={`my-alert-${a.id}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-[#F1F5F9] truncate">{names.get(a.crossingId) ?? `#${a.crossingId}`}</p>
                  <p className="text-xs text-[#94A3B8]">
                    {t("active", { lane: tl(a.laneType), n: a.thresholdMinutes })} · {a.repeat ? t("activeRepeat") : t("activeOnce")}
                  </p>
                </div>
                <button onClick={() => remove(a.id)} className="text-xs font-bold text-[#60A5FA] hover:underline">
                  {t("remove")}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
