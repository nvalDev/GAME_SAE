import { NextResponse } from "next/server";
import path from "path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isNoteEmotion } from "@/lib/emotions";
import { deleteVoiceFile, voiceExtFrom } from "@/lib/voiceStorage";

const MAX_BYTES = 5_000_000;

/** Ganti rekaman pesan suara milik sendiri (rekam ulang). */
export async function POST(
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

    const log = await prisma.interactionLog.findUnique({ where: { id: logId } });
    if (!log || log.petId !== petId) {
      return NextResponse.json({ error: "Pesan tidak ditemukan." }, { status: 404 });
    }
    if (log.userId !== userId) {
      return NextResponse.json(
        { error: "Hanya pengirim yang bisa mengganti suaranya." },
        { status: 403 }
      );
    }

    const form = await req.formData();
    const file = form.get("file");
    const emotionRaw = form.get("emotion") ? String(form.get("emotion")) : null;
    if (emotionRaw !== null && !isNoteEmotion(emotionRaw)) {
      return NextResponse.json({ error: "Emosi tidak valid." }, { status: 400 });
    }
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "Rekaman suara kosong." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Rekaman maksimal 5MB." }, { status: 400 });
    }

    const name = file instanceof File ? file.name : "suara.webm";
    const ext = voiceExtFrom(name, file.type || "");

    const rand = Math.random().toString(36).slice(2, 8);
    const fileName = `${petId}-${Date.now()}-${rand}.${ext}`;
    // BYTEA di Neon (aman serverless); file lama hanya dihapus bila rekaman
    // sebelumnya memang masih berupa file di disk (belum ada audioData).
    const buffer = Buffer.from(await file.arrayBuffer());
    const audioUrl = `/api/voice/${fileName}`;

    if (!log.audioData && log.audioUrl && log.audioUrl.startsWith("/api/voice/")) {
      await deleteVoiceFile(path.basename(log.audioUrl));
    }

    const updated = await prisma.interactionLog.update({
      where: { id: logId },
      data: {
        audioUrl,
        audioData: buffer,
        ...(emotionRaw ? { emotion: emotionRaw } : {}),
        ...(typeof form.get("message") === "string" && (form.get("message") as string).trim()
          ? { message: (form.get("message") as string).trim().slice(0, 80) }
          : !log.message || log.message === "🎤 Pesan suara"
            ? { message: "🎤 Pesan suara" }
            : {}),
      },
    });

    return NextResponse.json({ ok: true, audioUrl: updated.audioUrl, emotion: updated.emotion });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengganti suara." },
      { status: 500 }
    );
  }
}
