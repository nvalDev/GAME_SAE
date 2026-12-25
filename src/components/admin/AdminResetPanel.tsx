"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Scope = "emotion" | "status" | "activity" | "all";

const SCOPES: { key: Scope; title: string; desc: string }[] = [
  {
    key: "emotion",
    title: "Catatan & Emosi",
    desc: "Hapus semua catatan beremosi SAE + file suaranya. Status & level tidak berubah.",
  },
  {
    key: "status",
    title: "Status Pet",
    desc: "Kenyang/bahagia/energi/bersih kembali ke awal (80/80/80/90), XP & level dari nol.",
  },
  {
    key: "activity",
    title: "Aktivitas & Achievement",
    desc: "Hapus semua log interaksi + achievement. Riwayat aktivitas kembali bersih.",
  },
  {
    key: "all",
    title: "SEMUA PROGRESS (FINAL)",
    desc: "Gabungan semuanya + nama/tujuan kucing dikosongkan + hitungan hari kucing mulai lagi dari 0.",
  },
];

/** Panel reset progres khusus admin — hanya SAE (divalidasi juga di server). */
export default function AdminResetPanel() {
  const router = useRouter();
  const [confirmScope, setConfirmScope] = useState<Scope | null>(null);
  const [busy, setBusy] = useState<Scope | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const doReset = async (scope: Scope) => {
    setBusy(scope);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Reset gagal.");
      const detail = data.counts
        ? Object.entries(data.counts as Record<string, number>)
            .map(([k, v]) => `${k}: ${v}`)
            .join(" · ")
        : "";
      setMessage(`Reset "${scope}" berhasil${detail ? ` — ${detail}` : ""} ♥`);
      setConfirmScope(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reset gagal.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="pixel-card p-5 animate-fade-in-up !border-[#F43F5E] shadow-[6px_6px_0_#F43F5E]" aria-label="Reset progres admin">
      <h2 className="font-pixel text-[10px] sm:text-xs text-[#F43F5E] leading-relaxed mb-1.5">
        ⚠ RESET PROGRES (ADMIN)
      </h2>
      <p className="font-pixel-body text-xl text-[#8A6F80] leading-tight mb-4">
        Khusus SAE, ya. Setiap reset butuh konfirmasi dan tidak bisa dibatalkan.
        Perubahan langsung terlihat di panggung tanpa muat ulang.
      </p>

      <div className="space-y-3">
        {SCOPES.map((s) => {
          const danger = s.key === "all";
          const confirming = confirmScope === s.key;
          return (
            <div
              key={s.key}
              className={`border-[3px] p-3 flex flex-wrap items-center gap-3 ${
                danger ? "border-[#F43F5E] bg-[#FFF1F1]" : "border-[#FFC9DE] bg-[#FFF8EC]"
              }`}
            >
              <div className="flex-1 min-w-[220px]">
                <p className={`font-pixel text-[9px] leading-relaxed ${danger ? "text-[#F43F5E]" : "text-[#33263A]"}`}>
                  {s.title}
                </p>
                <p className="font-pixel-body text-lg leading-tight text-[#8A6F80]">{s.desc}</p>
              </div>
              {confirming ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-pixel-body text-lg text-[#9B1C31]">Yakin? Tidak bisa dibatalkan!</span>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void doReset(s.key)}
                    className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[9px] px-3 py-2.5 leading-relaxed disabled:opacity-60"
                  >
                    {busy === s.key ? "..." : "YA, RESET"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmScope(null)}
                    className="pixel-btn bg-[#FFF3EC] text-[#8A6F80] font-pixel text-[9px] px-3 py-2.5 leading-relaxed"
                  >
                    BATAL
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmScope(s.key)}
                  className={`pixel-btn font-pixel text-[9px] px-3 py-2.5 leading-relaxed disabled:opacity-60 ${
                    danger ? "bg-[#F43F5E] text-white" : "bg-[#FFF3EC] text-[#F43F5E]"
                  }`}
                  style={{ borderColor: danger ? "#33263A" : "#F43F5E" }}
                >
                  RESET
                </button>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="pixel-error mt-4 px-4 py-2.5 font-pixel-body text-xl leading-tight">
          ⚠ {error}
        </div>
      )}
      {message && (
        <div className="mt-4 border-[3px] border-[#2BB87E] bg-[#E2F8EE] shadow-[4px_4px_0_#2BB87E] px-4 py-2.5 font-pixel-body text-xl leading-tight text-[#14532d]">
          ♥ {message}
        </div>
      )}
    </section>
  );
}
