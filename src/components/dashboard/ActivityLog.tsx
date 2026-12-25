"use client";

import { useEffect, useRef, useState } from "react";
import { EMOTION_META, isNoteEmotion } from "@/lib/emotions";

export interface ActivityLog {
  id: string;
  action: string;
  emotion?: string | null;
  message?: string | null;
  audioUrl?: string | null;
  createdAt: string | Date;
  user?: { id: string; name: string | null } | null;
}

const ACTION_META: Record<string, { glyph: string; text: (actor: string) => string }> = {
  PET: { glyph: "♥", text: (actor) => `${actor} baru saja mengelus kucingnya ♥` },
  FEED: { glyph: "◆", text: (actor) => `${actor} baru saja memberi makan kucingnya ♥` },
  PLAY: { glyph: "★", text: (actor) => `${actor} baru saja bermain bareng kucingnya ♥` },
  CLEAN: { glyph: "●", text: (actor) => `${actor} baru saja memandikan kucingnya ♥` },
  SLEEP: { glyph: "☾", text: (actor) => `${actor} baru saja menidurkan kucingnya ♥` },
  WAKE: { glyph: "☀", text: (actor) => `${actor} baru saja menghangatkan kucingnya ♥` },
  LOVE_NOTE: { glyph: "♥", text: (actor) => `${actor} menulis catatan kecil` },
  TIME_CAPSULE: { glyph: "♥", text: (actor) => `${actor} menyimpan botol pesan buat dirinya di masa depan ♥` },
};

export function formatActivity(action: string, actorName: string | null): string {
  const meta = ACTION_META[action] ?? ACTION_META.PET;
  return meta.text(actorName ?? "SAE");
}

/** Waktu relatif ringkas untuk baris log ("baru saja", "5 mnt lalu", ...). */
function relativeLogTime(iso: string | Date, nowMs: number): string {
  const diffMs = nowMs - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "baru saja";
  const sec = Math.floor(diffMs / 1000);
  if (sec < 45) return "baru saja";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} mnt lalu`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} jam lalu`;
  const day = Math.floor(hour / 24);
  if (day === 1) return "kemarin";
  return `${day} hari lalu`;
}

export default function ActivityLog({ logs }: { logs: ActivityLog[] }) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // Waktu relatif tetap segar tanpa menunggu log baru (tiap 30 detik).
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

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
        {logs.map((log, idx) => {
          const createdMs = new Date(log.createdAt).getTime();
          const isNew =
            idx === 0 && Number.isFinite(createdMs) && nowMs - createdMs < 2 * 60_000;
          return (
            <div
              key={log.id}
              className={`flex items-start gap-2 font-pixel-body text-lg leading-tight px-3 py-2 border-2 shadow-[inset_2px_2px_0_rgba(255,255,255,0.6)] animate-fade-in-up ${
                isNew
                  ? "bg-[#E2F8EE] border-[#2BB87E] text-[#14532d]"
                  : "bg-[#FFF3EC] border-[#FFC9DE] text-[#8A6F80]"
              }`}
            >
              <span className="flex-1 min-w-0">
                {formatActivity(log.action, log.user?.name ?? "SAE")}
                {log.action === "LOVE_NOTE" && isNoteEmotion(log.emotion) && (
                  <span style={{ color: EMOTION_META[log.emotion].color }}>
                    {" "}· {EMOTION_META[log.emotion].glyph} {EMOTION_META[log.emotion].label}
                  </span>
                )}
              </span>
              <span className="flex-none text-right">
                {isNew && (
                  <span className="block font-pixel text-[7px] leading-none text-[#2BB87E]">
                    BARU
                  </span>
                )}
                <span className="block text-sm leading-tight text-[#B08CA0]">
                  {relativeLogTime(log.createdAt, nowMs)}
                </span>
              </span>
            </div>
          );
        })}
        <div />
      </div>
    </div>
  );
}
