"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/native";

/**
 * Jembatan native untuk APK Capacitor — di web biasa komponen ini diam
 * total (return null, tanpa import plugin). Plugin dimuat dinamis HANYA
 * saat berjalan di dalam shell native, jadi:
 *
 *  - splash screen ditutup begitu React + halaman pertama selesai mount,
 *    lebih awal dari auto-hide native 3 detik (capacitor.config.ts) yang
 *    menjaga agar splash tidak pernah nyangkut di web lama/gagal JS.
 *  - status bar Android memakai warna tema aplikasi (#FF5C97).
 *  - tombol Back Android berperilaku seperti back browser: bila ada
 *    riwayat, kembali; di halaman akar, aplikasi diminimalkan ke background
 *    lewat App.minimizeApp() — proses + music tidak sengaja dimatikan.
 *
 * Pasangan web-nya: `PwaRegister` (browser/PWA). Keduanya hidup berdampingan
 * di layout, tidak saling menggantikan.
 */
function emitAppReturn() {
  window.dispatchEvent(new Event("pageshow"));
  window.dispatchEvent(new Event("focus"));
  document.dispatchEvent(new Event("resume"));
  document.dispatchEvent(new Event("visibilitychange"));
}

function emitAppLeave() {
  // Flush local/shared state + save music position; ini BUKAN unmount.
  window.dispatchEvent(new Event("pagehide"));
  document.dispatchEvent(new Event("visibilitychange"));
}

export default function NativeShell() {
  useEffect(() => {
    if (!isNativeApp()) return;

    let removeBackListener: (() => void) | undefined;
    let removeAppStateListener: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      try {
        const [{ SplashScreen }, { StatusBar, Style }, { App }] =
          await Promise.all([
            import("@capacitor/splash-screen"),
            import("@capacitor/status-bar"),
            import("@capacitor/app"),
          ]);

        if (cancelled) return;

        await StatusBar.setStyle({ style: Style.Light }).catch(
          () => undefined,
        );
        await StatusBar.setBackgroundColor({ color: "#FF5C97" }).catch(
          () => undefined,
        );

        const backHandle = await App.addListener("backButton", () => {
          // Riwayat SPA Next punya entri sendiri: mundurlah dengannya.
          // window.history.length di WebView mencakup entri awal load,
          // jadi > 1 adalah sinyal aman "bisa kembali".
          if (window.history.length > 1) {
            window.history.back();
          } else {
            void App.minimizeApp().catch(() => undefined);
          }
        });
        removeBackListener = () => {
          void backHandle.remove().catch(() => undefined);
        };

        const appStateHandle = await App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) emitAppReturn();
          else emitAppLeave();
        });
        removeAppStateListener = () => {
          void appStateHandle.remove().catch(() => undefined);
        };

        // Terakhir: tutup splash — artinya web sudah benar-benar tampil.
        await SplashScreen.hide().catch(() => undefined);
      } catch {
        // Gagal inisialisasi native tidak boleh mengganggu web sama sekali.
      }
    })();

    return () => {
      cancelled = true;
      removeBackListener?.();
      removeAppStateListener?.();
    };
  }, []);

  return null;
}
