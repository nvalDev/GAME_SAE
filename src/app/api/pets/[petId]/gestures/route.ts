import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { MICRO_GESTURES, type MicroGesture } from "@/lib/constants";
import { checkGestureSecret } from "@/lib/achievements";
import { unlockAchievements } from "@/lib/unlockAchievement";

/**
 * Micro-gesture perhatian tanpa kata ke kucing pasangan:
 * TITIP_SNACK | SELIMUTIN | HEADPAT_JARAK_JAUH | KIRIM_LAGU
 * Tercatat sebagai InteractionLog (activity log) dan memicu animasi
 * singkat di panggung penerima. Tidak mengubah stat & tanpa XP —
 * ini murni perhatian yang tenang, bukan pengganti rawat.
 * Bila pasangan sedang me-time dan gesturnya snack/selimut, secret
 * achievement "Respecting Boundaries" terbuka.
 */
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
    const body = await req.json().catch(() => ({}));
    const gesture = body?.gesture as string;
    if (!(MICRO_GESTURES as readonly string[]).includes(gesture)) {
      return NextResponse.json({ error: "Gestur tidak valid." }, { status: 400 });
    }

    const members = await prisma.petMember.findMany({
      where: { petId },
      include: { pet: true, user: true },
    });
    const me = members.find((m) => m.userId === userId);
    if (!me) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const partner = members.find((m) => m.userId !== userId) ?? null;
    const partnerMeTime = partner?.isMeTimeMode ?? false;

    const log = await prisma.interactionLog.create({
      data: { petId, userId, action: gesture as MicroGesture },
    });

    const secretKeys = checkGestureSecret(gesture, partnerMeTime);
    const newlyUnlocked =
      secretKeys.length > 0
        ? await unlockAchievements(petId, userId, secretKeys, me.pet.adoptedAt, {
            RESPECTING_BOUNDARIES: 1,
          })
        : [];

    return NextResponse.json({
      ok: true,
      id: log.id,
      gesture,
      targetUserId: partner?.userId ?? null,
      partnerMeTime,
      newlyUnlocked,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengirim gestur." },
      { status: 500 }
    );
  }
}
