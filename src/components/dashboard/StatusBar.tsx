"use client";

import { STATUS_META, type PetStatus } from "@/lib/gameLogic";

const STATUS_ORDER = ["hunger", "happiness", "energy", "cleanliness"] as const;

const STATUS_GLYPH: Record<string, string> = {
  hunger: "◆",
  happiness: "♥",
  energy: "▲",
  cleanliness: "●",
};

/** Bar status gaya pixel: 10 blok persegi, terisi sesuai nilai. */
function PixelSegments({ value, color }: { value: number; color: string }) {
  const filled = Math.round(Math.max(0, Math.min(100, value)) / 10);
  return (
    <div className="flex gap-1" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <div
          key={i}
          className="h-3.5 flex-1 border-2 border-[#33263A]"
          style={{
            backgroundColor: i < filled ? color : "#F4E4D8",
            boxShadow: i < filled ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)" : "inset 2px 2px 0 rgba(140,88,52,0.14)",
          }}
        />
      ))}
    </div>
  );
}

const MOOD_LABEL: Record<string, { label: string; color: string }> = {
  happy: { label: "SENANG ♥", color: "#B83E69" },
  calm: { label: "TENANG", color: "#7D677C" },
  hungry: { label: "LAPAR ◆", color: "#D96B36" },
  sad: { label: "SEDIH ☂", color: "#3C7FA8" },
  lonely: { label: "KANGEN... TEMANI PELAN-PELAN ♥", color: "#3C7FA8" },
  overfull: { label: "KENYANG BANGET ◆ ISTIRAHAT DULU", color: "#D96B36" },
  dirty: { label: "BAU... KOTOR, BUTUH MANDI ●", color: "#2F9A70" },
  tired: { label: "CAPEK ☾", color: "#7B68C9" },
  sleeping: { label: "TIDUR ☾", color: "#7B68C9" },
};

export default function StatusBar({
  status,
  mood,
  variant = "grid",
}: {
  status: PetStatus;
  /** Mood kucing saat ini (termasuk kesepian & kekenyangan). */
  mood?: string;
  /** `rail` = deret vertikal di samping jendela; `grid` = 4 kolom standar. */
  variant?: "grid" | "rail";
}) {
  const moodMeta = mood ? MOOD_LABEL[mood] : undefined;
  const rail = variant === "rail";

  return (
    <div className={rail ? "space-y-2.5" : "space-y-3"}>
      {moodMeta && (
        <div
          role="status"
          className={`border-[3px] border-[#33263A] bg-[#FFF8EC] shadow-[4px_4px_0_#33263A] ${
            rail ? "px-2.5 py-2 text-left" : "px-3 py-2 text-center"
          }`}
        >
          <span className="font-pixel-body text-base leading-none text-[#7D677C] block">
            MOOD KUCING
          </span>
          <span
            className="font-pixel text-[8px] leading-relaxed block mt-1"
            style={{ color: moodMeta.color }}
          >
            {moodMeta.label}
          </span>
        </div>
      )}
      <div className={rail ? "space-y-2" : "grid grid-cols-2 md:grid-cols-4 gap-3"}>
        {STATUS_ORDER.map((key) => {
          const meta = STATUS_META[key];
          const value = status[key];
          const low = value < 30;
          const warn = value < 60;
          const color = low ? "#D9425F" : warn ? "#D98C2B" : meta.color;
          return (
            <div
              key={key}
              className={`bg-[#FFF8EC] border-[3px] border-[#33263A] shadow-[4px_4px_0_#33263A] min-w-0 ${
                rail ? "p-2.5" : "p-2.5 sm:p-3"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-pixel-body text-lg sm:text-xl leading-none text-[#7D677C]">
                  <span style={{ color }}>{STATUS_GLYPH[key]}</span> {meta.label}
                </span>
                <span className="font-pixel text-[10px]" style={{ color }}>
                  {value}
                </span>
              </div>
              <PixelSegments value={value} color={color} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
