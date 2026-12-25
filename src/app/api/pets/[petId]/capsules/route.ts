import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { CAPSULE_DURATIONS, CAPSULE_MAX_LENGTH, DAY_MS } from "@/lib/constants";
import type { CapsuleDuration } from "@/lib/constants";
import { voiceExtFrom } from "@/lib/voiceStorage";

const MAX_SONG_BYTES = 15_000_000;

export interface CapsuleView {
  id: string;
  authorId: string;
  authorName: string | null;
  createdAt: string;
  unlockAt: string;
  locked: boolean;
  daysRemaining: number | null;
  /** Hanya terisi setelah unlockAt tiba — sebelum itu tidak pernah dikirim. */
  content: string | null;
  openedAt: string | null;
  /** Lagu yang dibungkus dalam botol — ikut terkunci sampai waktunya tiba. */
  songTitle: string | null;
  songArtist: string | null;
  songUrl: string | null;
}

function toView(
  c: {
    id: string;
    authorId: string;
    content: string;
    unlockAt: Date;
    openedAt: Date | null;
    createdAt: Date;
    songTitle: string | null;
    songArtist: string | null;
    songUrl: string | null;
    author: { name: string | null; email: string };
  },
  now: Date
): CapsuleView {
  const locked = c.unlockAt.getTime() > now.getTime();
  return {
    id: c.id,
    authorId: c.authorId,
    authorName: c.author.name ?? c.author.email.split("@")[0],
    createdAt: c.createdAt.toISOString(),
    unlockAt: c.unlockAt.toISOString(),
    locked,
    daysRemaining: locked ? Math.ceil((c.unlockAt.getTime() - now.getTime()) / DAY_MS) : 0,
    content: locked ? null : c.content,
    openedAt: c.openedAt?.toISOString() ?? null,
    songTitle: locked ? null : c.songTitle,
    songArtist: locked ? null : c.songArtist,
    songUrl: locked ? null : c.songUrl,
  };
}

async function requireMembership(petId: string, userId: string) {
  return prisma.petMember.findFirst({
    where: { petId, userId },
    include: { pet: true },
  });
}

