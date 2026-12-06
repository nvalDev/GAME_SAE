import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export interface YoutubeSearchResult {
  videoId: string;
  title: string;
  channelTitle: string | null;
  thumbnail: string | null;
}

/**
 * Cari lagu/video musik lewat YouTube Data API v3 untuk dibungkus ke
 * botol pesan berjangka. Butuh YOUTUBE_API_KEY di .env — tanpa itu
 * route menjawab 503 yang jujur (fitur YouTube nonaktif, dua sumber
 * lagu lain tetap jalan seperti biasa).
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Pencarian YouTube belum diatur (YOUTUBE_API_KEY kosong). Daniel bisa mengisinya di .env ya ♥",
      },
      { status: 503 }
    );
  }

  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (!q) {
    return NextResponse.json({ error: "Kata kuncinya dulu ya ♥" }, { status: 400 });
  }

  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "8",
    q,
    key: apiKey,
  });

  let data: {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
    }>;
  };
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) {
      return NextResponse.json(
        { configured: true, error: "YouTube-nya lagi tidak bisa dicari... coba lagi pelan-pelan ya ♥" },
        { status: 502 }
      );
    }
    data = await res.json();
  } catch {
    return NextResponse.json(
      { configured: true, error: "YouTube-nya lagi tidak bisa dicari... coba lagi pelan-pelan ya ♥" },
      { status: 502 }
    );
  }

  // Judul dari YouTube masih berisi HTML entity (&amp; dsb) — decode supaya
  // tampil bersih di UI.
  const decodeEntities = (s: string) =>
    s
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");

  const results: YoutubeSearchResult[] = (data.items ?? [])
    .filter((it) => it.id?.videoId && it.snippet?.title)
    .map((it) => ({
      videoId: it.id!.videoId as string,
      title: decodeEntities(it.snippet!.title as string),
      channelTitle: it.snippet?.channelTitle ? decodeEntities(it.snippet.channelTitle) : null,
      thumbnail: it.snippet?.thumbnails?.medium?.url ?? it.snippet?.thumbnails?.default?.url ?? null,
    }));

  return NextResponse.json(
    { configured: true, results },
    { headers: { "Cache-Control": "private, max-age=300" } }
  );
}
