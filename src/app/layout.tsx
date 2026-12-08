import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";
import NativeShell from "@/components/NativeShell";
import MusicProvider from "@/components/music/MusicProvider";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // viewport-fit=cover agar env(safe-area-inset-*) berlaku di HP ber-notch
  // (dipakai di globals.css) — di desktop/Android biasa nilainya 0.
  viewportFit: "cover",
  // Layout menyusut saat keyboard muncul (WebView/Chrome Android modern),
  // supaya composer catatan di bawah tidak tertutup keyboard.
  interactiveWidget: "resizes-content",
  themeColor: "#FF5C97",
};

export const metadata: Metadata = {
  title: "Emeng Couple Care - 2 Player Co-op Virtual Pet",
  description:
    "Game co-op virtual pet 2 player untuk couple. Dibuat dengan sepenuh hati oleh Daniel untuk SAE & kucing-kucingnya. Pelan-pelan aja ya, nggak usah buru-buru ♥",
  authors: [{ name: "Daniel" }],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Emeng",
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="pixel-bg min-h-screen overflow-x-hidden text-[#4A3B47] antialiased">
        <PwaRegister />
        {/* Hybrid app: hanya aktif di APK Capacitor, diam di web/PWA */}
        <NativeShell />
        {/* Backsound hidup di layout: tidak mati saat ganti halaman */}
        <MusicProvider>{children}</MusicProvider>
        {/* Penegasan orisinalitas & kepemilikan: proyek ini karya Daniel,
            dibuat untuk SAE. Selalu tampil di semua halaman. */}
        <footer className="px-4 pb-6 pt-2 text-center">
          <p className="font-pixel-body text-lg leading-tight text-[#B08CA0]">
            © {new Date().getFullYear()}{" "}
            <span className="text-[#D94F7C]">Daniel</span> ♥ Proyek orisinal milik
            Daniel — dibuat dengan sepenuh hati untuk SAE &amp; kucing-kucingnya.
            Semua hak cipta dilindungi. Pelan-pelan aja ya, nggak usah buru-buru ♥
          </p>
        </footer>
      </body>
    </html>
  );
}
