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
          className="h-3 flex-1 border-2 border-[#33263A] transition-colors duration-300"
          style={{
            backgroundColor: i < filled ? color : "#F4E4D8",
            boxShadow: i < filled ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)" : "inset 2px 2px 0 rgba(140,88,52,0.14)",
          }}
        />
      ))}
    </div>
  );
}

/** Mood ringkas — perasaan lembut tampil di bubble kucing, bukan di sini. */
const MOOD_LABEL: Record<string, { label: string; color: string }> = {
  happy: { label: "SENANG ♥", color: "#B83E69" },
  calm: { label: "TENANG", color: "#7D677C" },
  hungry: { label: "LAPAR ◆", color: "#D96B36" },
  sad: { label: "SEDIH ☂", color: "#3C7FA8" },
  lonely: { label: "KANGEN ♥", color: "#3C7FA8" },
  overfull: { label: "KENYANG ◆", color: "#D96B36" },
  dirty: { label: "KOTOR ●", color: "#2F9A70" },
  tired: { label: "CAPEK ☾", color: "#7B68C9" },
  sleeping: { label: "TIDUR ☾", color: "#7B68C9" },
};

export default function StatusBar({
  status,
  mood,
  variant = "grid",
}: {
  status: PetStatus;
  mood?: string;
  variant?: "grid" | "rail";
}) {
  const moodMeta = mood ? MOOD_LABEL[mood] : undefined;
  const rail = variant === "rail";

  return (
    <div className={rail ? "space-y-2" : "space-y-2"}>
      <div className={rail ? "space-y-2" : "grid grid-cols-2 md:grid-cols-4 gap-2"}>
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
                rail ? "p-2" : "p-2 sm:p-2.5"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-pixel-body text-lg sm:text-xl leading-none text-[#7D677C] truncate">
                  <span style={{ color }}>{STATUS_GLYPH[key]}</span> {meta.label}
                </span>
                <span className={`font-pixel text-[10px] flex-none ${low ? "stat-low" : ""}`} style={{ color }}>
                  {value}
                </span>
              </div>
              <PixelSegments value={value} color={color} />
            </div>
          );
        })}
      </div>
      {moodMeta && (
        <div className="flex justify-end">
          <span
            role="status"
            className="font-pixel text-[8px] leading-none px-2.5 py-1.5 border-2 border-[#33263A] bg-[#FFF8EC] shadow-[2px_2px_0_#33263A]"
            style={{ color: moodMeta.color }}
          >
            {moodMeta.label}
          </span>
        </div>
      )}
    </div>
  );
}
