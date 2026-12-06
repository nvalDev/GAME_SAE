import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { toMusicStateView } from "@/lib/music";

const SOURCES = ["library", "youtube", "playlist"] as const;

/**
 * PATCH: ubah state backsound BERSAMA panggung ini (kedua pemain melihat
 * perubahan yang sama). Body parsial:
 * { source?, trackId?, youtube?: {videoId,title,channelTitle}|null,
 *   playlistId?, playlistIndex?, isPlaying?, volume? }
 * Field yang tidak dikirim tidak diubah.
 */
export async function PATCH(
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
    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      select: { id: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const data: Record<string, unknown> = { musicUpdatedAt: new Date() };

    if ("source" in body) {
      if (!(SOURCES as readonly string[]).includes(String(body.source))) {
        return NextResponse.json({ error: "Sumber musik tidak valid." }, { status: 400 });
      }
      data.musicSource = String(body.source);
    }
    if ("trackId" in body) {
      if (body.trackId !== null && typeof body.trackId !== "string") {
        return NextResponse.json({ error: "Track tidak valid." }, { status: 400 });
      }
      if (typeof body.trackId === "string" && body.trackId) {
        const track = await prisma.musicTrack.findUnique({ where: { id: body.trackId } });
        if (!track) {
          return NextResponse.json({ error: "Lagunya tidak ditemukan." }, { status: 400 });
        }
      }
      data.musicTrackId = body.trackId || null;
    }
    if ("youtube" in body) {
      if (body.youtube === null) {
        data.musicYoutubeId = null;
        data.musicYoutubeTitle = null;
        data.musicYoutubeChannel = null;
      } else {
        const yt = body.youtube as { videoId?: unknown; title?: unknown; channelTitle?: unknown };
        const videoId = typeof yt?.videoId === "string" ? yt.videoId.trim() : "";
        const title = typeof yt?.title === "string" ? yt.title.trim().slice(0, 120) : "";
        if (!/^[\w-]{6,20}$/.test(videoId) || !title) {
          return NextResponse.json({ error: "Lagunya tidak ditemukan ♥" }, { status: 400 });
        }
        data.musicYoutubeId = videoId;
        data.musicYoutubeTitle = title;
        data.musicYoutubeChannel =
          typeof yt.channelTitle === "string" && yt.channelTitle.trim()
            ? yt.channelTitle.trim().slice(0, 120)
            : null;
      }
    }
    if ("playlistId" in body) {
      if (body.playlistId !== null && typeof body.playlistId !== "string") {
        return NextResponse.json({ error: "Playlist tidak valid." }, { status: 400 });
      }
      if (typeof body.playlistId === "string" && body.playlistId) {
        const pl = await prisma.musicPlaylist.findUnique({ where: { id: body.playlistId } });
        if (!pl) {
          return NextResponse.json({ error: "Playlist tidak ditemukan." }, { status: 400 });
        }
      }
      data.musicPlaylistId = body.playlistId || null;
    }
    if ("playlistIndex" in body) {
      const idx = Number(body.playlistIndex);
      if (!Number.isFinite(idx) || idx < 0) {
        return NextResponse.json({ error: "Indeks playlist tidak valid." }, { status: 400 });
      }
      data.musicPlaylistIndex = Math.floor(idx);
    }
    if ("isPlaying" in body) {
      data.musicIsPlaying = body.isPlaying === true;
    }
    if ("loopMode" in body) {
      if (!["off", "all", "one"].includes(String(body.loopMode))) {
        return NextResponse.json({ error: "Mode loop tidak valid." }, { status: 400 });
      }
      data.musicLoopMode = String(body.loopMode);
    }
    if ("shuffle" in body) {
      data.musicShuffle = body.shuffle === true;
    }
    if ("positionSec" in body) {
      const pos = Number(body.positionSec);
      if (!Number.isFinite(pos) || pos < 0 || pos > 86400) {
        return NextResponse.json({ error: "Posisi lagu tidak valid." }, { status: 400 });
      }
      data.musicPositionSec = Math.floor(pos);
    }
    if ("volume" in body) {
      const vol = Number(body.volume);
      if (!Number.isFinite(vol) || vol < 0 || vol > 100) {
        return NextResponse.json({ error: "Volume harus 0-100 ya ♥" }, { status: 400 });
      }
      data.musicVolume = Math.round(vol);
    }

    const pet = await prisma.pet.update({
      where: { id: petId },
      data: data as never,
    });

    return NextResponse.json({ ok: true, musicState: toMusicStateView(pet) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan state musik." },
      { status: 500 }
    );
  }
}
