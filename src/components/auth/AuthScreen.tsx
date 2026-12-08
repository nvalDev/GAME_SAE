"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import CatSprite from "@/components/cats/CatSprite";
import { catSpriteSrc, type CatWho } from "@/lib/catSprites";

const DEMO_ACCOUNTS: { who: CatWho; label: string; email: string; password: string }[] = [
  { who: "daniel", label: "DANIEL", email: "daniel@gmail.com", password: "couple123" },
  { who: "sae", label: "SAE", email: "sae@gmail.com", password: "couple123" },
];

export default function AuthScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fillDemo = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setMode("login");
    setError(null);
    setEmail(account.email);
    setPassword(account.password);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      if (mode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: normalizedEmail,
            password,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(
            typeof data.error === "string"
              ? data.error
              : "Registrasi gagal. Coba lagi."
          );
          return;
        }
      }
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
            "Server bermasalah: database belum terhubung / tabel belum dibuat. Hubungi admin lalu coba lagi."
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
    <div className="pixel-bg relative min-h-screen flex items-center justify-center px-4 py-10 overflow-hidden">
      {/* Dekorasi pixel melayang */}
      <span
        aria-hidden
        className="font-pixel pixel-drift hidden md:block absolute top-10 left-[12%] text-[#FF5C97] text-lg select-none"
      >
        ★
      </span>
      <span
        aria-hidden
        className="font-pixel pixel-drift hidden md:block absolute top-32 right-[14%] text-[#A183F5] text-lg select-none"
        style={{ animationDelay: "0.7s" }}
      >
        ♥
      </span>
      <span
        aria-hidden
        className="font-pixel pixel-drift hidden md:block absolute bottom-24 left-[18%] text-[#F6A85C] text-base select-none"
        style={{ animationDelay: "1.3s" }}
      >
        ★
      </span>
      <span
        aria-hidden
        className="font-pixel pixel-drift hidden md:block absolute bottom-40 right-[10%] text-[#54D199] text-base select-none"
        style={{ animationDelay: "1.9s" }}
      >
        ♥
      </span>

      <div className="relative w-full max-w-md animate-fade-in-up">
        {/* Judul pixel */}
        <div className="text-center mb-6">
          <h1 className="font-pixel pixel-title-shadow text-[#FF5C97] text-[22px] sm:text-3xl leading-[1.7]">
            EMENG
            <br />
            COUPLE CARE
          </h1>
          <p className="font-pixel-body text-[#8A6F80] text-[22px] leading-tight mt-3">
            Rawat kucing berdua, pelan-pelan aja ya ♥
            <span className="pixel-blink font-pixel text-[#FF5C97] text-xs ml-1">
              ▮
            </span>
          </p>
        </div>

        <div className="pixel-panel p-6 sm:p-8">
          {/* Duo kucing couple (sprite SAE & Daniel, ekspresi senang) */}
          <div className="mb-5">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <CatSprite who="sae" expression="senang" label="KUCING SAE" flip />
              <CatSprite who="daniel" expression="senang" label="KUCING DANIEL" />
            </div>
            <p className="font-pixel-body text-center text-[#B08CA0] text-lg mt-1 leading-none">
              Duo kucing couple ♥ mereka ikut merasakan harimu — pelan-pelan aja ya
            </p>
          </div>

          {/* Tab Masuk / Daftar */}
          <div className="grid grid-cols-2 gap-3 mb-6" role="tablist" aria-label="Mode auth">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={`pixel-btn font-pixel text-[10px] sm:text-xs py-3 ${
                  mode === m
                    ? "bg-[#FF5C97] text-white"
                    : "bg-[#FFF3EC] text-[#B08CA0]"
                }`}
              >
                {m === "login" ? "▶ MASUK" : "▶ DAFTAR"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate={false}>
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
                >
                  ♥ NAMA KAMU
                </label>
                <input
                  id="auth-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
                  placeholder="Bintang"
                  autoComplete="name"
                  required
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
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
                placeholder="couple@email.com"
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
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
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                required
                minLength={6}
              />
              <label className="font-pixel-body flex items-center gap-2 mt-2.5 text-[#8A6F80] text-lg leading-none cursor-pointer select-none">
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
              className="pixel-btn font-pixel w-full bg-[#FF5C97] text-white text-[11px] sm:text-xs py-4 leading-relaxed"
            >
              {loading
                ? "MEMUAT..."
                : mode === "login"
                  ? "MASUK & RAWAT ♥"
                  : "BUAT AKUN & ADOPT ♥"}
            </button>
          </form>

          {/* Akun demo: klik = isi otomatis */}
          <div className="mt-6">
            <p className="font-pixel text-[9px] text-[#B08CA0] text-center mb-3">
              AKUN DEMO — KLIK UNTUK ISI OTOMATIS
            </p>
            <div className="grid grid-cols-2 gap-3">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className="pixel-btn bg-[#E2F8EE] text-[#1E7A4C] font-pixel text-[9px] sm:text-[10px] py-2 flex items-center justify-center gap-2"
                  title={`${acc.email} / ${acc.password}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={catSpriteSrc(acc.who, "senang")}
                    alt=""
                    aria-hidden
                    draggable={false}
                    className="pixel-img w-8 h-8 object-contain flex-none"
                  />
                  ▶ {acc.label}
                </button>
              ))}
            </div>
            <p className="font-pixel-body text-center text-[#B08CA0] text-lg mt-2 leading-none">
              daniel@gmail.com / sae@gmail.com • sandi: couple123
            </p>
          </div>

          {/* Unduh aplikasi Android: APK disajikan langsung dari web ini
              (/downloads/Emeng-Couple-Care.apk, disalin via npm run apk:public) */}
          <div className="mt-6 border-2 border-dashed border-[#D94F7C] bg-[#FFF3EC] px-4 py-4 text-center">
            <p className="font-pixel text-[10px] leading-relaxed text-[#D94F7C]">
              📱 PUNYA ANDROID? PASANG APP-NYA
            </p>
            <p className="font-pixel-body mt-1 text-xl leading-tight text-[#8A6F80]">
              Unduh aplikasinya (±6 MB), lalu ketuk Install — pelan-pelan aja ya ♥
            </p>
            <a
              href="/downloads/Emeng-Couple-Care.apk"
              download="Emeng-Couple-Care.apk"
              className="pixel-btn font-pixel mt-3 inline-block bg-[#FF5C97] px-5 py-3 text-[11px] leading-relaxed text-white sm:text-xs"
            >
              ↓ UNDUH APK ANDROID
            </a>
            <p className="font-pixel-body mt-2 text-lg leading-tight text-[#B08CA0]">
              Android 8.0 ke atas • update nanti tinggal timpa, login tetap aman
            </p>
          </div>

          <p className="font-pixel-body mt-6 text-center text-lg text-[#B08CA0] leading-tight">
            ★ RAWAT BERDUA ★ PELAN-PELAN AJA ★ 6 TAHUN KEBERSAMAAN ★
          </p>
        </div>

        <p className="font-pixel-body mt-4 text-center text-lg text-[#B08CA0] leading-tight">
          © {new Date().getFullYear()} <span className="text-[#D94F7C]">Daniel</span> ♥
          Dibuat dengan sepenuh hati untuk SAE &amp; kucing-kucingnya.
          Semua hak cipta dilindungi.
        </p>
      </div>
    </div>
  );
}
