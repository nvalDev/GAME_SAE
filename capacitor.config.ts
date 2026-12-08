import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Konfigurasi Hybrid Web App (Capacitor).
 *
 * Aplikasi ini Next.js full-stack (API + Prisma/PostgreSQL + NextAuth jalan
 * di server), jadi APK-nya adalah shell native Capacitor yang memuat web
 * yang sama dari URL live — web-nya sendiri tidak berubah sama sekali dan
 * tetap berjalan di browser seperti biasa (plus bisa dipasang sebagai PWA).
 *
 * URL yang dimuat APK diatur dari (urutan prioritas):
 *   1. env  CAPACITOR_SERVER_URL  (disarankan untuk build rilis/APK)
 *   2. env  NEXT_PUBLIC_APP_URL — hanya bila bukan localhost (localhost di
 *      HP/emulator menunjuk ke perangkat itu sendiri, bukan laptopmu;
 *      untuk dev pakai `cap run android -l` yang diatur CLI)
 *   3. tanpa URL -> APK menampilkan halaman fallback di `mobile-fallback/`
 *
 * Contoh rilis (PowerShell):
 *   $env:CAPACITOR_SERVER_URL = "https://domain-app-kamu"
 *   npm run cap:sync
 *
 * Untuk live-reload di emulator/device saat pengembangan, Capacitor CLI
 * punya override sendiri: `npx cap run android -l --external`
 * (menimpa `server.url` tanpa mengubah file ini).
 */
function readEnvFileValue(name: string): string | undefined {
  // Process env selalu menang; file .env* hanya dibaca bila CLI belum
  // me-load-nya (mis. dipanggil langsung dari script tertentu).
  let value = process.env[name]?.trim();
  if (value) return value;
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match?.[1] === name) {
        value = match[2].replace(/^["']|["']$/g, "").trim();
        if (value) return value;
      }
    }
  }
  return undefined;
}

/**
 * Normalisasi URL server: domain telanjang seperti `game-sae.vercel.app`
 * (tanpa skema) ditambah `https://` otomatis; host lokal/IP LAN ditambah
 * `http://`. Tanpa ini WebView akan gagal memuat URL tanpa skema.
 */
function normalizeServerUrl(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value;
  const isLocalLike =
    /^(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      value,
    );
  return `${isLocalLike ? "http" : "https"}://${value}`;
}

function isLoopbackUrl(raw: string | undefined): boolean {
  const normalized = normalizeServerUrl(raw);
  if (!normalized) return false;
  try {
    const host = new URL(normalized).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

const explicitServerUrl = readEnvFileValue("CAPACITOR_SERVER_URL");
const publicAppUrl = readEnvFileValue("NEXT_PUBLIC_APP_URL");
// NEXT_PUBLIC_APP_URL=http://localhost:3000 (default dev) tidak berguna di
// dalam APK — biarkan fallback yang tampil daripada diam-diam menunjuk
// ke "localhost" milik HP. CAPACITOR_SERVER_URL eksplisit selalu dihormati.
const rawServerUrl = explicitServerUrl
  ? explicitServerUrl
  : isLoopbackUrl(publicAppUrl)
    ? undefined
    : publicAppUrl;
const serverUrl = normalizeServerUrl(rawServerUrl)?.replace(/\/+$/, "");
// cleartext hanya untuk development lokal (http://localhost / IP LAN).
// URL produksi wajib https agar mikrofon, login, dan audio/i embed bekerja.
const cleartext = serverUrl ? serverUrl.startsWith("http://") : false;

const config: CapacitorConfig = {
  appId: "com.daniel.emengcouplecare",
  appName: "Emeng Couple Care",
  // Berkas web bawaan APK: hanya fallback offline. Konten utama dimuat
  // dari `server.url` (web live yang sama), jadi folder ini sengaja kecil.
  webDir: "mobile-fallback",
  backgroundColor: "#FFF3EC",
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext,
        androidScheme: "https",
      }
    : undefined,
  plugins: {
    SplashScreen: {
      // Splash tampil selama web remote dimuat. Web baru menutupnya lebih
      // awal dari NativeShell begitu React mount; autoHide 3 detik adalah
      // jaring pengaman agar tidak pernah nyangkut (mis. web lama yang
      // belum punya NativeShell, atau JS gagal).
      launchShowDuration: 3000,
      launchAutoHide: true,
      backgroundColor: "#FFF3EC",
      showSpinner: false,
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
    },
  },
  android: {
    // Konten campuran http di https dimatikan (default aman). Saat dev
    // http lokal, `cleartext` di atas yang membuka jalur localhost-nya.
    allowMixedContent: false,
  },
};

export default config;
