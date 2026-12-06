import { prisma } from "@/lib/prisma";
import {
  ACHIEVEMENT_DEFS,
  getAchievementViews,
  type AchievementView,
} from "@/lib/achievements";
import { getDaysTogether } from "@/lib/gameLogic";

/**
 * Buka achievement tertentu bila belum pernah terbuka (dipakai route
 * micro-gesture & time capsule; pola yang sama dengan interact route).
 * Mengembalikan view achievement yang BARU terbuka untuk modal perayaan.
 */
export async function unlockAchievements(
  petId: string,
  userId: string,
  keys: string[],
  adoptedAt: Date,
  counts?: Record<string, number>
): Promise<AchievementView[]> {
  const now = new Date();
  const created: string[] = [];
  for (const key of keys) {
    const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
    if (!def) continue;
    const existing = await prisma.petAchievement.findUnique({
      where: { petId_key: { petId, key } },
    });
    if (existing?.unlockedAt) continue;
    if (existing) {
      await prisma.petAchievement.update({
        where: { petId_key: { petId, key } },
        data: { unlockedAt: now },
      });
    } else {
      await prisma.petAchievement.create({
        data: {
          petId,
          userId,
          key: def.key,
          title: def.title,
          description: def.description,
          icon: def.icon,
          isSecret: def.isSecret,
          secretMessage: def.secretMessage ?? null,
          unlockedAt: now,
          progress: 0,
        },
      });
    }
    created.push(key);
  }
  if (created.length === 0) return [];
  const records = await prisma.petAchievement.findMany({ where: { petId } });
  const views = getAchievementViews(records, getDaysTogether({ adoptedAt }), counts);
  return views.filter((v) => created.includes(v.key));
}
