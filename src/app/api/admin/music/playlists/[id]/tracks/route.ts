import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/emotionReport";

/** POST: tambah satu video YouTube ke playlist (admin saja).
 * Body: { videoId, title, channelTitle? }
 * Video yang sama tidak diduplikat dalam satu playlist.
 */
export async function POST(
  req: Request,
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
    const { id: playlistId } = await params;
    const body = await req.json().catch(() => ({}));
    const videoId = typeof body?.videoId === "string" ? body.videoId.trim() : "";
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
    const channelTitle =
      typeof body?.channelTitle === "string" && body.channelTitle.trim()
        ? body.channelTitle.trim().slice(0, 120)
        : null;
    if (!/^[\w-]{6,20}$/.test(videoId) || !title) {
      return NextResponse.json({ error: "Lagunya tidak ditemukan ♥" }, { status: 400 });
    }

    const playlist = await prisma.musicPlaylist.findUnique({ where: { id: playlistId } });
    if (!playlist) {
      return NextResponse.json({ error: "Playlist tidak ditemukan." }, { status: 404 });
    }

    const existing = await prisma.musicPlaylistTrack.findFirst({
      where: { playlistId, youtubeId: videoId },
    });
    if (existing) {
      return NextResponse.json({ ok: true, alreadyExists: true, track: existing });
    }

    const last = await prisma.musicPlaylistTrack.findFirst({
      where: { playlistId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const track = await prisma.musicPlaylistTrack.create({
      data: {
        playlistId,
        youtubeId: videoId,
        title,
        channelTitle,
        sortOrder: (last?.sortOrder ?? 0) + 10,
      },
    });
    return NextResponse.json({ ok: true, track }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menambah lagu ke playlist." },
      { status: 500 }
    );
  }
}
