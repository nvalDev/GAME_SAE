import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { unlockAchievements } from "@/lib/unlockAchievement";

/**
 * Buka satu botol pesan yang sudah waktunya.
 * - Belum unlockAt: 409, isi tetap rahasia.
 * - Sudah waktunya: isi dikembalikan; pertama kali dibuka oleh
 *   BUKAN penulisnya, openedAt dicatat (untuk achievement Unspoken Trust).
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ petId: string; capsuleId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId, capsuleId } = await params;

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const capsule = await prisma.timeCapsule.findUnique({
      where: { id: capsuleId },
      include: { author: { select: { name: true, email: true } } },
    });
    if (!capsule || capsule.petId !== petId) {
      return NextResponse.json({ error: "Botol pesan tidak ditemukan." }, { status: 404 });
    }

    const now = new Date();
    if (capsule.unlockAt.getTime() > now.getTime()) {
      const days = Math.ceil((capsule.unlockAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
      return NextResponse.json(
        { error: `Botolnya masih terkunci... ${days} hari lagi ya ♥`, daysRemaining: days },
        { status: 409 }
      );
    }

    let openedAt = capsule.openedAt;
    if (!openedAt && capsule.authorId !== userId) {
      const updated = await prisma.timeCapsule.update({
        where: { id: capsuleId },
        data: { openedAt: now },
      });
      openedAt = updated.openedAt;
    }

    // Hitung botol yang sudah dibuka penerima (bukan penulisnya) -> Unspoken Trust di 3.
    const openedByRecipient = await prisma.timeCapsule.count({
      where: {
        petId,
        openedAt: { not: null },
        unlockAt: { lte: now },
        authorId: { not: userId },
      },
    });
    const newlyUnlocked =
      capsule.authorId !== userId && openedByRecipient >= 3
        ? await unlockAchievements(petId, userId, ["UNSPOKEN_TRUST"], membership.pet.adoptedAt, {
            UNSPOKEN_TRUST: openedByRecipient,
          })
        : [];

    return NextResponse.json({
      ok: true,
      capsule: {
        id: capsule.id,
        authorId: capsule.authorId,
        authorName: capsule.author.name ?? capsule.author.email.split("@")[0],
        content: capsule.content,
        unlockAt: capsule.unlockAt.toISOString(),
        openedAt: openedAt?.toISOString() ?? null,
        // Lagu yang ikut dibungkus dalam botol — baru terungkap sekarang.
        songTitle: capsule.songTitle,
        songArtist: capsule.songArtist,
        songUrl: capsule.songUrl,
      },
      newlyUnlocked,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal membuka botol pesan." },
      { status: 500 }
    );
  }
}
