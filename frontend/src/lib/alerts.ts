/** Wait alerts: "notify me when this crossing's lane drops to N minutes or less". */

export interface WaitAlert {
  id: number;
  crossingId: number;
  laneType: string;
  thresholdMinutes: number;
  repeat: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface AlertConfig {
  /** null when the server has no Web Push keys (web alerts off) */
  webPushPublicKey: string | null;
  maxPerDevice: number;
}

export interface AlertCreate {
  channel: "expo" | "webpush";
  token?: string;
  subscription?: unknown;
  crossingId: number;
  laneType: string;
  thresholdMinutes: number;
  repeat: boolean;
  locale: "en" | "es";
}

export const ALERT_THRESHOLDS = [15, 20, 30, 45, 60] as const;

/** Pre-select the largest threshold below the current wait, so the alert means "tell me when it gets better". */
export function defaultThreshold(currentWait: number | null | undefined): number {
  if (currentWait == null) return 30;
  const below = ALERT_THRESHOLDS.filter((t) => t < currentWait);
  return below.length ? below[below.length - 1] : ALERT_THRESHOLDS[0];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
