import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listMusicTracks } from "@/lib/music";

/** Daftar lagu backsound panggung untuk semua anggota yang login. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }
  const tracks = await listMusicTracks();
  return NextResponse.json({ tracks });
}
