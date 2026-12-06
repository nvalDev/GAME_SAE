import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { isNoteEmotion } from "@/lib/emotions";

/**
 * Love-note TANPA batas harian — sengaja, karena setiap catatan
 * (beserta emosi yang dipilih) masuk evaluasi emosi bulanan.
 * Emosi valid: senang | sedih | capek | malu (default senang).
 */
export async function PUT(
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
    const body = await req.json();
    const trimmed = typeof body?.note === "string" ? body.note.trim() : "";
    if (trimmed.length > 80) {
      return NextResponse.json(
        { error: "Catatan cinta maksimal 80 karakter." },
        { status: 400 }
      );
    }
    if (body?.emotion !== undefined && !isNoteEmotion(body.emotion)) {
      return NextResponse.json(
        { error: "Emosi tidak valid. Pilih: senang, sedih, capek, atau malu." },
        { status: 400 }
      );
    }
    const emotion = isNoteEmotion(body?.emotion) ? body.emotion : "senang";

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const petUpdated = await prisma.pet.update({
      where: { id: petId },
      data: { loveNote: trimmed || null },
    });

    // Setiap pesan tercatat (dengan emosinya) untuk rekap emosi harian/bulanan.
    if (trimmed) {
      await prisma.interactionLog.create({
        data: { petId, userId, action: "LOVE_NOTE", emotion, message: trimmed },
      });
    }

    return NextResponse.json({ pet: petUpdated, emotion });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan catatan." },
      { status: 500 }
    );
  }
}
