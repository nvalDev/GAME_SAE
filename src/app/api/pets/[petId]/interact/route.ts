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
  type UnlockedAchievementRecord,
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

    if (!ACTIONS.includes(action as never)) {
      return NextResponse.json({ error: "Action tidak valid." }, { status: 400 });
    }

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      include: { pet: true, user: true },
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
    // Tidak ada kuota yang memblokir aksi. Hitungan hari ini tetap diambil
    // (dari tengah malam WIB) hanya untuk strain/kontribusi harian, yang
    // otomatis reset tiap hari baru. Yang menahan spam adalah reaksi
    // kucingnya sendiri (strain di gameLogic), bukan penolakan server.
    const todayStart = getJakartaTodayStart(now);
    const [usedToday, totalToday, lastSame, lastAny, meTimeMember] = await Promise.all([
      prisma.interactionLog.count({
        where: { petId, userId, action, createdAt: { gte: todayStart } },
      }),
      // Total berdua: yang dirasakan kucing adalah gabungan aksi kedua pemain.
      prisma.interactionLog.count({
        where: { petId, action, createdAt: { gte: todayStart } },
      }),
      prisma.interactionLog.findFirst({
        where: { petId, action },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      // Interaksi terakhir apa pun, untuk mood kesepian sebelum aksi ini.
      prisma.interactionLog.findFirst({
        where: { petId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      // Safe Space: bila ada yang me-time, decay di-pause (lihat gameLogic).
      prisma.petMember.findFirst({
        where: { petId, isMeTimeMode: true },
        select: { id: true },
      }),
    ]);
    const neglectHours = neglectHoursSince(
      lastAny?.createdAt ?? null,
      pet.lastUpdatedAt,
      now
    );
    const status = computeStatus(pet, now, {
      lastInteractionAt: lastAny?.createdAt ?? null,
      sleeping: pet.sleeping,
      meTime: !!meTimeMember,
    });
    const result = applyAction(status, action, now, {
      actorToday: usedToday,
      totalToday,
      minutesSinceLastSame: lastSame
        ? (now.getTime() - new Date(lastSame.createdAt).getTime()) / 60000
        : null,
    });

    const petUpdated = await prisma.pet.update({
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
    });

    const interaction = await prisma.interactionLog.create({
      data: { petId, userId, action },
    });

    const members = await prisma.petMember.findMany({
      where: { petId },
      include: { user: true },
      orderBy: { joinedAt: "asc" },
    });
    const partner = members.find((m) => m.userId !== userId) ?? null;

    const recentPartnerInteractions = partner
      ? await prisma.interactionLog.findMany({
          where: { petId, userId: partner.userId, createdAt: { lte: now } },
          orderBy: { createdAt: "desc" },
          take: 5,
        })
      : [];

    const secretKeys = checkInteractionSecret(
      action,
      now,
      recentPartnerInteractions.map((i) => ({
        userId: i.userId,
        action: i.action,
        createdAt: i.createdAt,
      }))
    );

    const interactions = await prisma.interactionLog.findMany({
      where: { petId, action: { not: "LOVE_NOTE" } },
      orderBy: { createdAt: "asc" },
    });
    const unlockedKeys = new Set(
      (
        await prisma.petAchievement.findMany({
          where: { petId },
          select: { key: true },
        })
      ).map((a) => a.key)
    );
    const newlyUnlocked = checkUnlocks(pet.adoptedAt, unlockedKeys, now, interactions);
    const allNewly = [...new Set([...newlyUnlocked, ...secretKeys])];

    const newlyUnlockedDetails = [] as {
      key: string;
      title: string;
      description: string;
      icon: string;
      isSecret: boolean;
      secretMessage?: string;
      progress: number;
    }[];

    for (const key of allNewly) {
      const existing = await prisma.petAchievement.findUnique({
        where: { petId_key: { petId, key } },
      });
      if (existing) continue;
      const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
      if (!def) continue;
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
      newlyUnlockedDetails.push({
        key: def.key,
        title: def.title,
        description: def.description,
        icon: def.icon,
        isSecret: def.isSecret,
        secretMessage: def.secretMessage,
        progress: 0,
      });
    }

    const unlockedRecords: UnlockedAchievementRecord[] = await prisma.petAchievement.findMany({
      where: { petId },
    });

    const achievements = getAchievementViews(unlockedRecords, getDaysTogether(pet));

    return NextResponse.json({
      pet: petUpdated,
      status: result.status,
      xpGain: result.xpGain,
      // Reaksi kucing: nyaman/bosan/sebal/kesal + seberapa berlebihan aksinya,
      // supaya UI bisa menampilkan bubble dan peringatan yang sesuai.
      strain: result.strain,
      reaction: result.reaction,
      message: result.message,
      // Berapa jam kucing ditinggal sebelum aksi ini (untuk mood kesepian).
      neglectHours: Math.round(neglectHours * 10) / 10,
      newlyUnlocked: newlyUnlockedDetails,
      achievements,
      // Hitungan hari ini (reset 00.00 WIB) untuk kontribusi & strain —
      // bukan kuota: tidak ada batas, angka ini boleh terus naik.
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
