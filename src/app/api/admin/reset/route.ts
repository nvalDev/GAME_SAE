import { NextResponse } from "next/server";
import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/lib/emotionReport";
import { deleteVoiceFile } from "@/lib/voiceStorage";

type ResetScope = "emotion" | "status" | "activity" | "all";

const PET_DEFAULTS = {
  hunger: 80,
  happiness: 80,
  energy: 80,
  cleanliness: 90,
  xp: 0,
  level: 1,
  sleeping: false,
  loveNote: null,
};

async function deleteVoiceFiles(audioUrls: (string | null)[]) {
  for (const url of audioUrls) {
    if (!url || !url.startsWith("/api/voice/")) continue;
    await deleteVoiceFile(path.basename(url));
  }
}

async function collectVoiceUrls() {
  const rows = await prisma.interactionLog.findMany({
    where: { audioUrl: { not: null } },
    select: { audioUrl: true },
  });
  return rows.map((r) => r.audioUrl);
}

/**
 * Reset progres khusus admin — hanya SAE (divalidasi juga di server).
 * Scope:
 *  - emotion: hapus semua love-note beremosi (+ file suara), loveNote dikosongkan
 *  - status:  status pet kembali default, XP/level dari nol
 *  - activity: hapus semua log interaksi + achievement (+ file suara & loveNote)
 *  - all:     semuanya + nama/tujuan kucing per member dikosongkan,
 *             adoptedAt di-reset ke hari ini (hitungan hari mulai dari 0)
 */
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    if (!isAdminEmail(session.user.email)) {
      return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const scope = body?.scope as ResetScope;
    if (!["emotion", "status", "activity", "all"].includes(scope)) {
      return NextResponse.json({ error: "Scope reset tidak valid." }, { status: 400 });
    }

    const counts: Record<string, number> = {};
    const now = new Date();

    if (scope === "emotion" || scope === "activity" || scope === "all") {
      const voiceUrls = await collectVoiceUrls();
      await deleteVoiceFiles(voiceUrls);
      counts.voiceFilesDeleted = voiceUrls.length;
    }

    if (scope === "emotion") {
      const del = await prisma.interactionLog.deleteMany({
        where: { action: "LOVE_NOTE" },
      });
      counts.deletedEmotionLogs = del.count;
      await prisma.pet.updateMany({ data: { loveNote: null } });
    }

    if (scope === "status") {
      const upd = await prisma.pet.updateMany({
        data: { ...PET_DEFAULTS, lastUpdatedAt: now },
      });
      counts.petsReset = upd.count;
    }

    if (scope === "activity") {
      const delAch = await prisma.petAchievement.deleteMany({});
      const delLogs = await prisma.interactionLog.deleteMany({});
      counts.deletedAchievements = delAch.count;
      counts.deletedLogs = delLogs.count;
      await prisma.pet.updateMany({ data: { loveNote: null } });
    }

    if (scope === "all") {
      const delAch = await prisma.petAchievement.deleteMany({});
      const delLogs = await prisma.interactionLog.deleteMany({});
      counts.deletedAchievements = delAch.count;
      counts.deletedLogs = delLogs.count;
      const updPets = await prisma.pet.updateMany({
        data: {
          ...PET_DEFAULTS,
          lastUpdatedAt: now,
          adoptedAt: now,
          anniversaryStartDate: now,
          nickname: null,
          collarColor: "#FF5C97",
          pattern: "plain",
          bgTheme: "day",
        },
      });
      counts.petsReset = updPets.count;
      const updMembers = await prisma.petMember.updateMany({
        data: { catName: null, catPurpose: null },
      });
      counts.memberNamesCleared = updMembers.count;
    }

    return NextResponse.json({ ok: true, scope, counts });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Reset gagal." },
      { status: 500 }
    );
  }
}
