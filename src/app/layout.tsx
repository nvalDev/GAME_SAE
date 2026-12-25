import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";
import NativeShell from "@/components/NativeShell";
import MusicProvider from "@/components/music/MusicProvider";

// Font di-self-host saat build: tanpa request Google Fonts yang
// mem-blok render di setiap kunjungan (lebih cepat di HP & offline PWA).
const pixelDisplay = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-pixel",
});
const pixelBody = VT323({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-pixel-body",
});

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
  title: "Emeng Cat Care - Virtual Pet",
  description:
    "Game virtual pet single player untuk SAE & kucingnya. Rawat kucingmu pelan-pelan aja ya, nggak usah buru-buru ♥",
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
    <html lang="id" className={`${pixelDisplay.variable} ${pixelBody.variable}`}>
      <body className="pixel-bg min-h-screen overflow-x-hidden text-[#33263A] antialiased">
        <PwaRegister />
        {/* Hybrid app: hanya aktif di APK Capacitor, diam di web/PWA */}
        <NativeShell />
        {/* Backsound hidup di layout: tidak mati saat ganti halaman */}
        <MusicProvider>{children}</MusicProvider>
        {/* Penegasan orisinalitas: dibuat dengan sepenuh hati untuk SAE
            & kucingnya. Selalu tampil di semua halaman. */}
        <footer className="mx-auto w-full max-w-[1440px] px-3 pb-6 sm:px-4">
          <div className="border-x-4 border-b-4 border-[#33263A] bg-[#33263A] px-4 py-2 text-center">
            <p className="font-pixel-body text-base sm:text-lg leading-tight text-[#F5DCC4]">
              © {new Date().getFullYear()}{" "}
              <span className="text-[#FFA3C6]">Emeng Cat Care</span> ♥ Proyek
              orisinal — dibuat dengan sepenuh hati untuk SAE &amp; kucingnya.
              Semua hak cipta dilindungi. Pelan-pelan aja ya, nggak usah buru-buru ♥
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
