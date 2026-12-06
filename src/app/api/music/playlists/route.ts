import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listPlaylists } from "@/lib/music";

/** Daftar playlist YouTube untuk backsound panggung (semua yang login). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }
  return NextResponse.json({ playlists: await listPlaylists() });
}
