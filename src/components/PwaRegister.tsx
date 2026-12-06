"use client";

import { useEffect } from "react";

/** Daftarkan service worker (hanya production) agar bisa dipasang di home screen. */
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
