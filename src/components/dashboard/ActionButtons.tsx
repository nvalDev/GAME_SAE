"use client";

import { DAILY_STRAIN_LIMITS } from "@/lib/constants";

export type ActionType = "PET" | "FEED" | "PLAY" | "CLEAN" | "SLEEP" | "WAKE";

/** Ikon memakai glif teks pixel (bukan emoji) agar konsisten serba-pixel. */
const ACTIONS: { type: ActionType; label: string; glyph: string; hint: string; bg: string }[] = [
  { type: "PET", label: "DIELUS", glyph: "♥", hint: "Petting = purr", bg: "bg-[#EE6B98]" },
  { type: "FEED", label: "MAKAN", glyph: "◆", hint: "Feed", bg: "bg-[#F08A5D]" },
  { type: "PLAY", label: "MAIN", glyph: "★", hint: "Play", bg: "bg-[#8C7BE3]" },
  { type: "CLEAN", label: "MANDI", glyph: "●", hint: "Clean", bg: "bg-[#59B98C]" },
  { type: "SLEEP", label: "TIDUR", glyph: "☾", hint: "Sleep", bg: "bg-[#5B82C9]" },
];

const WAKE_ACTION: (typeof ACTIONS)[number] = {
  type: "WAKE",
  label: "BANGUN",
  glyph: "☀",
  hint: "Bangunkan",
  bg: "bg-[#F6C667]",
};

/**
 * Nampan tombol perawatan: satu kunci utama DIELUS yang besar + empat kunci
 * pendukung tersusun 2×2 di kanan (mobile: 2 + 1 + 1 + 1 + 1 dalam 6 kolom).
 * Tidak lagi baris 5 tombol seragam yang kaku.
 */
export default function ActionButtons({
  sleeping,
  onAction,
  todayCounts,
  todayTotals,
}: {
  sleeping: boolean;
  onAction: (action: ActionType) => void;
  /** Jumlah pemakaian hari ini per aksi (milik SAE). */
  todayCounts?: Partial<Record<ActionType, number>>;
  /** Total hari ini per aksi — yang dirasakan kucing. */
  todayTotals?: Partial<Record<ActionType, number>>;
}) {
  const usedOf = (type: ActionType) => todayCounts?.[type] ?? 0;
  // Tanpa batas aktivitas: tombol tidak pernah terkunci kuota (kecuali
  // state tidur). Aksi yang berlebihan hanya membuat kucing
  // sebal — efek menurun dan bisa menurunkan stat (lihat gameLogic).
  const strainingOf = (type: ActionType) =>
    (todayTotals?.[type] ?? 0) >= DAILY_STRAIN_LIMITS[type];

  // Selalu tepat 5 tombol: saat tidur, BANGUN menggantikan TIDUR.
  const visible = sleeping ? [...ACTIONS.slice(0, 4), WAKE_ACTION] : ACTIONS;
  const primary = visible[0];
  const others = visible.slice(1);
  const totalToday = visible.reduce((sum, a) => sum + usedOf(a.type), 0);

  const renderKey = (a: (typeof ACTIONS)[number], big = false) => {
    const straining = strainingOf(a.type);
    const disabled = sleeping && a.type !== "WAKE";
    const lightKey = a.type === "WAKE";
    return (
      <button
        key={a.type}
        onClick={() => onAction(a.type)}
        disabled={disabled}
        title={`${a.hint} — hari ini ${usedOf(a.type)}× (bebas, tanpa batas)${
          straining
            ? ` · total ${todayTotals?.[a.type] ?? 0}× hari ini, kucingnya lagi minta jeda — efeknya pelan-pelan menurun kalau dipaksa`
            : ""
        }`}
        className={`care-key flex flex-col items-center justify-center text-center ${
          big
            ? "col-span-2 sm:col-span-1 gap-2 py-3 sm:py-4 px-2"
            : "gap-1 py-2 sm:py-2.5 px-1"
        } ${disabled ? "" : a.bg} ${
          lightKey ? "text-[#33263A]" : "text-white"
        } ${straining ? "saturate-[.6] brightness-[.9]" : ""}`}
      >
        <span
          aria-hidden
          className={`font-pixel leading-none ${big ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"} ${
            straining ? "text-[#FDE68A]" : ""
          }`}
        >
          {a.glyph}
        </span>
        <span
          className={`font-pixel leading-relaxed ${
            big ? "text-[9px] sm:text-[11px]" : "text-[7px] sm:text-[9px]"
          }`}
        >
          {a.label}
        </span>
        {big && (
          <span className="font-pixel-body text-sm sm:text-base leading-none opacity-90 hidden sm:block">
            tepuk &amp; geser pelan ♥
          </span>
        )}
        <span className="font-pixel-body text-[12px] sm:text-base leading-none opacity-95">
          ×{usedOf(a.type)}
          {straining ? " · JEDA?" : ""}
        </span>
      </button>
    );
  };

  return (
    <div className="care-tray p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
        <p className="font-pixel text-[8px] sm:text-[9px] text-[#FFF3E2] leading-relaxed">
          ♥ NAMPAN PERAWATAN
        </p>
        <p className="font-pixel-body text-base leading-none text-[#F5DCC4]">
          {totalToday} aksi hari ini · bebas tanpa batas
        </p>
      </div>
      <div className="grid grid-cols-6 sm:grid-cols-[1.1fr_1fr] gap-2 sm:gap-3">
        {renderKey(primary, true)}
        <div className="col-span-4 sm:col-span-1 grid grid-cols-2 gap-2 sm:gap-2.5">
          {others.map((a) => renderKey(a))}
        </div>
      </div>
    </div>
  );
}
