"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell, BellRing } from "lucide-react";
import { createAlert, deleteAlert, getAlertConfig, getMyAlerts } from "@/lib/api";
import { ALERT_THRESHOLDS, ApiError, defaultThreshold, type AlertConfig, type WaitAlert } from "@/lib/alerts";
import { currentSubscription, pushSupport, subscribeToPush, type PushSupport } from "@/lib/webpush";

interface Props {
  crossingId: number;
  lane: string;
  laneLabel: string;
  currentWait: number | null;
}

type Status = "idle" | "saving" | "saved" | "denied" | "unsupported" | "error" | "limit";

const card = { background: "#0C1B30", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: "14px 16px" };

/** "Notify me when this lane drops to N minutes or less" (Web Push). Hidden when the server has no push keys. */
export default function AlertPanel({ crossingId, lane, laneLabel, currentWait }: Props) {
  const t = useTranslations("alerts");
  const locale = useLocale();
  const [config, setConfig] = useState<AlertConfig | null>(null);
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<WaitAlert[]>([]);
  const [threshold, setThreshold] = useState(() => defaultThreshold(currentWait));
  const [repeat, setRepeat] = useState(false);
  const [status, setStatus] = useState<Status>("idle");

  const existing = alerts.find((a) => a.crossingId === crossingId && a.laneType === lane);

  useEffect(() => {
    setSupport(pushSupport());
    getAlertConfig().then(setConfig).catch(() => setConfig(null));
    currentSubscription().then((s) => s && setEndpoint(s.endpoint));
  }, []);

  useEffect(() => {
    if (!endpoint) return;
    getMyAlerts(endpoint).then(setAlerts).catch(() => undefined);
  }, [endpoint]);

  // Switching lanes (or the saved alert loading) shows that lane's alert in the editor
  useEffect(() => {
    setThreshold(existing?.thresholdMinutes ?? defaultThreshold(currentWait));
    setRepeat(existing?.repeat ?? false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lane, existing?.id]);

  useEffect(() => setStatus("idle"), [lane]);

  if (!config?.webPushPublicKey || support === null) return null;

  const save = async () => {
    setStatus("saving");
    const res = await subscribeToPush(config.webPushPublicKey!);
    if (res.status !== "granted") {
      setStatus(res.status);
      return;
    }
    try {
      await createAlert({
        channel: "webpush",
        subscription: res.subscription,
        crossingId,
        laneType: lane,
        thresholdMinutes: threshold,
        repeat,
        locale: locale === "es" ? "es" : "en",
      });
      setEndpoint(res.subscription.endpoint);
      setAlerts(await getMyAlerts(res.subscription.endpoint));
      setStatus("saved");
    } catch (e) {
      setStatus(e instanceof ApiError && e.status === 409 ? "limit" : "error");
    }
  };

  const remove = async () => {
    if (!existing || !endpoint) return;
    try {
      await deleteAlert(existing.id, endpoint);
      setAlerts(await getMyAlerts(endpoint));
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  const alreadyUnder = currentWait != null && currentWait <= threshold;
  const changed = !existing || existing.thresholdMinutes !== threshold || existing.repeat !== repeat;

  return (
    <section className="mb-3 flex flex-col gap-2.5" data-testid="alert-card" style={card}>
      <p className="text-[10px] text-[#334155] uppercase font-bold flex items-center gap-1.5" style={{ letterSpacing: 0.8 }}>
        {existing ? <BellRing size={12} className="text-[#60A5FA]" aria-hidden /> : <Bell size={12} aria-hidden />}
        {t("title")}
      </p>

      {support !== "ok" ? (
        <p className="text-[12px] text-[#94A3B8]" data-testid="alert-unsupported">
          {support === "ios-needs-install" ? t("iosInstall") : t("unsupportedBrowser")}
        </p>
      ) : (
        <>
          {existing && (
            <div
              className="flex items-center justify-between gap-3 rounded-[10px] px-2.5 py-2"
              style={{ background: "rgba(59,130,246,0.10)" }}
              data-testid="alert-active"
            >
              <span className="text-[12px] font-medium text-[#F1F5F9]">
                {t("active", { lane: laneLabel, n: existing.thresholdMinutes })} · {existing.repeat ? t("activeRepeat") : t("activeOnce")}
              </span>
              <button onClick={remove} className="text-[12px] font-bold text-[#60A5FA] hover:underline" data-testid="alert-remove">
                {t("remove")}
              </button>
            </div>
          )}

          <p className="text-[13px] text-[#94A3B8]" id={`alert-prompt-${crossingId}`}>{t("prompt", { lane: laneLabel })}</p>
          <div className="flex gap-1.5" role="radiogroup" aria-labelledby={`alert-prompt-${crossingId}`}>
            {ALERT_THRESHOLDS.map((n) => {
              const active = n === threshold;
              return (
                <button
                  key={n}
                  role="radio"
                  aria-checked={active}
                  data-testid={`alert-threshold-${n}`}
                  onClick={() => {
                    setThreshold(n);
                    if (status !== "saving") setStatus("idle");
                  }}
                  className="flex-1 py-1.5 rounded-full text-[12px] font-semibold transition-colors"
                  style={{
                    background: active ? "#3B82F6" : "#0A1628",
                    border: `1px solid ${active ? "#3B82F6" : "rgba(255,255,255,0.07)"}`,
                    color: active ? "#FFFFFF" : "#94A3B8",
                  }}
                >
                  {t("minutes", { n })}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <span className="flex-1">
              <span className="block text-[13px] font-semibold text-[#F1F5F9]" id={`alert-repeat-${crossingId}`}>{t("repeat")}</span>
              <span className="block text-[11px] text-[#64748B]">{repeat ? t("repeatOn") : t("repeatOff")}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={repeat}
              aria-labelledby={`alert-repeat-${crossingId}`}
              data-testid="alert-repeat"
              onClick={() => {
                setRepeat(!repeat);
                if (status !== "saving") setStatus("idle");
              }}
              className="relative h-6 w-10 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
              style={{ background: repeat ? "#3B82F6" : "#1E293B" }}
            >
              <span
                aria-hidden
                className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-[left]"
                style={{ left: repeat ? 18 : 2 }}
              />
            </button>
          </div>

          {alreadyUnder && (
            <p className="text-[11px] text-[#64748B]" data-testid="alert-already-under">
              {t("alreadyUnder", { wait: currentWait })}
            </p>
          )}

          <button
            onClick={save}
            disabled={status === "saving" || !changed}
            data-testid="alert-save"
            className="py-2.5 rounded-[10px] text-[13px] font-bold text-white transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            style={{ background: "#3B82F6" }}
          >
            {status === "saving" ? t("saving") : existing ? t("update") : t("set")}
          </button>

          <div aria-live="polite" data-testid="alert-status-region">
            {status === "saved" && <p className="text-[12px]" style={{ color: "oklch(72% 0.14 148)" }} data-testid="alert-status">{t("saved")}</p>}
            {status === "denied" && <p className="text-[12px] text-[#94A3B8]" data-testid="alert-status">{t("deniedBrowser")}</p>}
            {status === "unsupported" && <p className="text-[12px] text-[#94A3B8]" data-testid="alert-status">{t("unsupportedBrowser")}</p>}
            {status === "error" && <p className="text-[12px] text-[#94A3B8]" data-testid="alert-status">{t("error")}</p>}
            {status === "limit" && <p className="text-[12px] text-[#94A3B8]" data-testid="alert-status">{t("limit", { max: config.maxPerDevice })}</p>}
          </div>
        </>
      )}
    </section>
  );
}
