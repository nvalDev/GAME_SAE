import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { computeStatus, neglectHoursSince } from "@/lib/gameLogic";

/**
 * Lane sinkronisasi RINGAN untuk panggung (realtime tanpa WebSocket —
 * aman di hosting serverless). Dipanggil Dashboard tiap ~3,5 detik hanya
 * saat tab terlihat & online:
 *
 *  - heartbeat presence (lastSeenAt, throttle 15 detik, non-blocking),
 *  - status decay terkini (dihitung dari waktu, tanpa reload data berat),
 *  - `dataRev`: sidik jari data berat; bila berubah, client memuat ulang
 *    payload lengkap sekali — bukan tiap poll.
 *
 * POST ke endpoint yang sama = heartbeat saja.
 */
const HEARTBEAT_THROTTLE_MS = 15_000;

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

    // Satu query untuk cek akses + data pet (dulu dua query terpisah).
    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      select: {
        lastSeenAt: true,
        isMeTimeMode: true,
        pet: {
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
          },
        },
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const pet = membership.pet;
    if (!pet) {
      return NextResponse.json({ error: "Pet tidak ditemukan." }, { status: 404 });
    }

    const now = new Date();
    // Heartbeat tidak menahan response — bila terputus, poll berikutnya
    // akan mencoba lagi setelah throttle.
    if (now.getTime() - new Date(membership.lastSeenAt).getTime() > HEARTBEAT_THROTTLE_MS) {
      void prisma.petMember
        .update({
          where: { petId_userId: { petId, userId } },
          data: { lastSeenAt: now },
        })
        .catch(() => undefined);
    }

    const [latestInteraction, capsuleAgg] = await Promise.all([
      prisma.interactionLog.findFirst({
        where: { petId, userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.timeCapsule.aggregate({
        where: { petId, authorId: userId },
        _count: { _all: true },
        _max: { createdAt: true, openedAt: true },
      }),
    ]);

    const meTimeActive = membership.isMeTimeMode;
    const lastInteractionAt = latestInteraction?.createdAt ?? null;
    const status = computeStatus(pet, now, {
      lastInteractionAt,
      sleeping: pet.sleeping,
      meTime: meTimeActive,
    });
    const neglectHours = meTimeActive
      ? 0
      : neglectHoursSince(lastInteractionAt, pet.lastUpdatedAt, now);

    // Format WAJIB identik dengan GET /api/pets/[petId].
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
        status,
        sleeping: pet.sleeping,
        neglectHours: Math.round(neglectHours * 10) / 10,
        lastInteractionAt,
        petPatch: {
          level: pet.level,
          xp: pet.xp,
          sleeping: pet.sleeping,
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
      select: { lastSeenAt: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const now = new Date();
    if (now.getTime() - new Date(membership.lastSeenAt).getTime() > HEARTBEAT_THROTTLE_MS) {
      void prisma.petMember
        .update({
          where: { petId_userId: { petId, userId } },
          data: { lastSeenAt: now },
        })
        .catch(() => undefined);
    }
    return NextResponse.json(
      { ok: true, serverNow: now.toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
