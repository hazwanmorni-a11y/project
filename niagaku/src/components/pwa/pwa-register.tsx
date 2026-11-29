"use client";

import { useEffect } from "react";

/** Registers the service worker in production (or when explicitly enabled for testing). */
export function PwaRegister() {
  useEffect(() => {
    const enabled = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "true";
    if (!enabled || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Non-fatal: the app works without offline support.
    });
  }, []);
  return null;
}
