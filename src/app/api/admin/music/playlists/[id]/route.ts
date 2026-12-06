import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/emotionReport";

/** DELETE: hapus playlist beserta isinya (admin saja). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    if (!isAdminEmail(session.user.email)) {
      return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
    }
    const { id } = await params;
    const playlist = await prisma.musicPlaylist.findUnique({ where: { id } });
    if (!playlist) {
      return NextResponse.json({ error: "Playlist tidak ditemukan." }, { status: 404 });
    }
    await prisma.musicPlaylist.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghapus playlist." },
      { status: 500 }
    );
  }
}
