import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ACHIEVEMENT_DEFS, checkUnlocks, getAchievementViews, type UnlockedAchievementRecord } from "@/lib/achievements";
import { computeStatus, getDaysTogether, neglectHoursSince } from "@/lib/gameLogic";
import {
  DAILY_COMFORT_LIMITS,
  DAILY_LIMIT_ORDER,
  DAY_MS,
  PARALLEL_WINDOW_MS,
  getJakartaNextMidnight,
  getJakartaTodayStart,
} from "@/lib/constants";
import { emptyEmotionCounts, summarizeEmotions } from "@/lib/emotions";
import { listMusicTracks, toMusicStateView } from "@/lib/music";
import { computeRelationship } from "@/lib/relationship";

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

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      // Hanya pet yang dipakai di sini; user di-relasi tidak pernah
      // dikembalikan (dan akan menyeret passwordHash bila ikut terkirim).
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const pet = membership.pet;

    // Heartbeat presence: perbarui lastSeenAt current user (maks ~15 detik)
    // agar kucing pasangan bisa langsung tidur begitu pemiliknya offline.
    const nowForHeartbeat = new Date();
    if (
      nowForHeartbeat.getTime() - new Date(membership.lastSeenAt).getTime() >
      15_000
    ) {
      await prisma.petMember
        .update({
          where: { petId_userId: { petId, userId } },
          data: { lastSeenAt: nowForHeartbeat },
        })
        .catch(() => undefined);
    }

    // --- Safe Space & Parallel Play (status member terbaru) ---
    const memberStates = await prisma.petMember.findMany({
      where: { petId },
      select: { userId: true, isMeTimeMode: true, meTimeNote: true, lastSeenAt: true },
    });
    const meTimeActive = memberStates.some((m) => m.isMeTimeMode);
    const seenAt = (m: { userId: string; lastSeenAt: Date }) =>
      m.userId === userId ? nowForHeartbeat : new Date(m.lastSeenAt);
    const parallelPlay =
      memberStates.length >= 2 &&
      memberStates.every(
        (m) => nowForHeartbeat.getTime() - seenAt(m).getTime() <= PARALLEL_WINDOW_MS
      );

    // Interaksi terakhir (aksi rawat maupun catatan) untuk mood kesepian:
    // kucing yang ditinggal berjam-jam bahagia & mood-nya ikut turun.
    // Saat seseorang me-time, kelaparan/kesepian di-pause — tidak ada guilt.
    const latestInteraction = await prisma.interactionLog.findFirst({
      where: { petId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const lastInteractionAt = latestInteraction?.createdAt ?? null;
    const neglectHours = meTimeActive
      ? 0
      : neglectHoursSince(lastInteractionAt, pet.lastUpdatedAt);

    const status = computeStatus(pet, new Date(), {
      lastInteractionAt,
      sleeping: pet.sleeping,
      meTime: meTimeActive,
    });

    // Catat sesi parallel play baru (maks 1x per 30 menit) untuk achievement;
    // kegagalan mencatat tidak boleh menggagalkan GET ini.
    if (parallelPlay) {
      try {
        const lastParallel = await prisma.interactionLog.findFirst({
          where: { petId, action: "PARALLEL_PLAY" },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        });
        if (
          !lastParallel ||
          nowForHeartbeat.getTime() - new Date(lastParallel.createdAt).getTime() > 30 * 60 * 1000
        ) {
          await prisma.interactionLog.create({
            data: { petId, userId, action: "PARALLEL_PLAY" },
          });
        }
      } catch {
        // abaikan — parallel play tetap tampil dari hitungan lastSeenAt
      }
    }
    const daysTogether = getDaysTogether(pet);

    // Select kolom ringan (tanpa audioData BYTEA): menghemat transfer DB
    // yang besar di hosting serverless pada setiap muat halaman.
    const logs = await prisma.interactionLog.findMany({
      where: { petId },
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
    });

    // Arsip chat berdua: love-note terbaru (termasuk teks pesannya), urut kronologis.
    const chatDesc = await prisma.interactionLog.findMany({
      where: {
        petId,
        action: "LOVE_NOTE",
        OR: [{ message: { not: null } }, { audioUrl: { not: null } }],
      },
      select: {
        id: true,
        action: true,
        emotion: true,
        audioUrl: true,
        message: true,
        createdAt: true,
        userId: true,
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const chatLogs = [...chatDesc].reverse();

    // Cek & unlock achievement / milestone yang mungkin tercapai.
    // Satu query ringan untuk semua kebutuhan (achievement + affinity):
    // dulu ada query kedua yang identik untuk affinityLogs.
    const allInteractions = await prisma.interactionLog.findMany({
      where: { petId },
      select: { userId: true, action: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    const interactions = allInteractions.filter((i) => i.action !== "LOVE_NOTE");
    const unlockedKeys = new Set(
      (
        await prisma.petAchievement.findMany({
          where: { petId },
          select: { key: true },
        })
      ).map((a) => a.key)
    );
    const newlyUnlocked = checkUnlocks(pet.adoptedAt, unlockedKeys, new Date(), interactions);
    for (const key of newlyUnlocked) {
      const def = ACHIEVEMENT_DEFS.find((d) => d.key === key);
      if (!def) continue;
      const existing = await prisma.petAchievement.findUnique({
        where: { petId_key: { petId, key } },
      });
      if (existing) continue;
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
          unlockedAt: new Date(),
          progress: 0,
        },
      });
    }

    const unlockedRecords: UnlockedAchievementRecord[] = await prisma.petAchievement.findMany({
      where: { petId },
      select: { key: true, isSecret: true, unlockedAt: true, progress: true },
    });

    const parallelCount = interactions.filter((i) => i.action === "PARALLEL_PLAY").length;
    const unspokenCount = await prisma.timeCapsule.count({
      where: {
        petId,
        openedAt: { not: null },
        unlockAt: { lte: new Date() },
        authorId: { not: userId },
      },
    });
    const achievements = getAchievementViews(unlockedRecords, daysTogether, {
      PARALLEL_PLAY: parallelCount,
      UNSPOKEN_TRUST: unspokenCount,
      RESPECTING_BOUNDARIES: interactions.some(
        (i) => i.action === "TITIP_SNACK" || i.action === "SELIMUTIN"
      )
        ? 1
        : 0,
    });

    const members = await prisma.petMember.findMany({
      where: { petId },
      // Field user eksplisit: JANGAN include user utuh — passwordHash ikut
      // terkirim ke client lewat `members`/`partner` di response JSON.
      select: {
        id: true,
        userId: true,
        catName: true,
        catPurpose: true,
        isMeTimeMode: true,
        meTimeNote: true,
        joinedAt: true,
        lastSeenAt: true,
        user: { select: { id: true, name: true, email: true, image: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
    const partner = members.find((m) => m.userId !== userId) ?? null;

    // --- Statistik per pemain (untuk kartu progress SAE vs Daniel) ---
    const todayStart = getJakartaTodayStart();
    const [totalGroups, todayGroups, emotionGroups] = await Promise.all([
      prisma.interactionLog.groupBy({
        by: ["userId", "action"],
        where: { petId },
        _count: { _all: true },
      }),
      prisma.interactionLog.groupBy({
        by: ["userId", "action"],
        where: { petId, createdAt: { gte: todayStart } },
        _count: { _all: true },
      }),
      prisma.interactionLog.groupBy({
        by: ["userId", "emotion"],
        where: {
          petId,
          action: "LOVE_NOTE",
          emotion: { not: null },
          createdAt: { gte: todayStart },
        },
        _count: { _all: true },
      }),
    ]);
    const lastLogs = await Promise.all(
      members.map((m) =>
        prisma.interactionLog.findFirst({
          where: { petId, userId: m.userId },
          orderBy: { createdAt: "desc" },
          select: { action: true, createdAt: true },
        })
      )
    );

    const emptyCounts = () =>
      Object.fromEntries(DAILY_LIMIT_ORDER.map((a) => [a, 0])) as Record<string, number>;
    const totalByUser = new Map<string, Record<string, number>>();
    const todayByUser = new Map<string, Record<string, number>>();
    for (const g of totalGroups) {
      const map = totalByUser.get(g.userId) ?? emptyCounts();
      map[g.action] = typeof g._count === "number" ? g._count : g._count._all;
      totalByUser.set(g.userId, map);
    }
    for (const g of todayGroups) {
      const map = todayByUser.get(g.userId) ?? emptyCounts();
      map[g.action] = typeof g._count === "number" ? g._count : g._count._all;
      todayByUser.set(g.userId, map);
    }

    // Total aksi hari ini dari KEDUA pemain per aksi — inilah yang dirasakan
    // kucing untuk sensitivitas/strain-nya (bukan kuota per orang).
    const todayTotals: Record<string, number> = Object.fromEntries(
      DAILY_LIMIT_ORDER.map((a) => [a, 0])
    );
    for (const g of todayGroups) {
      const count = typeof g._count === "number" ? g._count : g._count._all;
      todayTotals[g.action] = (todayTotals[g.action] ?? 0) + count;
    }

    const emotionByUser = new Map<string, Record<string, number>>();
    for (const g of emotionGroups) {
      if (!g.emotion) continue;
      const map = emotionByUser.get(g.userId) ?? emptyEmotionCounts();
      (map as Record<string, number>)[g.emotion] =
        typeof g._count === "number" ? g._count : g._count._all;
      emotionByUser.set(g.userId, map);
    }

    const playerStats = members.map((m, idx) => {
      const counts = totalByUser.get(m.userId) ?? emptyCounts();
      const todayCounts = todayByUser.get(m.userId) ?? emptyCounts();
      const totalInteractions = Object.values(counts).reduce((a, b) => a + b, 0);
      const todayInteractions = Object.values(todayCounts).reduce((a, b) => a + b, 0);
      return {
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        image: m.user.image,
        isCurrentUser: m.userId === userId,
        catName: m.catName ?? null,
        catPurpose: m.catPurpose ?? null,
        isMeTimeMode: m.isMeTimeMode ?? false,
        meTimeNote: m.meTimeNote ?? null,
        joinedAt: m.joinedAt,
        lastSeenAt: m.lastSeenAt,
        totalInteractions,
        todayInteractions,
        counts,
        todayCounts,
        todayTotals,
        // Hitungan hari ini per aksi (reset 00.00 WIB) — bukan kuota.
        // `comfort` = target rutinitas nyaman, `used` bebas boleh lewat.
        quota: DAILY_LIMIT_ORDER.map((action) => {
          const used = todayCounts[action] ?? 0;
          return {
            action,
            used,
            comfort: DAILY_COMFORT_LIMITS[action],
            totalToday: todayTotals[action] ?? 0,
          };
        }),
        lastAction: lastLogs[idx]?.action ?? null,
        lastInteractionAt: lastLogs[idx]?.createdAt ?? null,
        emotionToday: summarizeEmotions(
          emotionByUser.get(m.userId) ?? emptyEmotionCounts()
        ),
      };
    });

    // Botol pesan untuk rak ruangan: yang belum waktunya TIDAK membawa isi.
    const nowForCapsules = new Date();
    const capsuleRows = await prisma.timeCapsule.findMany({
      where: { petId },
      // Tanpa songData (BYTEA lagu): lagu botol diputar lewat songUrl.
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
    });
    const capsules = capsuleRows.map((c) => {
      const locked = c.unlockAt.getTime() > nowForCapsules.getTime();
      return {
        id: c.id,
        authorId: c.authorId,
        authorName: c.author.name ?? c.author.email.split("@")[0],
        createdAt: c.createdAt.toISOString(),
        unlockAt: c.unlockAt.toISOString(),
        locked,
        daysRemaining: locked
          ? Math.ceil((c.unlockAt.getTime() - nowForCapsules.getTime()) / DAY_MS)
          : 0,
        content: locked ? null : c.content,
        openedAt: c.openedAt?.toISOString() ?? null,
        songTitle: locked ? null : c.songTitle,
        songArtist: locked ? null : c.songArtist,
        songUrl: locked ? null : c.songUrl,
      };
    });
    const musicTracks = await listMusicTracks();

    // Affinity dua kucing dari SELURUH riwayat kedua pemain (termasuk
    // love-note) + tanggal botol dibuka — sengaja lambat & butuh dua-duanya.
    // Memakai daftar interaksi yang sama dengan pemeriksaan achievement.
    const relationship = computeRelationship(
      allInteractions,
      capsuleRows.filter((c) => c.openedAt).map((c) => c.openedAt as Date)
    );

    // Sidik jari data berat — lane /sync membandingkan ini untuk tahu kapan
    // muatan lengkap perlu diambil ulang (aksi, chat, kapsul, progress).
    // Format WAJIB identik dengan /sync (aggregate kapsul yang sama), kalau
    // tidak client akan memuat ulang payload berat tanpa henti.
    const capsuleAgg = await prisma.timeCapsule.aggregate({
      where: { petId },
      _count: { _all: true },
      _max: { createdAt: true, openedAt: true },
    });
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
        // Waktu server: client mengoreksi selisih jamnya dari ini agar
        // status ONLINE/terakhir-aktif akurat di semua device.
        serverNow: nowForHeartbeat.toISOString(),
        pet,
        status,
        neglectHours: Math.round(neglectHours * 10) / 10,
        lastInteractionAt,
        parallelPlay,
        capsules,
        musicTracks,
        musicState: toMusicStateView(pet),
        relationship,
        daysTogether,
        achievements,
        logs,
        chatLogs,
        partner,
        members,
        currentUserId: userId,
        playerStats,
        dailyComfortLimits: DAILY_COMFORT_LIMITS,
        quotaResetAt: getJakartaNextMidnight().toISOString(),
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
