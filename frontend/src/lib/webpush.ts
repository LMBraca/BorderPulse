/** Browser side of wait alerts: service worker + Web Push subscription. */

export type PushSupport = "ok" | "ios-needs-install" | "unsupported";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  // iPhone/iPad Safari only offers Web Push to sites added to the Home Screen (iOS 16.4+)
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios-needs-install" : "unsupported";
}

function keyToBytes(base64url: string): Uint8Array {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const av = new Uint8Array(a);
  return av.every((x, i) => x === b[i]);
}

/** This browser's existing subscription, without prompting. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

export type SubscribeResult =
  | { status: "granted"; subscription: PushSubscriptionJSON & { endpoint: string } }
  | { status: "denied" | "unsupported" | "error" };

/** Ask for permission (must run inside a click handler) and subscribe this browser for pushes. */
export async function subscribeToPush(publicKey: string): Promise<SubscribeResult> {
  if (pushSupport() !== "ok") return { status: "unsupported" };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { status: "denied" };
    const key = keyToBytes(publicKey);
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    // A subscription tied to another server key can't receive our pushes
    if (sub && !sameKey(sub.options.applicationServerKey, key)) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource });
    const json = sub.toJSON();
    return { status: "granted", subscription: { ...json, endpoint: sub.endpoint } };
  } catch {
    return { status: "error" };
  }
}
