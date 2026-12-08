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
