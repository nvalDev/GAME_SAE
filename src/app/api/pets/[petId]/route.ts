import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import {
  ACHIEVEMENT_DEFS,
  checkUnlocks,
  getAchievementViews,
  type UnlockedAchievementRecord,
} from "@/lib/achievements";
import { computeStatus, getDaysTogether, neglectHoursSince } from "@/lib/gameLogic";
import {
  DAILY_COMFORT_LIMITS,
  DAILY_LIMIT_ORDER,
  DAY_MS,
  getJakartaNextMidnight,
  getJakartaTodayStart,
} from "@/lib/constants";
import { emptyEmotionCounts, summarizeEmotions } from "@/lib/emotions";

/**
 * Muat state lengkap panggung (dipanggil saat buka & saat `dataRev`
 * berubah). Semua query independen dijalankan paralel dalam satu round-trip
 * jaringan DB; tidak ada lagi pemindaian seluruh tabel interaksi.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ petId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId } = await params;

    // Satu query untuk membership + pet + pemilik (tanpa passwordHash).
    // Game ini single-player: where { petId, userId } selalu satu baris.
    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      select: {
        isMeTimeMode: true,
        lastSeenAt: true,
        catName: true,
        catPurpose: true,
        meTimeNote: true,
        joinedAt: true,
        pet: true,
        user: { select: { id: true, name: true, email: true, image: true } },
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const pet = membership.pet;
    const now = new Date();

    // Heartbeat presence: fire-and-forget agar tidak menahan response.
    if (now.getTime() - new Date(membership.lastSeenAt).getTime() > 15_000) {
      void prisma.petMember
        .update({
          where: { petId_userId: { petId, userId } },
          data: { lastSeenAt: now },
        })
        .catch(() => undefined);
    }

    const todayStart = getJakartaTodayStart(now);
    const meTimeActive = membership.isMeTimeMode;

    const [
      logs,
      firstCare,
      unlockedRecords,
      emotionGroups,
      totalGroups,
      todayGroups,
      capsuleRows,
      capsuleAgg,
    ] = await Promise.all([
      // Log terbaru sekaligus jadi sumber lastInteractionAt & lastAction.
      prisma.interactionLog.findMany({
        where: { petId, userId },
        select: {
          id: true,
          action: true,
          emotion: true,
          message: true,
          audioUrl: true,
          createdAt: true,
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      // Cukup keberadaan satu interaksi untuk FIRST_PURR — tidak perlu
      // menarik seluruh riwayat interaksi dari DB.
      prisma.interactionLog.findFirst({
        where: { petId, userId, action: { not: "LOVE_NOTE" } },
        select: { id: true },
      }),
      prisma.petAchievement.findMany({
        where: { petId },
        select: { key: true, isSecret: true, unlockedAt: true, progress: true },
      }),
      prisma.interactionLog.groupBy({
        by: ["userId", "emotion"],
        where: {
          petId,
          userId,
          action: "LOVE_NOTE",
          emotion: { not: null },
          createdAt: { gte: todayStart },
        },
        _count: { _all: true },
      }),
      prisma.interactionLog.groupBy({
        by: ["userId", "action"],
        where: { petId, userId },
        _count: { _all: true },
      }),
      prisma.interactionLog.groupBy({
        by: ["userId", "action"],
        where: { petId, userId, createdAt: { gte: todayStart } },
        _count: { _all: true },
      }),
      prisma.timeCapsule.findMany({
        where: { petId, authorId: userId },
        // Tanpa songData (BYTEA lagu): diputar lewat songUrl.
        select: {
          id: true,
          authorId: true,
          content: true,
          unlockAt: true,
          openedAt: true,
          createdAt: true,
          songTitle: true,
          songArtist: true,
          songUrl: true,
          author: { select: { name: true, email: true } },
        },
        orderBy: [{ unlockAt: "asc" }, { createdAt: "asc" }],
        take: 50,
      }),
      // Sidik jari data berat yang sama persis dengan /sync.
      prisma.timeCapsule.aggregate({
        where: { petId, authorId: userId },
        _count: { _all: true },
        _max: { createdAt: true, openedAt: true },
      }),
    ]);

    const lastInteractionAt = logs[0]?.createdAt ?? null;
    const neglectHours = meTimeActive
      ? 0
      : neglectHoursSince(lastInteractionAt, pet.lastUpdatedAt, now);
    const status = computeStatus(pet, now, {
      lastInteractionAt,
      sleeping: pet.sleeping,
      meTime: meTimeActive,
    });
    const daysTogether = getDaysTogether(pet);

    // --- Achievement: cek & tulis sekaligus (satu createMany) ---
    const unlockedKeys = new Set(unlockedRecords.map((a) => a.key));
    const newlyUnlocked = checkUnlocks(
      pet.adoptedAt,
      unlockedKeys,
      now,
      firstCare ? [{ userId, action: "PET", createdAt: now }] : []
    );
    if (newlyUnlocked.length > 0) {
      const created = newlyUnlocked
        .map((key) => {
          const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
          if (!def) return null;
          return {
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
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
      if (created.length > 0) {
        await prisma.petAchievement.createMany({ data: created, skipDuplicates: true });
        for (const r of created) {
          unlockedRecords.push({
            key: r.key,
            isSecret: r.isSecret,
            unlockedAt: r.unlockedAt,
            progress: r.progress,
          });
        }
      }
    }
    const achievements = getAchievementViews(unlockedRecords, daysTogether);

    // --- Statistik SAE hari ini (single player) ---
    const emptyCounts = () =>
      Object.fromEntries(DAILY_LIMIT_ORDER.map((a) => [a, 0])) as Record<string, number>;
    const counts = emptyCounts();
    const todayCounts = emptyCounts();
    const todayTotals = emptyCounts();
    for (const g of totalGroups) counts[g.action] = g._count._all;
    for (const g of todayGroups) {
      const n = g._count._all;
      todayCounts[g.action] = n;
      todayTotals[g.action] = n;
    }
    const emotionTodayCounts = emptyEmotionCounts() as Record<string, number>;
    for (const g of emotionGroups) {
      if (g.emotion) emotionTodayCounts[g.emotion] = g._count._all;
    }

    const playerStats = [
      {
        userId,
        name: membership.user.name,
        email: membership.user.email,
        image: membership.user.image,
        isCurrentUser: true,
        catName: membership.catName ?? null,
        catPurpose: membership.catPurpose ?? null,
        isMeTimeMode: meTimeActive,
        meTimeNote: membership.meTimeNote ?? null,
        joinedAt: membership.joinedAt,
        lastSeenAt: membership.lastSeenAt,
        totalInteractions: Object.values(counts).reduce((a, b) => a + b, 0),
        todayInteractions: Object.values(todayCounts).reduce((a, b) => a + b, 0),
        counts,
        todayCounts,
        todayTotals,
        quota: DAILY_LIMIT_ORDER.map((action) => ({
          action,
          used: todayCounts[action] ?? 0,
          comfort: DAILY_COMFORT_LIMITS[action],
          totalToday: todayTotals[action] ?? 0,
        })),
        lastAction: logs[0]?.action ?? null,
        lastInteractionAt,
        emotionToday: summarizeEmotions(emotionTodayCounts),
      },
    ];

    // Botol pesan: yang belum waktunya TIDAK membawa isi.
    const capsules = capsuleRows.map((c) => {
      const locked = c.unlockAt.getTime() > now.getTime();
      return {
        id: c.id,
        authorId: c.authorId,
        authorName: c.author.name ?? c.author.email.split("@")[0],
        createdAt: c.createdAt.toISOString(),
        unlockAt: c.unlockAt.toISOString(),
        locked,
        daysRemaining: locked
          ? Math.ceil((c.unlockAt.getTime() - now.getTime()) / DAY_MS)
          : 0,
        content: locked ? null : c.content,
        openedAt: c.openedAt?.toISOString() ?? null,
        songTitle: locked ? null : c.songTitle,
        songArtist: locked ? null : c.songArtist,
        songUrl: locked ? null : c.songUrl,
      };
    });

    // Format WAJIB identik dengan /sync — kalau beda, client memuat ulang
    // payload berat tanpa henti.
    const dataRev = [
      lastInteractionAt?.toISOString() ?? "",
      capsuleAgg._count._all,
      capsuleAgg._max.createdAt?.toISOString() ?? "",
      capsuleAgg._max.openedAt?.toISOString() ?? "",
      pet.lastUpdatedAt.toISOString(),
      pet.sleeping ? "1" : "0",
      pet.loveNote ?? "",
    ].join("|");

    return NextResponse.json(
      {
        serverNow: now.toISOString(),
        pet,
        status,
        neglectHours: Math.round(neglectHours * 10) / 10,
        capsules,
        daysTogether,
        achievements,
        logs,
        currentUserId: userId,
        playerStats,
        quotaResetAt: getJakartaNextMidnight(now).toISOString(),
        dataRev,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengambil state pet." },
      { status: 500 }
    );
  }
}
