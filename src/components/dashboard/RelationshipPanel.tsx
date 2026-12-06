"use client";

import CatSprite from "@/components/cats/CatSprite";
import type { RelationshipResult } from "@/lib/relationship";

/**
 * Kartu affinity dua kucing: level hubungan mereka (Baru Kenal -> Soulmate)
 * yang naik perlahan dari hari-hari kecil berdua. Sengaja tidak bisa
 * dikejar sendirian — semua poinnya butuh respons kedua pemain.
 */
export default function RelationshipPanel({
  relationship,
}: {
  relationship: RelationshipResult | null;
}) {
  if (!relationship) {
    return (
      <section className="pixel-card p-5 animate-fade-in-up" aria-label="Affinity dua kucing">
        <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-2">
          ♥ AFFINITY DUA KUCING ♥
        </h3>
        <p className="font-pixel-body text-xl text-[#8A6F80] leading-tight">
          Memuat kedekatan mereka... pelan-pelan aja ya ♥
        </p>
      </section>
    );
  }

  const { score, level, nextLevel, progressInLevel, pointsToNext, breakdown } = relationship;
  const segments = 20;
  const filled = Math.round(progressInLevel * segments);

  return (
    <section className="pixel-card p-5 animate-fade-in-up" aria-label="Affinity dua kucing">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ♥ AFFINITY DUA KUCING ♥
        </h3>
        <span className="font-pixel-body text-lg text-[#B08CA0] leading-none flex-none">
          {score.toLocaleString("id-ID")} poin
        </span>
      </div>

      {/* Dua kucing berdampingan dengan hati di tengah */}
      <div className="flex items-end justify-center gap-1 mb-3" aria-hidden>
        <div className="w-20 sm:w-24 anim-breathe">
          <CatSprite who="sae" expression="blush" flip frameless />
        </div>
        <span className="font-pixel pixel-drift text-[#FF5C97] text-lg pb-8 select-none">♥</span>
        <div className="w-20 sm:w-24 anim-breathe" style={{ animationDelay: "1.2s" }}>
          <CatSprite who="daniel" expression="malu" frameless />
        </div>
      </div>

      <p className="text-center mb-1">
        <span className="font-pixel text-sm sm:text-base text-[#4A3B47] leading-relaxed">
          {level.glyph} {level.label.toUpperCase()} {level.glyph}
        </span>
      </p>
      <p className="font-pixel-body text-center text-xl leading-tight text-[#8A6F80] mb-3">
        {level.description}
      </p>

      {/* Bar progres di dalam level saat ini */}
      <div
        className="flex gap-1 mb-1.5"
        role="progressbar"
        aria-valuenow={Math.round(progressInLevel * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progres menuju ${nextLevel ? nextLevel.label : "Soulmate"}`}
      >
        {Array.from({ length: segments }).map((_, i) => (
          <div
            key={i}
            className="h-3.5 flex-1 border-2 border-[#4A3B47]"
            style={{
              backgroundColor: i < filled ? "#FF5C97" : "#FFE4EE",
              boxShadow:
                i < filled
                  ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                  : "inset 2px 2px 0 rgba(232,217,200,0.7)",
            }}
          />
        ))}
      </div>
      <p className="font-pixel-body text-center text-lg leading-tight text-[#8A6F80] mb-3">
        {nextLevel
          ? `${pointsToNext?.toLocaleString("id-ID")} poin lagi menuju ${nextLevel.label}... pelan-pelan aja, dinikmati prosesnya ♥`
          : "Sudah di level tertinggi ♥ Soulmate — dijaga pelan-pelan aja ya"}
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-center">
        {[
          { label: "Hari dua-duanya aktif", value: breakdown.bothActiveDays },
          { label: "Sesi parallel play", value: breakdown.parallelSessions },
          { label: "Gestur buat dia", value: breakdown.gestures },
          { label: "Hari sinkron 5 menit", value: breakdown.syncedDays },
          { label: "Hari sama-sama kirim note", value: breakdown.notesBothDays },
          { label: "Botol dibuka", value: breakdown.capsuleOpens },
        ].map((s) => (
          <div
            key={s.label}
            className="border-2 border-[#FFC9DE] bg-[#FFF3EC] px-1.5 py-1.5"
          >
            <p className="font-pixel-body text-2xl leading-none text-[#D94F7C]">{s.value}</p>
            <p className="font-pixel-body text-sm leading-tight text-[#8A6F80]">{s.label}</p>
          </div>
        ))}
      </div>

      <p className="font-pixel-body text-center text-base sm:text-lg leading-tight text-[#B08CA0] mt-3">
        Level ini nggak bisa dikejar sendirian ya — dia naik dari respons kalian
        berdua, hari demi hari. Pelan-pelan aja, itu justru indahnya ♥
      </p>
    </section>
  );
}
