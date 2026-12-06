import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/lib/emotionReport";
import { listMusicTracks, toTrackView } from "@/lib/music";
import { voiceExtFrom } from "@/lib/voiceStorage";

const MAX_BYTES = 15_000_000;

/** GET: daftar lagu (admin). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }
  if (!isAdminEmail(session.user.email)) {
    return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
  }
  return NextResponse.json({ tracks: await listMusicTracks() });
}

/**
 * POST: tambah lagu ke database backsound panggung (admin saja).
 * Dua cara:
 *  - multipart: file (audio), title (wajib, maks 80), artist (opsional, maks 80)
 *  - JSON: { youtube: { videoId, title, channelTitle } } — lagu diambil dari
 *    YouTube (hasil pencarian `/api/music/youtube/search`), disimpan sebagai
 *    referensi video saja (tanpa file). Video yang sama tidak diduplikat:
 *    bila sudah ada, track yang ada dikembalikan dengan alreadyExists.
 */
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    if (!isAdminEmail(session.user.email)) {
      return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") ?? "";

    // Jalur YouTube: JSON { youtube: { videoId, title, channelTitle } }
    if (!contentType.includes("multipart/form-data")) {
      const body = await req.json().catch(() => ({}));
      const yt = body?.youtube as
        | { videoId?: unknown; title?: unknown; channelTitle?: unknown }
        | null
        | undefined;
      const videoId = typeof yt?.videoId === "string" ? yt.videoId.trim() : "";
      const ytTitle = typeof yt?.title === "string" ? yt.title.trim().slice(0, 80) : "";
      const channelTitle =
        typeof yt?.channelTitle === "string" && yt.channelTitle.trim()
          ? yt.channelTitle.trim().slice(0, 80)
          : null;
      if (!/^[\w-]{6,20}$/.test(videoId) || !ytTitle) {
        return NextResponse.json({ error: "Lagunya tidak ditemukan ♥" }, { status: 400 });
      }
      const existing = await prisma.musicTrack.findFirst({ where: { youtubeId: videoId } });
      if (existing) {
        return NextResponse.json({
          ok: true,
          alreadyExists: true,
          track: toTrackView(existing),
        });
      }
      const track = await prisma.musicTrack.create({
        data: {
          title: ytTitle,
          artist: channelTitle,
          fileName: null,
          youtubeId: videoId,
          uploadedById: session.user.id ?? null,
        },
      });
      return NextResponse.json({ ok: true, track: toTrackView(track) }, { status: 201 });
    }

    const form = await req.formData();
    const title = String(form.get("title") ?? "").trim();
    const artistRaw = String(form.get("artist") ?? "").trim();
    const file = form.get("file");

    if (!title) {
      return NextResponse.json({ error: "Judul lagu wajib diisi ♥" }, { status: 400 });
    }
    if (title.length > 80) {
      return NextResponse.json({ error: "Judul maksimal 80 karakter ya ♥" }, { status: 400 });
    }
    if (artistRaw.length > 80) {
      return NextResponse.json({ error: "Artis maksimal 80 karakter ya ♥" }, { status: 400 });
    }
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "File lagunya kosong ♥" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Ukuran lagu maksimal 15MB ya ♥" }, { status: 400 });
    }

    const name = file instanceof File ? file.name : "lagu.mp3";
    const ext = voiceExtFrom(name, file.type || "");
    const rand = Math.random().toString(36).slice(2, 8);
    const fileName = `music-${Date.now()}-${rand}.${ext}`;
    // BYTEA di Neon (aman di Vercel tanpa persistent disk)
    const buffer = Buffer.from(await file.arrayBuffer());

    const track = await prisma.musicTrack.create({
      data: {
        title,
        artist: artistRaw || null,
        fileName,
        data: buffer,
        uploadedById: session.user.id ?? null,
      },
    });

    return NextResponse.json({ ok: true, track: toTrackView(track) }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menambahkan lagu." },
      { status: 500 }
    );
  }
}
