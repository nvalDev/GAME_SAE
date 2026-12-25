"use client";

import { DAILY_STRAIN_LIMITS } from "@/lib/constants";

export type ActionType = "PET" | "FEED" | "PLAY" | "CLEAN" | "SLEEP" | "WAKE";

/** Ikon glif teks pixel + label pendek: satu kata per tombol, tanpa penjelasan. */
const ACTIONS: { type: ActionType; label: string; glyph: string; hint: string; bg: string }[] = [
  { type: "PET", label: "ELUS", glyph: "♥", hint: "Elus", bg: "bg-[#EE6B98]" },
  { type: "FEED", label: "MAKAN", glyph: "◆", hint: "Makan", bg: "bg-[#F08A5D]" },
  { type: "PLAY", label: "MAIN", glyph: "★", hint: "Main", bg: "bg-[#8C7BE3]" },
  { type: "CLEAN", label: "MANDI", glyph: "●", hint: "Mandi", bg: "bg-[#59B98C]" },
  { type: "SLEEP", label: "TIDUR", glyph: "☾", hint: "Tidur", bg: "bg-[#5B82C9]" },
];

const WAKE_ACTION: (typeof ACTIONS)[number] = {
  type: "WAKE",
  label: "BANGUN",
  glyph: "☀",
  hint: "Bangunkan",
  bg: "bg-[#F6C667]",
};

/**
 * Nampan perawatan: satu kunci utama ELUS yang besar + empat kunci
 * pendukung 2×2. Jeda ditandai dengan warna & titik, bukan kalimat panjang.
 */
export default function ActionButtons({
  sleeping,
  activeAction,
  onAction,
  todayTotals,
}: {
  sleeping: boolean;
  activeAction?: string | null;
  onAction: (action: ActionType) => void;
  todayTotals?: Partial<Record<ActionType, number>>;
}) {
  const strainingOf = (type: ActionType) =>
    (todayTotals?.[type] ?? 0) >= DAILY_STRAIN_LIMITS[type];

  // Selalu tepat 5 tombol: saat tidur, BANGUN menggantikan TIDUR.
  const visible = sleeping ? [...ACTIONS.slice(0, 4), WAKE_ACTION] : ACTIONS;
  const primary = visible[0];
  const others = visible.slice(1);

  const renderKey = (a: (typeof ACTIONS)[number], big = false) => {
    const straining = strainingOf(a.type);
    const disabled = sleeping && a.type !== "WAKE";
    const lightKey = a.type === "WAKE";
    return (
      <button
        key={a.type}
        onClick={() => onAction(a.type)}
        disabled={disabled}
        title={straining ? `${a.hint} · kucing minta jeda` : a.hint}
        aria-label={straining ? `${a.hint}, kucing minta jeda` : a.hint}
        className={`care-key flex flex-col items-center justify-center text-center ${
          big
            ? "col-span-2 sm:col-span-1 gap-1.5 py-3 sm:py-4 px-2"
            : "gap-1 py-2 sm:py-2.5 px-1"
        } ${disabled ? "" : a.bg} ${
          lightKey ? "text-[#33263A]" : "text-white"
        } ${straining ? "saturate-[.55] brightness-[.92]" : ""} ${
          activeAction === a.type ? "care-key--active" : ""
        }`}
      >
        <span
          aria-hidden
          className={`font-pixel leading-none ${big ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"}`}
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
        {straining && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 w-2 h-2 border border-[#33263A] bg-[#FDE68A]"
          />
        )}
      </button>
    );
  };

  return (
    <div className="care-tray p-2.5 sm:p-3">
      <div className="grid grid-cols-6 sm:grid-cols-[1.1fr_1fr] gap-2 sm:gap-2.5">
        {renderKey(primary, true)}
        <div className="col-span-4 sm:col-span-1 grid grid-cols-2 gap-2 sm:gap-2.5">
          {others.map((a) => renderKey(a))}
        </div>
      </div>
    </div>
  );
}
