"use client";

import { ACHIEVEMENT_DEFS, type AchievementView } from "@/lib/achievements";

export default function AchievementGallery({
  achievements,
}: {
  achievements: AchievementView[];
}) {
  return (
    <div className="pixel-card p-5 animate-fade-in-up">
      <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] mb-4 leading-relaxed">
        ★ ACHIEVEMENT COUPLE
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {achievements.map((a) => (
          <div
            key={a.key}
            className={`relative p-3 border-[3px] border-[#4A3B47] text-center ${
              a.unlocked
                ? "bg-[#FFE4EE] shadow-[4px_4px_0_#4A3B47]"
                : "bg-[#EDE7E2] text-[#8A6F80] shadow-[4px_4px_0_#B8AFA9]"
            }`}
          >
            <div className="text-3xl mb-1 pixel-img">{a.unlocked ? a.icon : "?"}</div>
            <div className="font-pixel-body text-xl leading-none text-[#4A3B47]">
              {a.unlocked ? a.title : "???"}
            </div>
            <div className="font-pixel-body text-lg leading-tight text-[#8A6F80] mt-1 min-h-10">
              {a.unlocked ? a.description : "Rahasia... jangan dibuka dulu!"}
            </div>
            {a.isSecret && !a.unlocked && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#FFFBF2]/75">
                <span className="font-pixel text-[#D94F7C] text-lg border-[3px] border-[#4A3B47] bg-[#FFE4EE] px-2.5 py-2 shadow-[3px_3px_0_#4A3B47]">
                  ?
                </span>
              </div>
            )}
            {a.unlocked && a.isSecret && a.secretMessage && (
              <div className="mt-2 font-pixel-body text-lg leading-tight text-[#D94F7C]">
                “{a.secretMessage}”
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 font-pixel-body text-lg text-[#B08CA0] text-center leading-tight">
        {ACHIEVEMENT_DEFS.filter((d) => d.isSecret).length} secret achievement rahasia
        tersembunyi — kunci akan dibuka saat milestone tercapai ♥
      </p>
    </div>
  );
}
