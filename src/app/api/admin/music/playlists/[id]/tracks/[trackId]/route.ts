import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/emotionReport";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email) {
    return { error: NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 }) };
  }
  if (!isAdminEmail(session.user.email)) {
    return { error: NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 }) };
  }
  return { session };
}

/** Rapikan urutan jadi 10, 20, 30, ... setelah perubahan apa pun. */
async function reindex(playlistId: string) {
  const tracks = await prisma.musicPlaylistTrack.findMany({
    where: { playlistId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  await prisma.$transaction(
    tracks.map((t, i) =>
      prisma.musicPlaylistTrack.update({ where: { id: t.id }, data: { sortOrder: (i + 1) * 10 } })
    )
  );
  return tracks;
}

/** DELETE: keluarkan satu lagu dari playlist (admin saja). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; trackId: string }> }
) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;
    const { id: playlistId, trackId } = await params;
    const track = await prisma.musicPlaylistTrack.findUnique({ where: { id: trackId } });
    if (!track || track.playlistId !== playlistId) {
      return NextResponse.json({ error: "Lagu tidak ditemukan di playlist ini." }, { status: 404 });
    }
    await prisma.musicPlaylistTrack.delete({ where: { id: trackId } });
    await reindex(playlistId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghapus lagu dari playlist." },
      { status: 500 }
    );
  }
}

/**
 * POST: geser urutan lagu. Body: { direction: "up" | "down" }
 * Mengembalikan daftar id lagu terurut terbaru.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; trackId: string }> }
) {
  try {
    const { error } = await requireAdmin();
    if (error) return error;
    const { id: playlistId, trackId } = await params;
    const body = await req.json().catch(() => ({}));
    const direction = body?.direction === "down" ? "down" : "up";

    const tracks = await prisma.musicPlaylistTrack.findMany({
      where: { playlistId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx === -1) {
      return NextResponse.json({ error: "Lagu tidak ditemukan di playlist ini." }, { status: 404 });
    }
    const swapWith = direction === "up" ? idx - 1 : idx + 1;
    if (swapWith < 0 || swapWith >= tracks.length) {
      return NextResponse.json({ ok: true, order: tracks.map((t) => t.id) });
    }
    const reordered = [...tracks];
    [reordered[idx], reordered[swapWith]] = [reordered[swapWith], reordered[idx]];
    await prisma.$transaction(
      reordered.map((t, i) =>
        prisma.musicPlaylistTrack.update({ where: { id: t.id }, data: { sortOrder: (i + 1) * 10 } })
      )
    );
    return NextResponse.json({ ok: true, order: reordered.map((t) => t.id) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menggeser lagu." },
      { status: 500 }
    );
  }
}
