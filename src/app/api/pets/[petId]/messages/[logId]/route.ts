import { NextResponse } from "next/server";
import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isNoteEmotion } from "@/lib/emotions";
import { deleteVoiceFile } from "@/lib/voiceStorage";

async function loadOwnLog(petId: string, logId: string, userId: string) {
  const log = await prisma.interactionLog.findUnique({ where: { id: logId } });
  if (!log || log.petId !== petId) return { error: "Pesan tidak ditemukan.", status: 404 as const };
  if (log.userId !== userId) {
    return { error: "Hanya pengirim yang bisa mengubah pesannya.", status: 403 as const };
  }
  const membership = await prisma.petMember.findFirst({ where: { petId, userId } });
  if (!membership) return { error: "Akses ditolak.", status: 403 as const };
  return { log };
}

async function deleteAudioFile(audioUrl?: string | null) {
  if (!audioUrl || !audioUrl.startsWith("/api/voice/")) return;
  await deleteVoiceFile(path.basename(audioUrl));
}

/** Setelah edit/hapus: sinkronkan loveNote pet dengan pesan terbaru yang tersisa. */
async function syncPetLoveNote(petId: string, changedLogId: string) {
  const latest = await prisma.interactionLog.findFirst({
    where: { petId, action: "LOVE_NOTE" },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) {
    await prisma.pet.update({ where: { id: petId }, data: { loveNote: null } });
    return;
  }
  if (latest.id === changedLogId) {
    await prisma.pet.update({
      where: { id: petId },
      data: { loveNote: latest.message ?? "🎤 Pesan suara" },
    });
  }
}

/** Edit teks (dan/atau emosi) pesan milik sendiri. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ petId: string; logId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId, logId } = await params;
    const loaded = await loadOwnLog(petId, logId, userId);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }
    const log = loaded.log;

    const body = await req.json().catch(() => ({}));
    const data: { message?: string; emotion?: string } = {};

    if (body.emotion !== undefined) {
      if (!isNoteEmotion(body.emotion)) {
        return NextResponse.json({ error: "Emosi tidak valid." }, { status: 400 });
      }
      data.emotion = body.emotion;
    }
    if (body.message !== undefined) {
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!log.audioUrl && message.length === 0) {
        return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
      }
      if (message.length > 80) {
        return NextResponse.json({ error: "Pesan maksimal 80 karakter." }, { status: 400 });
      }
      // Voice note: caption kosong berarti pertahankan placeholder.
      data.message = log.audioUrl ? message || "🎤 Pesan suara" : message;
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Tidak ada perubahan." }, { status: 400 });
    }

    const updated = await prisma.interactionLog.update({
      where: { id: logId },
      data,
    });
    await syncPetLoveNote(petId, logId);

    return NextResponse.json({ ok: true, log: updated });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengedit pesan." },
      { status: 500 }
    );
  }
}

/** Hapus pesan (teks/voice) milik sendiri. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ petId: string; logId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId, logId } = await params;
    const loaded = await loadOwnLog(petId, logId, userId);
    if ("error" in loaded) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }

    const audioUrl = loaded.log.audioUrl;
    await prisma.interactionLog.delete({ where: { id: logId } });
    await deleteAudioFile(audioUrl);
    await syncPetLoveNote(petId, logId);

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghapus pesan." },
      { status: 500 }
    );
  }
}
