"use client";

import { useEffect, useRef } from "react";
import { formatActivity, type ActivityLog } from "./PartnerPanel";
import { EMOTION_META, isNoteEmotion } from "@/lib/emotions";

export default function ActivityLog({ logs }: { logs: ActivityLog[] }) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(false);

  // Scroll HANYA di dalam kotak log (tidak pernah menggeser halaman).
  // Pertama kali: langsung ke bawah. Sesudahnya: hanya jika pengguna
  // memang sedang dekat bawah (tidak mengganggu yang sedang scroll ke atas).
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [logs.length]);

  return (
    <div className="pixel-card p-5 animate-fade-in-up h-full flex flex-col">
      <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] mb-4 leading-relaxed">
        ◆ LIVE ACTIVITY LOG
      </h3>
      <div
        ref={listRef}
        className="max-h-56 lg:max-h-none lg:flex-1 overflow-y-auto overscroll-contain space-y-2 pr-1"
      >
        {logs.length === 0 && (
          <p className="font-pixel-body text-xl text-[#B08CA0]">
            Belum ada aktivitas. Yuk elus kucingnya! ♥
          </p>
        )}
        {logs.map((log) => (
          <div
            key={log.id}
            className="font-pixel-body text-xl leading-tight text-[#8A6F80] bg-[#FFF3EC] border-2 border-[#FFC9DE] shadow-[inset_2px_2px_0_#FFE4EE] px-3 py-1.5 animate-fade-in-up"
          >
            <span>
              {formatActivity(log.action, log.user?.name ?? "Seseorang", "Emeng")}
              {log.action === "LOVE_NOTE" && isNoteEmotion(log.emotion) && (
                <span style={{ color: EMOTION_META[log.emotion].color }}>
                  {" "}· {EMOTION_META[log.emotion].glyph} {EMOTION_META[log.emotion].label}
                </span>
              )}
            </span>
          </div>
        ))}
        <div />
      </div>
    </div>
  );
}
