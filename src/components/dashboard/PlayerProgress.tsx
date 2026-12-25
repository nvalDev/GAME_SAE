"use client";

import { useEffect, useState } from "react";
import ParentPhoto from "@/components/cats/ParentPhoto";
import { DAILY_COMFORT_LIMITS, DAILY_STRAIN_LIMITS, type PetAction } from "@/lib/constants";
import { computeDailyContribution } from "@/lib/gameLogic";

export interface QuotaEntry {
  action: string;
  /** Pemakaian hari ini — bebas tanpa batas (reset 00.00 WIB). */
  used: number;
  /** Target rutinitas nyaman (bukan batas keras). */
  comfort?: number;
  /** Total aksi ini hari ini (yang dirasakan kucing). */
  totalToday?: number;
}

export interface PlayerStat {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  isCurrentUser: boolean;
  catName?: string | null;
  catPurpose?: string | null;
  isMeTimeMode?: boolean;
  meTimeNote?: string | null;
  joinedAt: string;
  lastSeenAt: string;
  totalInteractions: number;
  todayInteractions: number;
  counts: Record<string, number>;
  todayCounts: Record<string, number>;
  quota: QuotaEntry[];
  /** Total hari ini per aksi (untuk sensitivitas kucing). */
  todayTotals?: Record<string, number>;
  lastAction: string | null;
  lastInteractionAt: string | null;
  emotionToday?: unknown;
}

const ACTION_LABEL: Record<string, { glyph: string; label: string }> = {
  PET: { glyph: "♥", label: "ELUS" },
  FEED: { glyph: "◆", label: "MAKAN" },
  PLAY: { glyph: "★", label: "MAIN" },
  CLEAN: { glyph: "●", label: "MANDI" },
  SLEEP: { glyph: "☾", label: "TIDUR" },
  WAKE: { glyph: "☀", label: "BANGUN" },
  LOVE_NOTE: { glyph: "♡", label: "CATATAN" },
};

