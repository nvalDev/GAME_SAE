"use client";

import { useEffect, useState } from "react";
import ParentPhoto from "@/components/cats/ParentPhoto";
import { DAILY_COMFORT_LIMITS, DAILY_STRAIN_LIMITS, type PetAction } from "@/lib/constants";
import { computeDailyContribution } from "@/lib/gameLogic";

export interface QuotaEntry {
  action: string;
  used: number;
  comfort?: number;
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

function PlayerCard({ stat }: { stat: PlayerStat }) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [selectedAction, setSelectedAction] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const catDisplayName = stat.catName?.trim() || "Kucing SAE";
  const isOnline = nowMs - new Date(stat.lastSeenAt).getTime() < 45 * 1000;

  const dailyScore = computeDailyContribution(
    stat.todayCounts ?? Object.fromEntries(stat.quota.map((q) => [q.action, q.used]))
  );
  const selectedQuota = stat.quota.find((q) => q.action === selectedAction) ?? null;

  const sensitive = stat.quota.filter((q) => {
    const total = q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used;
    const limit = DAILY_STRAIN_LIMITS[q.action as PetAction];
    return limit !== undefined && total >= limit;
  });

  return (
    <article className="pixel-card p-3 sm:p-4 animate-fade-in-up">
      {/* Header: foto, nama, titik aktif */}
      <div className="flex items-center gap-2.5 mb-3">
        <ParentPhoto
          who="sae"
          className="pixel-img w-11 h-11 flex-none border-[3px] border-[#33263A] shadow-[3px_3px_0_#33263A] object-cover bg-[#FFE4EE]"
        />
        <div className="min-w-0 flex-1">
          <p className="font-pixel-body text-xl leading-none text-[#33263A] truncate">
            {stat.name ?? stat.email}
          </p>
          <p className="font-pixel-body text-base leading-none text-[#B08CA0] truncate mt-0.5">
            {stat.isMeTimeMode ? `☾ ${stat.meTimeNote ?? "me-time"}` : catDisplayName}
          </p>
        </div>
        <span
          aria-label={isOnline ? "Aktif" : "Tidak aktif"}
          className={`w-2.5 h-2.5 border-2 border-[#33263A] flex-none ${
            isOnline ? "bg-[#2BB87E]" : "bg-[#B8AFA9]"
          }`}
        />
      </div>

      {/* Kontribusi harian */}
      <div className="flex items-baseline justify-between mb-1">
        <span className="font-pixel text-[8px] text-[#8A6F80]">♥</span>
        <span className="font-pixel text-sm leading-none text-[#FF5C97]">
          {Math.round(dailyScore * 100)}%
        </span>
      </div>
      <div
        className="h-3 border-2 border-[#33263A] bg-[#FFE4EE] overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(dailyScore * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Rutinitas hari ini"
      >
        <div
          className="h-full transition-[width] duration-700 ease-out bg-[#FF5C97]"
          style={{ width: `${Math.round(dailyScore * 100)}%` }}
        />
      </div>

      {/* Aksi hari ini — ketuk untuk detail */}
      <div className="grid grid-cols-4 gap-1.5 mt-3" role="group" aria-label="Aksi hari ini">
        {stat.quota.map((q) => {
          const meta = ACTION_LABEL[q.action] ?? { glyph: "◆", label: q.action };
          const comfort = q.comfort ?? DAILY_COMFORT_LIMITS[q.action as PetAction] ?? 1;
          const over = q.used > comfort;
          const selected = selectedAction === q.action;
          return (
            <button
              key={q.action}
              type="button"
              onClick={() => setSelectedAction(selected ? null : q.action)}
              aria-pressed={selected}
              title={`${meta.label} ${q.used}/${comfort}`}
              className={`border-2 px-1.5 py-1.5 text-center transition-all active:translate-y-0.5 ${
                selected
                  ? "bg-[#FF5C97] text-white border-[#33263A]"
                  : over
                    ? "bg-[#FFF3D6] border-[#F59E0B] text-[#92400E]"
                    : q.used >= comfort
                      ? "bg-[#FFF0F6] border-[#FF5C97] text-[#9B1C31]"
                      : "bg-white border-[#FFC9DE] text-[#33263A]"
              }`}
            >
              <span className="block font-pixel-body text-sm leading-none truncate">
                {meta.glyph} {meta.label}
              </span>
              <span className="block font-pixel text-[10px] leading-tight mt-0.5">
                {q.used}
              </span>
            </button>
          );
        })}
      </div>
      {selectedQuota && (
        <p className="font-pixel-body text-base text-[#8A6F80] mt-1.5">
          {ACTION_LABEL[selectedQuota.action]?.label ?? selectedQuota.action} · {selectedQuota.used}×
        </p>
      )}

      {sensitive.length > 0 && (
        <p
          role="status"
          className="font-pixel text-[8px] text-[#92400E] bg-[#FFF3D6] border-2 border-[#F59E0B] px-2 py-1.5 mt-2"
        >
          ⚠ {sensitive.map((q) => ACTION_LABEL[q.action]?.label ?? q.action).join(" · ")}
        </p>
      )}
    </article>
  );
}

export default function PlayerProgress({
  playerStats,
}: {
  playerStats: PlayerStat[];
  mood: string;
  sleeping: boolean;
  quotaResetAt?: string | null;
}) {
  return (
    <section aria-label="Progress SAE" className="max-w-2xl">
      {playerStats.length === 0 ? (
        <div className="pixel-card p-4 font-pixel-body text-xl text-[#8A6F80]">
          ♥
        </div>
      ) : (
        playerStats.map((stat) => <PlayerCard key={stat.userId} stat={stat} />)
      )}
    </section>
  );
}
