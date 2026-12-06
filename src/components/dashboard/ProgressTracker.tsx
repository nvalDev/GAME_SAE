"use client";

/**
 * Progress kebersamaan.
 * Milestone yang DIKETAHUI hanya 1 & 3 tahun — tujuan akhir
 * (6 tahun) SENGAJA dirahasiakan: tidak ada angka total,
 * labelnya hanya "?????".
 */
export default function ProgressTracker({ daysTogether }: { daysTogether: number }) {
  const KNOWN_MILESTONES = [365, 1095];
  const SECRET_END = 2190; // internal saja — tidak pernah ditampilkan

  let segStart = 0;
  let segEnd = 365;
  let nextLabel = `Next: 365 days`;

  if (daysTogether >= 1095) {
    segStart = 1095;
    segEnd = SECRET_END;
    nextLabel = "Next: ????? (rahasia)";
  } else if (daysTogether >= 365) {
    segStart = 365;
    segEnd = 1095;
    nextLabel = "Next: 1.095 days";
  }

  const progress = Math.min(
    1,
    Math.max(0, (daysTogether - segStart) / (segEnd - segStart))
  );

  const years = daysTogether / 365;
  const yearsLabel =
    years >= 1 ? `${years.toFixed(1)} tahun` : `${Math.round(daysTogether)} hari`;

  const SEGMENTS = 24;
  const filled = Math.round(progress * SEGMENTS);

  return (
    <div className="pixel-card p-5 animate-fade-in-up">
      <div className="flex items-center justify-between mb-3 gap-2">
        <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ♥ PROGRESS KEABADIAN
        </h3>
        <span className="font-pixel-body text-lg text-[#B08CA0] leading-none flex-none">
          {years >= 1 ? "Love in years" : "Love in days"}
        </span>
      </div>
      <div className="font-pixel-body flex flex-wrap gap-x-3 gap-y-1 justify-between text-xl text-[#8A6F80] mb-2 leading-none">
        <span>Day {daysTogether.toLocaleString()} bersama</span>
        <span>{nextLabel}</span>
      </div>
      {/* Bar tersegmentasi gaya pixel (bukan gradient mulus) */}
      <div className="flex gap-1" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress menuju milestone berikutnya">
        {Array.from({ length: SEGMENTS }).map((_, i) => {
          const active = i < filled;
          const hue = segStart >= 1095 ? "#8A63EF" : i > SEGMENTS * 0.33 ? "#FF5C97" : "#FF8F5E";
          return (
            <div
              key={i}
              className="h-4 flex-1 border-2 border-[#4A3B47]"
              style={{
                backgroundColor: active ? hue : segStart >= 1095 ? "#E4DEFF" : "#FFE4EE",
                boxShadow: active
                  ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                  : "inset 2px 2px 0 rgba(232,217,200,0.7)",
              }}
            />
          );
        })}
      </div>
      <div className="mt-3 text-center font-pixel-body text-xl text-[#8A6F80] leading-tight">
        {daysTogether >= 1095
          ? "Masih berjalan bersama menuju tujuan akhir yang masih RAHSIA... ♥"
          : `Menjemput kucing ${yearsLabel} lagi menuju milestone berikutnya.`}
      </div>
    </div>
  );
}
