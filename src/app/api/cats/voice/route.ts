import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isNoteEmotion } from "@/lib/emotions";
import { voiceExtFrom } from "@/lib/voiceStorage";

const MAX_BYTES = 5_000_000;

/**
 * Pesan suara ke pasangan: rekaman disimpan sebagai file di
 * public/uploads/voice/ dan dicatat sebagai LOVE_NOTE beremosi
 * (masuk arsip chat + rekap emosi, tanpa batas kirim).
 */
export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }

    const form = await req.formData();
    const petId = String(form.get("petId") ?? "");
    const emotionRaw = form.get("emotion") ? String(form.get("emotion")) : null;
    const file = form.get("file");

    if (!petId) {
      return NextResponse.json({ error: "petId wajib diisi." }, { status: 400 });
    }
    if (emotionRaw !== null && !isNoteEmotion(emotionRaw)) {
      return NextResponse.json({ error: "Emosi tidak valid." }, { status: 400 });
    }
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "Rekaman suara kosong." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Rekaman maksimal 5MB." }, { status: 400 });
    }

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const name = file instanceof File ? file.name : "suara.webm";
    const ext = voiceExtFrom(name, file.type || "");

    const rand = Math.random().toString(36).slice(2, 8);
    const fileName = `${petId}-${Date.now()}-${rand}.${ext}`;
    // Isi rekaman disimpan sebagai BYTEA di Neon (aman di Vercel/serverless
    // tanpa persistent disk); fileName tetap generasi URL /api/voice/...
    const buffer = Buffer.from(await file.arrayBuffer());
    const audioUrl = `/api/voice/${fileName}`;

    const emotion = isNoteEmotion(emotionRaw) ? emotionRaw : "senang";
    await prisma.interactionLog.create({
      data: {
        petId,
        userId,
        action: "LOVE_NOTE",
        emotion,
        message: "🎤 Pesan suara",
        audioUrl,
        audioData: buffer,
      },
    });
    await prisma.pet.update({
      where: { id: petId },
      data: { loveNote: "🎤 Pesan suara" },
    });

    return NextResponse.json({ ok: true, audioUrl, emotion });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengirim pesan suara." },
      { status: 500 }
    );
  }
}
