import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { getAchievementViews, type UnlockedAchievementRecord } from "@/lib/achievements";
import { getDaysTogether } from "@/lib/gameLogic";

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
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const unlockedRecords: UnlockedAchievementRecord[] = await prisma.petAchievement.findMany({
      where: { petId },
    });

    const daysTogether = getDaysTogether(membership.pet);
    const achievements = getAchievementViews(unlockedRecords, daysTogether);

    const recentlyUnlocked = await prisma.petAchievement.findMany({
      where: { petId },
      orderBy: { unlockedAt: "desc" },
      take: 3,
    });

    return NextResponse.json({ achievements, daysTogether, recentlyUnlocked });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengambil achievement." },
      { status: 500 }
    );
  }
}
