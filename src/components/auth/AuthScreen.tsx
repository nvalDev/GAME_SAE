"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import CatSprite from "@/components/cats/CatSprite";
import { APK_FILENAME, APK_HREF } from "@/components/dashboard/ApkDownloadCard";

const DEMO_ACCOUNT = {
  email: "sae@gmail.com",
  password: "couple123",
  label: "SAE",
};

export default function AuthScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fillDemo = () => {
    setError(null);
    setEmail(DEMO_ACCOUNT.email);
    setPassword(DEMO_ACCOUNT.password);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const result = await signIn("credentials", {
        email: normalizedEmail,
        password,
        redirect: false,
      });
      if (result?.error) {
        if (
          result.error === "CallbackRouteError" ||
          result.error === "Configuration"
        ) {
          setError(
            "Server bermasalah: database belum terhubung / tabel belum dibuat. Coba lagi nanti."
          );
        } else {
          setError(
            "Email atau password salah. Periksa lagi ketikanmu (email tidak peka huruf besar/kecil)."
          );
        }
        return;
      }
      if (!result?.ok) {
        setError("Login gagal. Coba lagi.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pixel-bg relative min-h-screen flex flex-col items-center justify-center px-3 py-8 sm:px-4 overflow-hidden">
      <div className="room-shell w-full max-w-4xl animate-fade-in-up">
        {/* Papan nama ruangan */}
        <header className="room-sign px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden
              className="room-tag bg-[#FFF8EC] w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center flex-none"
            >
              <span className="font-pixel text-[#EE6B98] text-sm sm:text-base leading-none">
                ⌂
              </span>
            </div>
            <div className="min-w-0">
              <h1 className="font-pixel pixel-title-shadow text-[#FFF8EC] text-[13px] sm:text-[20px] leading-[1.5]">
                EMENG CAT CARE
              </h1>
              <p className="font-pixel-body text-lg sm:text-xl leading-none text-[#FFF3E2]">
                Rawat kucingmu, pelan-pelan aja ya ♥
              </p>
            </div>
          </div>
          <span aria-hidden className="room-led" data-on="true" />
        </header>

        <div className="room-wall grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* Sisi kiri: jendela kamar + catatan tempel */}
          <div className="p-4 sm:p-6 border-b-4 md:border-b-0 md:border-r-4 border-[#33263A] flex flex-col justify-between gap-5 min-w-0">
            <div className="room-window">
              <div aria-hidden className="room-valance" />
              <div className="room-window-glass bg-gradient-to-b from-[#FFE7F0] to-[#F9D7BD] flex items-center justify-center p-4 min-h-[210px] sm:min-h-[260px]">
                <div className="w-40 sm:w-52">
                  <CatSprite who="sae" expression="senang" label="KUCING SAE" />
                </div>
              </div>
              <div aria-hidden className="room-sill" />
            </div>

            <div className="room-note px-4 py-3">
              <p className="font-pixel text-[8px] text-[#B83E69] leading-relaxed">
                ♥ SELAMAT DATANG
              </p>
              <p className="font-pixel-body text-lg leading-tight text-[#7D677C] mt-1">
                Kucingmu ikut merasakan harimu — pelan-pelan aja ya, nggak ada yang
                dikejar ♥
              </p>
              <p className="font-pixel-body text-base leading-none text-[#B08CA0] mt-1.5">
                ★ RAWAT KUCINGMU ★ 6 TAHUN KEBERSAMAAN ★
              </p>
            </div>
          </div>

          {/* Sisi kanan: pintu masuk */}
          <div className="p-4 sm:p-6 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <p className="pixel-micro text-[#8C5834]">PINTU MASUK</p>
              <span className="font-pixel-body text-base leading-none text-[#7D677C]">
                cuma untuk SAE ♥
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
              <div>
                <label
                  htmlFor="auth-email"
                  className="font-pixel block text-[8px] sm:text-[9px] text-[#8C5834] mb-2"
                >
                  ★ EMAIL
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setEmail((v) => v.trim())}
                  className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
                  placeholder="sae@gmail.com"
                  autoComplete="email"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="font-pixel block text-[8px] sm:text-[9px] text-[#8C5834] mb-2"
                >
                  ♥ PASSWORD
                </label>
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  minLength={6}
                />
                <label className="font-pixel-body flex items-center gap-2 mt-2 text-[#7D677C] text-lg leading-none cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="pixel-check"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                  />
                  Tampilkan password
                </label>
              </div>

              {error && (
                <div
                  role="alert"
                  className="pixel-error font-pixel-body px-4 py-3 text-xl leading-tight"
                >
                  ⚠ {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="pixel-btn font-pixel w-full bg-[#EE6B98] text-white text-[10px] sm:text-xs py-4 leading-relaxed"
              >
                {loading ? "MEMUAT..." : "MASUK & RAWAT ♥"}
              </button>
            </form>

            {/* Akun demo: klik = isi otomatis */}
            <div className="mt-5">
              <p className="pixel-micro text-[#8C5834] mb-2">
                AKUN DEMO — KLIK UNTUK ISI OTOMATIS
              </p>
              <button
                type="button"
                onClick={fillDemo}
                className="pixel-btn w-full bg-[#E4F6EB] text-[#1E7A4C] font-pixel text-[9px] py-2 flex items-center justify-center gap-2"
                title={`${DEMO_ACCOUNT.email} / ${DEMO_ACCOUNT.password}`}
              >
                ▶ {DEMO_ACCOUNT.label}
              </button>
              <p className="font-pixel-body text-center text-[#7D677C] text-lg mt-1.5 leading-none">
                sae@gmail.com • sandi: couple123
              </p>
            </div>

            {/* Unduh aplikasi Android: APK disajikan langsung dari web ini */}
            <div className="mt-5 border-2 border-dashed border-[#B83E69] bg-[#FFF8EC] px-4 py-3 text-center">
              <p className="font-pixel text-[9px] leading-relaxed text-[#B83E69]">
                PUNYA ANDROID? PASANG APP-NYA
              </p>
              <p className="font-pixel-body mt-1 text-lg leading-tight text-[#7D677C]">
                Unduh aplikasinya (±6 MB), lalu ketuk Install — pelan-pelan aja ya ♥
              </p>
              <a
                href={APK_HREF}
                download={APK_FILENAME}
                className="pixel-btn font-pixel mt-2.5 inline-block bg-[#EE6B98] px-5 py-3 text-[10px] leading-relaxed text-white sm:text-xs"
              >
                ↓ UNDUH APK ANDROID
              </a>
            </div>
          </div>
        </div>

        {/* Papan lantai */}
        <div aria-hidden className="room-floor h-5 sm:h-6" />
      </div>

      <p className="font-pixel-body mt-4 text-center text-lg text-[#8C5834] leading-tight">
        © {new Date().getFullYear()} Dibuat dengan sepenuh hati untuk SAE &amp;
        kucing-kucingnya. Semua hak cipta dilindungi.
      </p>
    </div>
  );
}
