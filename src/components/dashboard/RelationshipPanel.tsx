"use client";

import CatSprite from "@/components/cats/CatSprite";
import type { RelationshipResult } from "@/lib/relationship";

/**
 * Hero kedekatan dua kucing (Baru Kenal -> Soulmate) — dibuat sesimpel
 * mungkin dibaca: label kecil, level besar di tengah, satu bar animasi,
 * dan rincian poin sebagai tiles kecil. Angkanya tidak berubah.
 */
export default function RelationshipPanel({
  relationship,
}: {
  relationship: RelationshipResult | null;
}) {
  if (!relationship) {
    return (
      <section className="pixel-card p-5 animate-fade-in-up text-center" aria-label="Kedekatan dua kucing">
        <p className="font-pixel-body text-xl text-[#8A6F80] leading-tight">
          Memuat kedekatan kalian... pelan-pelan aja ya ♥
        </p>
      </section>
    );
  }

  const { score, level, nextLevel, progressInLevel, pointsToNext, breakdown } = relationship;
  const pct = Math.round(progressInLevel * 100);

  return (
    <section
      className="pixel-card p-5 animate-fade-in-up text-center bg-gradient-to-b from-[#FFF0F6] to-white"
      aria-label="Kedekatan dua kucing"
    >
      <p className="font-pixel text-[9px] text-[#B08CA0] leading-relaxed">♥ KEDekatan KALIAN BERDUA ♥</p>

      {/* Dua kucing berdampingan dengan hati berdenyut di tengah */}
      <div className="flex items-end justify-center gap-1 mt-2" aria-hidden>
        <div className="w-16 sm:w-20 anim-breathe">
          <CatSprite who="sae" expression="blush" flip frameless />
        </div>
        <span className="font-pixel pixel-drift animate-pulse text-[#FF5C97] text-2xl pb-6 select-none">
          ♥
        </span>
        <div className="w-16 sm:w-20 anim-breathe" style={{ animationDelay: "1.2s" }}>
          <CatSprite who="daniel" expression="malu" frameless />
        </div>
      </div>

      <h3 className="font-pixel pixel-title-shadow text-[#FF5C97] text-lg sm:text-2xl leading-[1.6] mt-2">
        {level.glyph} {level.label.toUpperCase()} {level.glyph}
      </h3>
      <p className="font-pixel-body text-lg leading-tight text-[#8A6F80]">{level.description}</p>

      {/* Bar progres ramping beranimasi */}
      <div
        className="h-4 border-2 border-[#4A3B47] bg-white mb-1.5 mt-3 overflow-hidden"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progres menuju ${nextLevel ? nextLevel.label : "Soulmate"}`}
      >
        <div
          className="h-full transition-[width] duration-700 ease-out"
          style={{
            width: `${pct}%`,
            background:
              "repeating-linear-gradient(45deg, #FF5C97 0px, #FF5C97 8px, #FF7BAB 8px, #FF7BAB 16px)",
          }}
        />
      </div>
      <p className="font-pixel-body text-base sm:text-lg leading-tight text-[#8A6F80]">
        <span className="font-pixel text-[11px] text-[#D94F7C]">{score.toLocaleString("id-ID")}</span> poin
        {" · "}
        {nextLevel
          ? `${pointsToNext?.toLocaleString("id-ID")} lagi menuju ${nextLevel.label} ♥`
          : "level tertinggi — Soulmate ♥"}
      </p>

      {/* Rincian poin sebagai tiles kecil yang mudah dipindai */}
      <div className="grid grid-cols-3 gap-1.5 mt-3 max-w-md mx-auto">
        {[
          { label: "hari berdua aktif", value: breakdown.bothActiveDays },
          { label: "parallel play", value: breakdown.parallelSessions },
          { label: "gestur buat dia", value: breakdown.gestures },
          { label: "sinkron 5 mnt", value: breakdown.syncedDays },
          { label: "note berdua", value: breakdown.notesBothDays },
          { label: "botol dibuka", value: breakdown.capsuleOpens },
        ].map((s) => (
          <div
            key={s.label}
            className="border-2 border-[#FFC9DE] bg-white px-1.5 py-2 transition-transform duration-200 hover:-translate-y-0.5"
            title={`${s.label}: ${s.value}`}
          >
            <p className="font-pixel text-sm sm:text-base text-[#D94F7C] leading-none">{s.value}</p>
            <p className="font-pixel-body text-[13px] leading-tight text-[#8A6F80] mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
