"use client";

/**
 * Hari kebersamaan — dibuat sesimpel mungkin: satu angka besar, satu bar.
 * Milestone yang DIKETAHUI hanya 1 & 3 tahun — tujuan akhir (6 tahun)
 * SENGAJA dirahasiakan: tidak ada angka total untuk ujung itu.
 */
export default function ProgressTracker({ daysTogether }: { daysTogether: number }) {
  const SECRET_END = 2190; // internal saja — tidak pernah ditampilkan

  let segStart = 0;
  let segEnd = 365;
  if (daysTogether >= 1095) {
    segStart = 1095;
    segEnd = SECRET_END;
  } else if (daysTogether >= 365) {
    segStart = 365;
    segEnd = 1095;
  }

  const progress = Math.min(
    1,
    Math.max(0, (daysTogether - segStart) / (segEnd - segStart))
  );
  const remaining = Math.max(0, segEnd - daysTogether);
  const fillBg =
    segStart >= 1095
      ? "repeating-linear-gradient(45deg, #8A63EF 0px, #8A63EF 8px, #A183F5 8px, #A183F5 16px)"
      : "repeating-linear-gradient(45deg, #FF5C97 0px, #FF5C97 8px, #FF8F5E 8px, #FF8F5E 16px)";

  return (
    <div className="pixel-card p-3 sm:p-4 animate-fade-in-up text-center">
      <p className="font-pixel text-[9px] text-[#B08CA0] leading-relaxed">♥ HARI BERSAMA</p>
      <p className="font-pixel pixel-title-shadow text-[#FF5C97] text-2xl sm:text-3xl leading-[1.5] mt-1">
        {daysTogether.toLocaleString("id-ID")}{" "}
        <span className="text-sm sm:text-base">HARI</span>
      </p>
      <div
        className="h-3.5 border-2 border-[#33263A] bg-[#FFE4EE] overflow-hidden mt-2"
        role="progressbar"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progress menuju milestone berikutnya"
      >
        <div
          className="h-full transition-[width] duration-700 ease-out"
          style={{ width: `${Math.round(progress * 100)}%`, background: fillBg }}
        />
      </div>
      <p className="font-pixel-body text-lg leading-none text-[#8A6F80] mt-1.5">
        {segStart >= 1095 ? "✦" : `${remaining.toLocaleString("id-ID")}h`}
      </p>
    </div>
  );
}
