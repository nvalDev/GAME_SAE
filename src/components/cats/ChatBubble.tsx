"use client";

import { EMOTION_META, type NoteEmotion } from "@/lib/emotions";

/**
 * Bubble chat pixel di atas kepala kucing.
 * - Warna border/latar TUNGGAL mengikuti emosi pengirim bila diberikan:
 *   senang=pink, sedih=biru, capek=ungu, malu=oranye.
 * - Ekor segitiga miring khas bubble komik (kotak terotasi dengan border)
 * - Varian "note" (love-note) punya tombol tutup ✕
 */
export default function ChatBubble({
  text,
  variant = "mood",
  align = "left",
  emotion,
  onClose,
}: {
  text: string;
  variant?: "note" | "action" | "mood";
  align?: "left" | "right";
  emotion?: NoteEmotion;
  onClose?: () => void;
}) {
  const meta = emotion ? EMOTION_META[emotion] : null;
  const tint = meta ? meta.bg : undefined;

  return (
    <div
      role={variant === "note" ? "status" : undefined}
      title={text}
      // Mobile: bubble diperkecil (border/padding/shadow/font) agar muat
      // di lebar layar kecil dan tidak tertutup foto di pojok scene.
      className={`relative max-w-full border-2 sm:border-[3px] px-2 py-1.5 sm:px-3 sm:py-2 animate-pop-in ${
        meta
          ? "shadow-[3px_3px_0_#4A3B47] sm:shadow-[4px_4px_0_#4A3B47]"
          : variant === "note"
            ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97] sm:shadow-[4px_4px_0_#FF5C97]"
            : "border-[#4A3B47] bg-white shadow-[3px_3px_0_#4A3B47] sm:shadow-[4px_4px_0_#4A3B47]"
      }`}
      style={
        meta
          ? { borderColor: meta.color, backgroundColor: tint }
          : undefined
      }
    >
      <p className="font-pixel-body text-[15px] leading-[1.12] sm:text-[19px] sm:leading-[1.05] text-[#4A3B47] break-words [overflow-wrap:anywhere] line-clamp-5 sm:line-clamp-none">
        {text}
      </p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pesan"
          title="Tutup pesan"
          className="font-pixel absolute -top-2.5 -right-2.5 w-5 h-5 flex items-center justify-center text-[8px] bg-white border-2 shadow-[2px_2px_0_#4A3B47]"
          style={{
            borderColor: meta ? meta.color : "#FF5C97",
            color: meta ? meta.color : "#D94F7C",
          }}
        >
          ✕
        </button>
      )}
      {/* ekor bubble */}
      <span
        aria-hidden
        className={`absolute -bottom-[7px] sm:-bottom-[9px] w-3 h-3 sm:w-4 sm:h-4 rotate-45 border-b-2 border-r-2 sm:border-b-[3px] sm:border-r-[3px] ${
          meta ? "" : variant === "note" ? "bg-[#FFF0F6] border-[#FF5C97]" : "bg-white border-[#4A3B47]"
        } ${align === "left" ? "left-4 sm:left-6" : "right-4 sm:right-6"}`}
        style={
          meta
            ? { backgroundColor: tint, borderColor: meta.color }
            : undefined
        }
      />
    </div>
  );
}
