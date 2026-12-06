"use client";

import { DAILY_STRAIN_LIMITS } from "@/lib/constants";

export type ActionType = "PET" | "FEED" | "PLAY" | "CLEAN" | "SLEEP" | "WAKE";

/** Ikon memakai glif teks pixel (bukan emoji) agar konsisten serba-pixel. */
const ACTIONS: { type: ActionType; label: string; glyph: string; hint: string; bg: string }[] = [
  { type: "PET", label: "DIELUS", glyph: "♥", hint: "Petting = purr", bg: "bg-[#FF5C97]" },
  { type: "FEED", label: "MAKAN", glyph: "◆", hint: "Feed", bg: "bg-[#FF8F5E]" },
  { type: "PLAY", label: "MAIN", glyph: "★", hint: "Play", bg: "bg-[#A183F5]" },
  { type: "CLEAN", label: "MANDI", glyph: "●", hint: "Clean", bg: "bg-[#54D199]" },
  { type: "SLEEP", label: "TIDUR", glyph: "☾", hint: "Sleep", bg: "bg-[#8A63EF]" },
];

const WAKE_ACTION: (typeof ACTIONS)[number] = {
  type: "WAKE",
  label: "BANGUN",
  glyph: "☀",
  hint: "Bangunkan",
  bg: "bg-[#FFB184]",
};

export default function ActionButtons({
  sleeping,
  onAction,
  todayCounts,
  todayTotals,
}: {
  sleeping: boolean;
  onAction: (action: ActionType) => void;
  /** Jumlah pemakaian hari ini per aksi (milik pemain yang sedang login). */
  todayCounts?: Partial<Record<ActionType, number>>;
  /** Total hari ini per aksi dari kedua pemain — yang dirasakan kucing. */
  todayTotals?: Partial<Record<ActionType, number>>;
}) {
  const usedOf = (type: ActionType) => todayCounts?.[type] ?? 0;
  // Tanpa batas aktivitas: tombol tidak pernah terkunci kuota (kecuali
  // state tidur). Total berdua yang berlebihan hanya membuat kucing
  // sebal — efek menurun dan bisa menurunkan stat (lihat gameLogic).
  const strainingOf = (type: ActionType) =>
    (todayTotals?.[type] ?? 0) >= DAILY_STRAIN_LIMITS[type];

  // Selalu tepat 5 tombol: saat tidur, BANGUN menggantikan TIDUR di slot yang sama.
  const visible = sleeping
    ? [...ACTIONS.slice(0, 4), WAKE_ACTION]
    : ACTIONS;

  return (
    <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
      {visible.map((a) => {
        const straining = strainingOf(a.type);
        const disabled = sleeping && a.type !== "WAKE";
        return (
          <button
            key={a.type}
            onClick={() => onAction(a.type)}
            disabled={disabled}
            title={`${a.hint} — hari ini ${usedOf(a.type)}× (bebas, tanpa batas)${
              straining
                ? ` · total berdua ${todayTotals?.[a.type] ?? 0}× hari ini, kucingnya lagi minta jeda — efeknya pelan-pelan menurun kalau dipaksa`
                : ""
            }`}
            className={`flex flex-col items-center gap-1 py-2.5 sm:py-3 px-0.5 sm:px-1 border-[3px] border-[#4A3B47] ${
              disabled
                ? "bg-[#EDE7E2] text-[#B8AFA9] cursor-not-allowed shadow-[0_3px_0_#4A3B47]"
                : `pixel-btn ${a.bg} text-white${straining ? " saturate-[.55] brightness-[.85]" : ""}`
            }`}
          >
            <span className={`font-pixel text-base sm:text-lg leading-none ${straining ? "text-[#FDE68A]" : ""}`}>
              {a.glyph}
            </span>
            <span className="font-pixel text-[7px] sm:text-[9px] leading-relaxed text-center">
              {a.label}
            </span>
            <span className="font-pixel-body text-[11px] sm:text-base leading-none">
              ×{usedOf(a.type)} hari ini
              {straining ? " · SEBAL?" : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}
