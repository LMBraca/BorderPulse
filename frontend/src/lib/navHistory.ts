"use client";

import { useEffect, useRef } from "react";

let navigatedInApp = false;

/** Call once in the persistent shell: notes when the visitor moves between pages of this site. */
export function useTrackInAppNavigation(pathname: string) {
  // Compare with the previous path (not a "first run" flag): React may run this effect twice on mount
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (previous.current !== null && previous.current !== pathname) navigatedInApp = true;
    previous.current = pathname;
  }, [pathname]);
}

/** True once the visitor has gone from one page of this site to another (so "back" stays on the site). */
export function hasInAppHistory(): boolean {
  return navigatedInApp;
}
