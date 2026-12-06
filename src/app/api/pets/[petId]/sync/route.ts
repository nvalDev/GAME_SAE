import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { computeStatus, neglectHoursSince } from "@/lib/gameLogic";
import { PARALLEL_WINDOW_MS } from "@/lib/constants";
import { toMusicStateView } from "@/lib/music";

/**
 * Lane sinkronisasi RINGAN untuk panggung (realtime tanpa WebSocket —
 * aman di hosting serverless seperti Vercel yang tidak punya proses
 * persisten). Dipanggil Dashboard tiap ~2,5 detik saat tab terlihat:
 *
 *  - heartbeat presence pemanggil (lastSeenAt, throttle 10 detik) supaya
 *    status ONLINE / "terakhir aktif" pasangan selalu mutakhir,
 *  - state musik BERSAMA (playlist/volume/posisi/track) — perubahan dari
 *    device pasangan muncul dalam hitungan detik di sini,
 *  - presence + me-time kedua pemain,
 *  - status decay terkini (hunger/dll dihitung dari waktu, tanpa reload
 *    data berat),
 *  - `dataRev`: sidik jari data berat (log/chat/kapsul/progress). Bila
 *    berubah, client memuat ulang payload lengkap sekali — bukan tiap poll.
 *
 * POST ke endpoint yang sama = heartbeat saja (dipakai MusicProvider di
 * semua halaman, bukan cuma panggung, agar pemain tetap terlihat online
 * saat berpindah halaman SPA).
 */

const HEARTBEAT_THROTTLE_MS = 10_000;

async function heartbeat(petId: string, userId: string, lastSeenAt: Date, now: Date) {
  if (now.getTime() - new Date(lastSeenAt).getTime() <= HEARTBEAT_THROTTLE_MS) return;
  await prisma.petMember
    .update({
      where: { petId_userId: { petId, userId } },
      data: { lastSeenAt: now },
    })
    .catch(() => undefined);
}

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
      select: { id: true, lastSeenAt: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const now = new Date();
    await heartbeat(petId, userId, membership.lastSeenAt, now);

    const [pet, members, latestInteraction, capsuleAgg] = await Promise.all([
      prisma.pet.findUnique({
        where: { id: petId },
        select: {
          hunger: true,
          happiness: true,
          energy: true,
          cleanliness: true,
          sleeping: true,
          level: true,
          xp: true,
          loveNote: true,
          lastUpdatedAt: true,
          adoptedAt: true,
          anniversaryStartDate: true,
          musicSource: true,
          musicTrackId: true,
          musicYoutubeId: true,
          musicYoutubeTitle: true,
          musicYoutubeChannel: true,
          musicPlaylistId: true,
          musicPlaylistIndex: true,
          musicIsPlaying: true,
          musicVolume: true,
          musicPositionSec: true,
          musicLoopMode: true,
          musicShuffle: true,
          musicUpdatedAt: true,
        },
      }),
      prisma.petMember.findMany({
        where: { petId },
        select: { userId: true, isMeTimeMode: true, meTimeNote: true, lastSeenAt: true },
      }),
      prisma.interactionLog.findFirst({
        where: { petId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.timeCapsule.aggregate({
        where: { petId },
        _count: { _all: true },
        _max: { createdAt: true, openedAt: true },
      }),
    ]);
    if (!pet) {
      return NextResponse.json({ error: "Pet tidak ditemukan." }, { status: 404 });
    }

    const meTimeActive = members.some((m) => m.isMeTimeMode);
    const lastInteractionAt = latestInteraction?.createdAt ?? null;
    const status = computeStatus(pet, now, {
      lastInteractionAt,
      sleeping: pet.sleeping,
      meTime: meTimeActive,
    });
    const neglectHours = meTimeActive
      ? 0
      : neglectHoursSince(lastInteractionAt, pet.lastUpdatedAt, now);
    const seenAt = (m: { userId: string; lastSeenAt: Date }) =>
      m.userId === userId ? now : new Date(m.lastSeenAt);
    const parallelPlay =
      members.length >= 2 &&
      members.every((m) => now.getTime() - seenAt(m).getTime() <= PARALLEL_WINDOW_MS);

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
        currentUserId: userId,
        musicState: toMusicStateView(pet),
        presence: members.map((m) => ({
          userId: m.userId,
          isMeTimeMode: m.isMeTimeMode,
          meTimeNote: m.meTimeNote,
          lastSeenAt: (m.userId === userId ? now : new Date(m.lastSeenAt)).toISOString(),
        })),
        status,
        sleeping: pet.sleeping,
        neglectHours: Math.round(neglectHours * 10) / 10,
        parallelPlay,
        lastInteractionAt,
        petPatch: {
          level: pet.level,
          xp: pet.xp,
          sleeping: pet.sleeping,
          loveNote: pet.loveNote,
        },
        dataRev,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal sinkronisasi." },
      { status: 500 }
    );
  }
}

export async function POST(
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
      select: { id: true, lastSeenAt: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const now = new Date();
    await heartbeat(petId, userId, membership.lastSeenAt, now);
    return NextResponse.json(
      { ok: true, serverNow: now.toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
