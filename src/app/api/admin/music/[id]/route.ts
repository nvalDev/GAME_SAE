import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/lib/emotionReport";
import { deleteMusicFile } from "@/lib/musicStorage";

/**
 * Hapus lagu dari database (admin saja).
 * Botol pesan yang memakai lagu ini TIDAK ikut rusak: snapshot judul/
 * artis/URL-nya tetap disimpan di kapsul, dan file fisiknya hanya
 * dihapus bila tidak ada kapsul mana pun yang masih menunjuk ke file itu.
 */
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
    const track = await prisma.musicTrack.findUnique({ where: { id } });
    if (!track) {
      return NextResponse.json({ error: "Lagu tidak ditemukan." }, { status: 404 });
    }

    const url = track.youtubeId
      ? `https://www.youtube.com/watch?v=${track.youtubeId}`
      : `/api/music/${track.fileName}`;
    // Lepas relasi dari kapsul; snapshot judul/artis/URL tetap tinggal di kapsul.
    await prisma.timeCapsule.updateMany({
      where: { songId: track.id },
      data: { songId: null },
    });
    await prisma.musicTrack.delete({ where: { id: track.id } });

    const stillReferenced = await prisma.timeCapsule.count({
      where: { songUrl: url },
    });
    if (stillReferenced === 0 && track.fileName) {
      await deleteMusicFile(track.fileName);
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghapus lagu." },
      { status: 500 }
    );
  }
}
