import { Capacitor } from "@capacitor/core";

/**
 * Helper platform untuk mode Hybrid Web App.
 *
 * Kode yang sama berjalan di tiga tempat:
 *  1. Browser biasa (web)          -> bukan native, semua API no-op.
 *  2. PWA yang dipasang di HP       -> bukan native (tetap WebView browser),
 *                                     fitur cukup dari manifest + SW.
 *  3. APK/AAB Capacitor (Android)  -> native = true, plugin tersedia.
 *
 * Jangan panggil plugin Capacitor langsung di komponen render; lewat
 * `NativeShell` (layout) yang memuat plugin secara dinamis hanya bila
 * `isNativeApp()`, supaya bundle web tetap ringan dan aman di browser.
 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function nativePlatform(): string {
  return Capacitor.getPlatform(); // "android" | "ios" | "web"
}

let musicBackgroundEnabled = false;
let musicBackgroundOperation: Promise<void> = Promise.resolve();

/**
 * Android background playback.
 *
 * Web already asks Media Session for background audio, but Android may suspend
 * a WebView when the activity is hidden. While `musicOn`, arm a native
 * foreground service + wake lock and tell WebView it must not be treated as
 * invisible. No-op on web/PWA. Failure must never stop foreground music.
 */
export function setMusicBackgroundMode(active: boolean): Promise<void> {
  if (!isNativeApp()) return Promise.resolve();
  if (active === musicBackgroundEnabled) return musicBackgroundOperation;
  musicBackgroundEnabled = active;

  const apply = async () => {
    const { BackgroundMode } = await import("@anuradev/capacitor-background-mode");
    if (!active) {
      await BackgroundMode.disable().catch(() => undefined);
      return;
    }

    // Android 13+: foreground service butuh notifikasi user-visible.
    const permission = await BackgroundMode.checkNotificationsPermission();
    if (permission.notifications !== "granted") {
      const requested = await BackgroundMode.requestNotificationsPermission();
      if (requested.notifications !== "granted") {
        // Jangan mematikan musik di foreground; mode background saja tidak aktif.
        musicBackgroundEnabled = false;
        return;
      }
    }

    await BackgroundMode.enable({
      title: "Emeng Couple Care",
      text: "Musik panggung lagi diputar",
      subText: "Music player tetap jalan di background",
      hidden: false,
      silent: true,
      allowClose: false,
      resume: true,
      showWhen: true,
      disableWebViewOptimization: true,
      autoStartOnBackground: false,
      visibility: "public",
    });
    await BackgroundMode.disableWebViewOptimizations();
  };

  musicBackgroundOperation = musicBackgroundOperation.then(apply, apply).catch((err) => {
    // Browser/native perbedaan tidak boleh mengganggu player; di app
    // diagnosis dicetak ke log native/web console, tidak membuat app blank.
    musicBackgroundEnabled = false;
    console.warn("[music-background] native background mode unavailable", err);
  });
  return musicBackgroundOperation;
}
