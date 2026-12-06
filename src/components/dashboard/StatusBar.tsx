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
          className="h-3.5 flex-1 border-2 border-[#4A3B47]"
          style={{
            backgroundColor: i < filled ? color : "#FFE4EE",
            boxShadow: i < filled ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)" : "inset 2px 2px 0 rgba(232,217,200,0.7)",
          }}
        />
      ))}
    </div>
  );
}

const MOOD_LABEL: Record<string, { label: string; color: string }> = {
  happy: { label: "SENANG ♥", color: "#FF5C97" },
  calm: { label: "TENANG", color: "#8A6F80" },
  hungry: { label: "LAPAR ◆", color: "#FF7043" },
  sad: { label: "SEDIH ☂", color: "#4FA3E0" },
  lonely: { label: "KANGEN... TEMANI PELAN-PELAN ♥", color: "#4FA3E0" },
  overfull: { label: "KENYANG BANGET ◆ ISTIRAHAT DULU", color: "#FF7043" },
  dirty: { label: "BAU... KOTOR, BUTUH MANDI ●", color: "#2BB87E" },
  tired: { label: "CAPEK ☾", color: "#8A63EF" },
  sleeping: { label: "TIDUR ☾", color: "#8A63EF" },
};

export default function StatusBar({
  status,
  mood,
}: {
  status: PetStatus;
  /** Mood kucing saat ini (termasuk kesepian & kekenyangan). */
  mood?: string;
}) {
  const moodMeta = mood ? MOOD_LABEL[mood] : undefined;
  return (
    <div>
      {moodMeta && (
        <p
          role="status"
          className="font-pixel-body text-center text-xl leading-none mb-3"
          style={{ color: moodMeta.color }}
        >
          Mood kucing: <span className="font-pixel text-[10px]">{moodMeta.label}</span>
        </p>
      )}
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {STATUS_ORDER.map((key) => {
        const meta = STATUS_META[key];
        const value = status[key];
        const low = value < 30;
        const warn = value < 60;
        const color = low ? "#F43F5E" : warn ? "#F59E0B" : meta.color;
        return (
          <div
            key={key}
            className="bg-[#FFFBF2] p-2.5 sm:p-3 border-[3px] border-[#4A3B47] shadow-[4px_4px_0_#4A3B47] min-w-0"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-pixel-body text-lg sm:text-xl leading-none text-[#8A6F80]">
                <span style={{ color }}>{STATUS_GLYPH[key]}</span> {meta.label}
              </span>
              <span
                className="font-pixel text-[10px]"
                style={{ color }}
              >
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