/**
 * GET: daftar botol pesan untuk rak ruangan.
 * Botol yang belum waktunya hanya membawa metadata + hitungan mundur —
 * isi pesannya TIDAK ikut dikirim ke client sama sekali.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ petId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId } = await params;
    const membership = await requireMembership(petId, userId);
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    const now = new Date();
    // Select eksplisit: JANGAN menarik songData (BYTEA audio) saat
    // menampilkan daftar botol — lagu diputar lewat songUrl.
    const rows = await prisma.timeCapsule.findMany({
      where: { petId, authorId: userId },
      select: {
        id: true,
        authorId: true,
        content: true,
        unlockAt: true,
        openedAt: true,
        createdAt: true,
        songTitle: true,
        songArtist: true,
        songUrl: true,
        author: { select: { name: true, email: true } },
      },
      orderBy: [{ unlockAt: "asc" }, { createdAt: "asc" }],
      take: 50,
    });
    return NextResponse.json({ capsules: rows.map((c) => toView(c, now)) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengambil botol pesan." },
      { status: 500 }
    );
  }
}

/**
 * POST: tulis botol pesan baru.
 * Body JSON: { content (1..200), durationDays: 7|30|365,
 *              songId?: string | null,            // lagu dari database admin
 *              youtube?: { videoId, title, channelTitle } | null }
 * Body multipart: content, durationDays, file (audio dari perangkat penulis),
 *                 songTitle? — lagu hasil upload langsung dibungkus ke botol.
 * Lagu apa pun dari tiga sumber itu disimpan sebagai snapshot
 * (judul/artis/URL) supaya momen terbukanya makin emosional — dan botol
 * tetap utuh walau lagu sumbernya suatu saat dihapus dari database.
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
    const contentType = req.headers.get("content-type") ?? "";
    let content = "";
    let durationDays = NaN;
    let songIdRaw = "";
    let youtubeRaw: { videoId?: unknown; title?: unknown; channelTitle?: unknown } | null = null;
    let file: Blob | null = null;
    let uploadedSongTitle = "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      content = String(form.get("content") ?? "").trim();
      durationDays = Number(form.get("durationDays"));
      songIdRaw = String(form.get("songId") ?? "").trim();
      uploadedSongTitle = String(form.get("songTitle") ?? "").trim().slice(0, 120);
      const f = form.get("file");
      if (f instanceof Blob && f.size > 0) file = f;
    } else {
      const body = await req.json().catch(() => ({}));
      content = typeof body?.content === "string" ? body.content.trim() : "";
      durationDays = Number(body?.durationDays);
      songIdRaw = typeof body?.songId === "string" ? body.songId.trim() : "";
      youtubeRaw = body?.youtube ?? null;
    }

    if (!content) {
      return NextResponse.json({ error: "Isi botolnya masih kosong ♥" }, { status: 400 });
    }
    if (content.length > CAPSULE_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Maksimal ${CAPSULE_MAX_LENGTH} karakter ya ♥` },
        { status: 400 }
      );
    }
    if (!(CAPSULE_DURATIONS as readonly number[]).includes(durationDays)) {
      return NextResponse.json(
        { error: "Pilih durasi 7, 30, atau 365 hari ya ♥" },
        { status: 400 }
      );
    }

    const membership = await requireMembership(petId, userId);
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    let songSnapshot: {
      songId: string | null;
      songTitle: string;
      songArtist: string | null;
      songUrl: string;
      songData: Uint8Array<ArrayBuffer> | null;
    } | null = null;

    if (file) {
      // Lagu dari perangkat penulis: isinya langsung jadi snapshot BYTEA botol.
      if (file.size > MAX_SONG_BYTES) {
        return NextResponse.json({ error: "Ukuran lagu maksimal 15MB ya ♥" }, { status: 400 });
      }
      const originalName = file instanceof File ? file.name : "lagu.mp3";
      const ext = voiceExtFrom(originalName, file.type || "");
      const rand = Math.random().toString(36).slice(2, 8);
      const fileName = `capsule-song-${Date.now()}-${rand}.${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const fallbackTitle = originalName.replace(/\.[^.]+$/, "").trim() || "Lagu dari perangkat";
      songSnapshot = {
        songId: null,
        songTitle: uploadedSongTitle || fallbackTitle,
        songArtist: null,
        songUrl: `/api/music/${fileName}`,
        songData: new Uint8Array(buffer),
      };
    } else if (youtubeRaw) {
      const videoId = typeof youtubeRaw.videoId === "string" ? youtubeRaw.videoId.trim() : "";
      const title = typeof youtubeRaw.title === "string" ? youtubeRaw.title.trim().slice(0, 120) : "";
      const channelTitle =
        typeof youtubeRaw.channelTitle === "string" && youtubeRaw.channelTitle.trim()
          ? youtubeRaw.channelTitle.trim().slice(0, 120)
          : null;
      if (!/^[\w-]{6,20}$/.test(videoId) || !title) {
        return NextResponse.json({ error: "Lagunya tidak ditemukan ♥" }, { status: 400 });
      }
      songSnapshot = {
        songId: null,
        songTitle: title,
        songArtist: channelTitle,
        songUrl: `https://www.youtube.com/watch?v=${videoId}`,
        songData: null,
      };
    } else if (songIdRaw) {
      const track = await prisma.musicTrack.findUnique({ where: { id: songIdRaw } });
      if (!track) {
        return NextResponse.json({ error: "Lagunya tidak ditemukan ♥" }, { status: 400 });
      }
      songSnapshot = {
        songId: track.id,
        songTitle: track.title,
        songArtist: track.artist,
        songUrl: track.youtubeId
          ? `https://www.youtube.com/watch?v=${track.youtubeId}`
          : `/api/music/${track.fileName}`,
        songData: track.data ?? null,
      };
    }

    const now = new Date();
    const unlockAt = new Date(now.getTime() + durationDays * DAY_MS);
    const created = await prisma.timeCapsule.create({
      data: { petId, authorId: userId, content, unlockAt, ...(songSnapshot ?? {}) },
      include: { author: { select: { name: true, email: true } } },
    });
    // Jejak aktivitas tanpa membocorkan isi botol yang masih terkunci.
    await prisma.interactionLog.create({
      data: { petId, userId, action: "TIME_CAPSULE" },
    });

    return NextResponse.json(
      { ok: true, capsule: toView(created, now) },
      { status: 201 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan botol pesan." },
      { status: 500 }
    );
  }
}

export type { CapsuleDuration };
