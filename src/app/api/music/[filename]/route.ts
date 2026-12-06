import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findMusicPath } from "@/lib/musicStorage";

const CONTENT_TYPES: Record<string, string> = {
  webm: "audio/webm",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
};

/**
 * Sajikan file lagu backsound / lagu botol pesan (harus login).
 * Mendukung HTTP Range (206) seperti playback pesan suara, supaya
 * <audio> di semua browser bisa memutar & seek dengan benar.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }

  const { filename } = await params;
  if (!/^[\w-]+\.(webm|m4a|mp3|ogg|wav)$/.test(filename)) {
    return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  // BYTEA di Neon dulu (track, lalu snapshot kapsul), terakhir file lama di disk.
  let data: Buffer | null = null;
  const track = await prisma.musicTrack.findFirst({
    where: { fileName: filename },
    select: { data: true },
  });
  if (track?.data) {
    data = Buffer.from(track.data);
  } else {
    const capsule = await prisma.timeCapsule.findFirst({
      where: { songUrl: `/api/music/${filename}` },
      select: { songData: true },
    });
    if (capsule?.songData) {
      data = Buffer.from(capsule.songData);
    } else {
      const filePath = await findMusicPath(filename);
      if (filePath) data = await fs.readFile(filePath);
    }
  }
  if (!data) {
    return NextResponse.json({ error: "File lagu tidak ditemukan." }, { status: 404 });
  }
  const size = data.length;

  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range) {
    if (!range[1] && range[2]) {
      const suffix = Number(range[2]);
      const slice = suffix > 0 ? data.subarray(Math.max(0, size - suffix)) : data.subarray(0, 0);
      return new NextResponse(new Uint8Array(slice), {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=3600",
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${Math.max(0, size - slice.length)}-${size - 1}/${size}`,
          "Content-Length": String(slice.length),
        },
      });
    }
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Number(range[2]) : size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" },
      });
    }
    const clampedEnd = Math.min(end, size - 1);
    const slice = data.subarray(start, clampedEnd + 1);
    return new NextResponse(new Uint8Array(slice), {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${clampedEnd}/${size}`,
        "Content-Length": String(slice.length),
      },
    });
  }

  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=3600",
      "Accept-Ranges": "bytes",
      "Content-Length": String(size),
    },
  });
}
