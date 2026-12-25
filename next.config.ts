import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Bisa diarahkan ke folder lain saat verifikasi build agar tidak
  // bertabrakan dengan `next dev` yang sedang jalan (keduanya memakai .next).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    return [
      {
        // Sprite/foto bawaan tidak berubah antar-deploy: cache_type di
        // browser/CDN agar muat pertama di HP berikutnya ringan. Konten
        // dinamis (API, aset BYTEA dari DB) tidak termasuk di sini.
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
      {
        // APK yang bisa diunduh langsung dari halaman masuk. Nama berkas
        // di URL ini stabil antar update, jadi jangan di-cache lama —
        // browser/CDN harus selalu mengambil APK terbaru setelah deploy.
        source: "/downloads/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
          {
            key: "Content-Disposition",
            value: 'attachment; filename="Emeng-Couple-Care.apk"',
          },
          {
            key: "Content-Type",
            value: "application/vnd.android.package-archive",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
