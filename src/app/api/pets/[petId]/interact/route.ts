import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ACTIONS, getJakartaNextMidnight, getJakartaTodayStart } from "@/lib/constants";
import { computeStatus, applyAction, getDaysTogether, neglectHoursSince } from "@/lib/gameLogic";
import {
  ACHIEVEMENT_DEFS,
  checkInteractionSecret,
  checkUnlocks,
  getAchievementViews,
  type AchievementView,
} from "@/lib/achievements";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ petId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId } = await params;
    const body = await req.json();
    const action = body?.action as string;

    if (!(ACTIONS as readonly string[]).includes(action)) {
      return NextResponse.json({ error: "Action tidak valid." }, { status: 400 });
    }

    // Select eksplisit: JANGAN menarik user utuh (passwordHash).
    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      select: {
        isMeTimeMode: true,
        user: { select: { id: true } },
        pet: true,
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const pet = membership.pet;
    const now = new Date();

    // --- Anti-cheat: batas status tidur dikunci di server ---
    if (pet.sleeping && action !== "WAKE") {
      return NextResponse.json(
        { error: "Sstt... kucingnya lagi bobok. Bangunkan pelan-pelan aja ya ☾" },
        { status: 409 }
      );
    }
    if (!pet.sleeping && action === "WAKE") {
      return NextResponse.json(
        { error: "Ehe... kucingnya sudah bangun kok ☀" },
        { status: 409 }
      );
    }

    // --- Tanpa batas aktivitas harian (ala Pou) ---
    // Hitungan hari ini (reset 00.00 WIB) hanya untuk strain/kontribusi,
    // bukan kuota yang memblokir aksi.
    const todayStart = getJakartaTodayStart(now);
    const [usedToday, lastSame, lastAny, firstCare, unlockedRecords] =
      await Promise.all([
        prisma.interactionLog.count({
          where: { petId, userId, action, createdAt: { gte: todayStart } },
        }),
        prisma.interactionLog.findFirst({
          where: { petId, userId, action },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        }),
        prisma.interactionLog.findFirst({
          where: { petId, userId },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        }),
        // Cukup cek keberadaan satu aksi untuk FIRST_PURR (dulu memuat
        // seluruh riwayat interaksi tiap kali tombol ditekan).
        prisma.interactionLog.findFirst({
          where: { petId, userId, action: { not: "LOVE_NOTE" } },
          select: { id: true },
        }),
        prisma.petAchievement.findMany({
          where: { petId },
          select: { key: true, isSecret: true, unlockedAt: true, progress: true },
        }),
      ]);
    const totalToday = usedToday;
    const neglectHours = neglectHoursSince(
      lastAny?.createdAt ?? null,
      pet.lastUpdatedAt,
      now
    );
    const status = computeStatus(pet, now, {
      lastInteractionAt: lastAny?.createdAt ?? null,
      sleeping: pet.sleeping,
      meTime: membership.isMeTimeMode,
    });
    const result = applyAction(status, action, now, {
      actorToday: usedToday,
      totalToday,
      minutesSinceLastSame: lastSame
        ? (now.getTime() - new Date(lastSame.createdAt).getTime()) / 60000
        : null,
    });

    const [petUpdated] = await Promise.all([
      prisma.pet.update({
        where: { id: petId },
        data: {
          hunger: result.status.hunger,
          happiness: result.status.happiness,
          energy: result.status.energy,
          cleanliness: result.status.cleanliness,
          xp: pet.xp + result.xpGain,
          level: Math.floor((pet.xp + result.xpGain) / 100) + 1,
          sleeping: result.sleeping,
          lastUpdatedAt: now,
        },
      }),
      prisma.interactionLog.create({
        data: { petId, userId, action },
      }),
    ]);

    const secretKeys = checkInteractionSecret(action, now);
    const unlockedKeys = new Set(unlockedRecords.map((a) => a.key));
    const newlyUnlocked = checkUnlocks(
      pet.adoptedAt,
      unlockedKeys,
      now,
      firstCare ? [{ userId, action: "PET", createdAt: now }] : []
    );
    const allNewly = [...new Set([...newlyUnlocked, ...secretKeys])].filter(
      (key) => !unlockedKeys.has(key)
    );

    const newlyUnlockedDetails: AchievementView[] = [];
    if (allNewly.length > 0) {
      const created = allNewly
        .map((key) => {
          const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
          if (!def) return null;
          return {
            def,
            row: {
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
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (created.length > 0) {
        await prisma.petAchievement.createMany({
          data: created.map((c) => c.row),
          skipDuplicates: true,
        });
        for (const { def, row } of created) {
          unlockedRecords.push({
            key: row.key,
            isSecret: row.isSecret,
            unlockedAt: row.unlockedAt,
            progress: row.progress,
          });
          newlyUnlockedDetails.push({
            key: def.key,
            title: def.title,
            description: def.description,
            icon: def.icon,
            isSecret: def.isSecret,
            secretMessage: def.secretMessage,
            unlocked: true,
            unlockedAt: now,
            progress: 0,
          });
        }
      }
    }

    const achievements = getAchievementViews(
      unlockedRecords,
      getDaysTogether(pet)
    );

    return NextResponse.json({
      pet: petUpdated,
      status: result.status,
      xpGain: result.xpGain,
      // Reaksi kucing: nyaman/bosan/sebal/kesal + seberapa berlebihan aksinya,
      // supaya UI bisa menampilkan bubble dan peringatan yang sesuai.
      strain: result.strain,
      reaction: result.reaction,
      message: result.message,
      neglectHours: Math.round(neglectHours * 10) / 10,
      newlyUnlocked: newlyUnlockedDetails,
      achievements,
      quota: {
        action,
        usedToday: usedToday + 1,
        totalToday: totalToday + 1,
      },
      quotaResetAt: getJakartaNextMidnight(now).toISOString(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal memproses interaksi." },
      { status: 500 }
    );
  }
}