function relativeTime(iso: string | null, nowMs: number = Date.now()): string {
  if (!iso) return "belum pernah";
  const diffMs = nowMs - new Date(iso).getTime();
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 5) return "baru saja";
  if (seconds < 60) return `${seconds} detik lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "kemarin";
  return `${days} hari lalu`;
}

/**
 * Kartu statistik SAE — RINGKAS saja (progress = angka & status).
 */
function PlayerCard({ stat }: { stat: PlayerStat }) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [selectedAction, setSelectedAction] = useState<string | null>(null);

  // Jam live untuk status ONLINE/OFFLINE + "terakhir terlihat".
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const whoColor = "#FF5C97";
  const catDisplayName = stat.catName?.trim() || "Kucing SAE";
  const isOnline = nowMs - new Date(stat.lastSeenAt).getTime() < 45 * 1000;

  // Kontribusi HARIAN: kelengkapan rutinitas nyaman hari ini (rata-rata
  // per jenis aksi, dihitung maks sampai batas nyamannya). Satu aksi saja
  // hanya beberapa persen — 100% hanya bila rutin hariannya lengkap seimbang.
  const dailyScore = computeDailyContribution(
    stat.todayCounts ??
      Object.fromEntries(stat.quota.map((q) => [q.action, q.used]))
  );
  const selectedQuota = stat.quota.find((q) => q.action === selectedAction) ?? null;

  return (
    <article className="pixel-card p-4 sm:p-5 animate-fade-in-up min-w-0 transition-transform duration-200 hover:-translate-y-0.5">
      <div
        aria-hidden
        className="-mx-4 sm:-mx-5 -mt-4 sm:-mt-5 mb-3 h-2.5 border-b-2 border-[#33263A]"
        style={{ backgroundColor: whoColor }}
      />
      {/* Header pemain */}
      <div className="flex items-center gap-3 mb-4">
        <ParentPhoto
          who="sae"
          className="pixel-img w-12 h-12 sm:w-14 sm:h-14 flex-none border-[3px] border-[#33263A] shadow-[3px_3px_0_#33263A] object-cover bg-[#FFE4EE]"
        />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 flex-wrap">
            <span className="font-pixel-body text-xl sm:text-2xl leading-none text-[#33263A] truncate">
              {stat.name ?? stat.email}
            </span>
            <span className="font-pixel text-[7px] px-1.5 py-1 border-2 border-[#33263A] flex-none inline-flex items-center gap-1 bg-[#FF5C97] text-white">
              <span className={`w-1.5 h-1.5 ${isOnline ? "bg-[#2BB87E] animate-pulse" : "bg-[#B8AFA9]"}`} />
              KAMU
            </span>
          </p>
          <p className="font-pixel-body text-lg leading-none text-[#B08CA0] truncate mt-0.5">
            {catDisplayName}
          </p>
          <p className="font-pixel-body text-base leading-none mt-1 truncate">
            <span className={isOnline ? "text-[#2BB87E]" : "text-[#B08CA0]"}>
              ● {isOnline ? "ONLINE" : "OFFLINE"}
            </span>
            <span className="text-[#B08CA0]">
              {" · "}
              {stat.isMeTimeMode
                ? `☾ me-time${stat.meTimeNote ? `: ${stat.meTimeNote}` : ""} ♥`
                : stat.lastAction
                  ? `${ACTION_LABEL[stat.lastAction]?.label ?? stat.lastAction} kucingnya · ${relativeTime(stat.lastInteractionAt, nowMs)}`
                  : "belum ngapa-ngapain ♥"}
            </span>
          </p>
        </div>
      </div>

      {/* Kontribusi harian: kelengkapan rutinitas hari ini. */}
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-pixel text-[8px] text-[#8A6F80]">KONTRIBUSI HARI INI</span>
        <span className="font-pixel text-sm leading-none" style={{ color: whoColor }}>
          {Math.round(dailyScore * 100)}%
        </span>
      </div>
      <div
        className="h-3.5 border-2 border-[#33263A] bg-[#FFE4EE] mb-1.5 overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(dailyScore * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Kontribusi hari ini"
      >
        <div
          className="h-full transition-[width] duration-700 ease-out"
          style={{
            width: `${Math.round(dailyScore * 100)}%`,
            backgroundColor: whoColor,
          }}
        />
      </div>
      <p className="font-pixel-body text-base leading-tight text-[#B08CA0] mb-4">
        Total semua aksi: {stat.totalInteractions}×
      </p>

      {/* Aktivitas hari ini per aksi */}
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <span className="font-pixel text-[8px] text-[#8A6F80]">HARI INI</span>
        <span className="font-pixel-body text-xl leading-none text-[#33263A]">
          {stat.todayInteractions} aksi
        </span>
      </div>
      {/* Chips aksi hari ini — ketuk buat lihat detailnya */}
      <div className="grid grid-cols-4 gap-1.5 mb-1.5" role="group" aria-label="Aksi hari ini, ketuk buat detail">
        {stat.quota.map((q) => {
          const meta = ACTION_LABEL[q.action] ?? { glyph: "◆", label: q.action };
          const comfort = q.comfort ?? DAILY_COMFORT_LIMITS[q.action as PetAction] ?? 1;
          const over = q.used > comfort;
          const reached = q.used >= comfort;
          const selected = selectedAction === q.action;
          return (
            <button
              key={q.action}
              type="button"
              onClick={() => setSelectedAction(selected ? null : q.action)}
              aria-pressed={selected}
              title={`${meta.label}: ${q.used}× hari ini (target nyaman ${comfort}×)`}
              className={`border-2 px-1.5 py-1.5 text-center transition-all duration-150 active:translate-y-0.5 ${
                selected
                  ? "bg-[#FF5C97] text-white border-[#33263A] shadow-[2px_2px_0_#33263A]"
                  : over
                    ? "bg-[#FFF3D6] border-[#F59E0B] text-[#92400E]"
                    : reached
                      ? "bg-[#FFF0F6] border-[#FF5C97] text-[#9B1C31]"
                      : "bg-white border-[#FFC9DE] text-[#33263A]"
              }`}
            >
              <span className="block font-pixel-body text-sm leading-none truncate">
                {meta.glyph} {meta.label}
              </span>
              <span className="block font-pixel text-[10px] leading-tight mt-0.5">
                {q.used}×<span className="opacity-60 text-[8px]">/{comfort}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="font-pixel-body text-base leading-tight text-[#8A6F80] mb-4 min-h-6">
        {selectedQuota
          ? (() => {
              const q = selectedQuota;
              const comfort = q.comfort ?? DAILY_COMFORT_LIMITS[q.action as PetAction] ?? 1;
              const total = q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used;
              const strain = DAILY_STRAIN_LIMITS[q.action as PetAction];
              const strainNote =
                strain !== undefined && total >= strain
                  ? " · kucingnya lagi pengen jeda dulu ya"
                  : "";
              return `${ACTION_LABEL[q.action]?.label ?? q.action}: ${q.used}× hari ini (target nyaman ${comfort}×)${strainNote}`;
            })()
          : "Ketuk salah satu aksi buat lihat detailnya ♥"}
      </p>

      {/* Peringatan sensitivitas: total aksi hari ini sudah melewati batas nyaman kucing */}
      {(() => {
        const sensitive = stat.quota.filter((q) => {
          const total = q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used;
          const strainLimit = DAILY_STRAIN_LIMITS[q.action as PetAction];
          return strainLimit !== undefined && total >= strainLimit;
        });
        if (sensitive.length === 0) return null;
        return (
          <p
            role="status"
            className="font-pixel-body text-lg leading-tight text-[#92400E] bg-[#FFF3D6] border-2 border-[#F59E0B] px-2.5 py-2 mb-4"
          >
            ⚠ Kucingnya minta jeda dulu:{" "}
            {sensitive
              .map(
                (q) =>
                  `${ACTION_LABEL[q.action]?.label ?? q.action} (${q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used}×)`
              )
              .join(", ")}
            {" "}— pelan-pelan aja ya ♥
          </p>
        );
      })()}

      <p className="font-pixel-body text-base leading-tight text-[#B08CA0] truncate">
        ♥ Terakhir:{" "}
        <span className="text-[#33263A]">
          {stat.lastAction
            ? `${ACTION_LABEL[stat.lastAction]?.label ?? stat.lastAction} · ${relativeTime(stat.lastInteractionAt, nowMs)}`
            : "belum pernah"}
        </span>{" "}
        · aktif {relativeTime(stat.lastSeenAt, nowMs)} (
        {new Date(stat.lastSeenAt).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        })}
        )
      </p>
    </article>
  );
}

export default function PlayerProgress({
  playerStats,
  quotaResetAt,
}: {
  playerStats: PlayerStat[];
  mood: string;
  sleeping: boolean;
  quotaResetAt?: string | null;
}) {
  const ordered = [...playerStats].sort((a, b) =>
    a.isCurrentUser === b.isCurrentUser ? 0 : a.isCurrentUser ? -1 : 1
  );

  return (
    <section aria-label="Progress SAE">
      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-end sm:justify-between mb-3 px-1">
        <h3 className="font-pixel text-[11px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ♥ HARI INI — KAMU ♥
        </h3>
        {quotaResetAt && (
          <span className="font-pixel-body text-lg text-[#B08CA0] leading-none">
            Hitungan hari ini reset{" "}
            {new Date(quotaResetAt).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            WIB
          </span>
        )}
      </div>

      {ordered.length === 0 ? (
        <div className="pixel-card p-5 font-pixel-body text-xl text-[#8A6F80]">
          Memuat progress... ♥
        </div>
      ) : (
        <div className="max-w-2xl">
          {ordered.map((stat) => (
            <PlayerCard key={stat.userId} stat={stat} />
          ))}
        </div>
      )}
    </section>
  );
}
