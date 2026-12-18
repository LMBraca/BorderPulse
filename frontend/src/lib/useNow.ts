"use client";

import { useEffect, useState } from "react";

/**
 * The current time, or null while the page is being server-rendered and hydrated, so "5 min ago"
 * style text can't differ between the server's HTML and the browser's first render. Ticks every 30 s.
 */
export function useNow(tickMs = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}
