import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { METIME_NOTES, METIME_NOTE_MAX } from "@/lib/constants";

/**
 * Aktif/nonaktifkan mode Me-Time (Safe Space) milik pemain yang login.
 * Body: { active: boolean, note?: string | null }
 * `note` adalah keterangan bebas "lagi ngapain" (maks 60 karakter) —
 * preset cepat dari METIME_NOTES boleh, teks sendiri juga boleh, supaya
 * kedua pemain bisa saling tahu lagi ngapain aja.
 * Saat aktif: decay hunger/happiness/energy kucing di-pause (computeStatus),
 * kucing tampil bersantai di Cat Box, pasangan bisa titip snack/selimut.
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
    const active = body?.active === true;
    const noteRaw = body?.note ?? null;

    if (active && noteRaw !== null && noteRaw !== undefined) {
      const asString = String(noteRaw).trim();
      if (asString.length > METIME_NOTE_MAX) {
        return NextResponse.json(
          { error: `Keterangannya maksimal ${METIME_NOTE_MAX} karakter ya ♥` },
          { status: 400 }
        );
      }
    }

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const note: string | null = active
      ? (typeof noteRaw === "string" && noteRaw.trim()
          ? noteRaw.trim()
          : METIME_NOTES[0])
      : null;

    const updated = await prisma.petMember.update({
      where: { petId_userId: { petId, userId } },
      data: { isMeTimeMode: active, meTimeNote: note },
    });

    return NextResponse.json({
      ok: true,
      isMeTimeMode: updated.isMeTimeMode,
      meTimeNote: updated.meTimeNote,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengubah mode me-time." },
      { status: 500 }
    );
  }
}
