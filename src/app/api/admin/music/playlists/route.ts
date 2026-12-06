import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/emotionReport";
import { listPlaylists } from "@/lib/music";

/** GET: daftar playlist (admin). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }
  if (!isAdminEmail(session.user.email)) {
    return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
  }
  return NextResponse.json({ playlists: await listPlaylists() });
}

/** POST: buat playlist YouTube baru. Body: { title (1..80), description? (maks 200) } */
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    if (!isAdminEmail(session.user.email)) {
      return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const description =
      typeof body?.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 200)
        : null;
    if (!title) {
      return NextResponse.json({ error: "Judul playlistnya dulu ya ♥" }, { status: 400 });
    }
    if (title.length > 80) {
      return NextResponse.json({ error: "Judul maksimal 80 karakter ya ♥" }, { status: 400 });
    }
    const playlist = await prisma.musicPlaylist.create({
      data: { title, description, createdById: session.user.id ?? null },
    });
    return NextResponse.json(
      { ok: true, playlist: { ...playlist, tracks: [] } },
      { status: 201 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal membuat playlist." },
      { status: 500 }
    );
  }
}
