"use client";

import type { AchievementView } from "@/lib/achievements";
import CatSprite from "@/components/cats/CatSprite";

export default function CelebrationModal({
  achievement,
  onClose,
}: {
  achievement: AchievementView | null;
  onClose: () => void;
}) {
  if (!achievement) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B47]/50 px-4">
      <div className="pixel-panel p-6 sm:p-8 max-w-md w-full text-center animate-pop-in">
        <div className="font-pixel text-[#D94F7C] text-xs sm:text-sm leading-[1.9] mb-4 celebration-pop">
          {achievement.isSecret ? "★ SECRET ACHIEVEMENT! ★" : "★ ACHIEVEMENT! ★"}
        </div>

        {/* Kedua kucing ikut merayakan */}
        <div className="flex justify-center gap-4 mb-4">
          <div className="w-28 flex-none">
            <CatSprite who="sae" expression="senang" flip />
          </div>
          <div className="w-28 flex-none">
            <CatSprite who="daniel" expression="senang" />
          </div>
        </div>

        <div className="text-4xl mb-2">{achievement.icon}</div>
        <h3 className="font-pixel-body text-3xl leading-none text-[#4A3B47] mb-2">
          {achievement.title}
        </h3>
        <p className="font-pixel-body text-xl leading-tight text-[#8A6F80] mb-4">
          {achievement.description}
        </p>
        {achievement.secretMessage && (
          <div className="border-[3px] border-[#FF7BAB] bg-[#FFF0F6] shadow-[4px_4px_0_#FF7BAB] p-3 mb-5">
            <p className="font-pixel-body text-xl leading-tight text-[#D94F7C]">
              ♥ {achievement.secretMessage}
            </p>
          </div>
        )}
        <button
          onClick={onClose}
          className="pixel-btn font-pixel w-full bg-[#FF5C97] text-white text-[10px] sm:text-xs py-3.5 leading-relaxed"
        >
          {achievement.isSecret ? "BUKA KUNCI CINTA ♥" : "SERU! LANJUT MERAWAT ♥"}
        </button>
      </div>
    </div>
  );
}
