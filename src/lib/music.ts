import { prisma } from "@/lib/prisma";

export interface MusicTrackView {
  id: string;
  title: string;
  artist: string | null;
  fileName: string | null;
  /** Sumber lagu: file upload admin atau video YouTube (embed). */
  source: "file" | "youtube";
  youtubeId: string | null;
  /** URL playback: route file auth (Range) atau URL watch YouTube. */
  url: string;
  createdAt: string;
}

type TrackRow = {
  id: string;
  title: string;
  artist: string | null;
  fileName: string | null;
  youtubeId: string | null;
  createdAt: Date;
};

export function toTrackView(t: TrackRow): MusicTrackView {
  return {
    id: t.id,
    title: t.title,
    artist: t.artist,
    fileName: t.fileName,
    source: t.youtubeId ? "youtube" : "file",
    youtubeId: t.youtubeId,
    url: t.youtubeId
      ? `https://www.youtube.com/watch?v=${t.youtubeId}`
      : `/api/music/${t.fileName}`,
    createdAt: t.createdAt.toISOString(),
  };
}

export async function listMusicTracks(): Promise<MusicTrackView[]> {
  // PENTING (performa hosting): pilih kolom ringan saja. Tanpa `select`,
  // Prisma ikut menarik kolom `data` (BYTEA isi file lagu) untuk setiap
  // track — di serverless itu berarti megabyte dipindahkan dari DB hanya
  // untuk dibuang di toTrackView, dan dulu terjadi tiap polling 4 detik.
  const rows = await prisma.musicTrack.findMany({
    orderBy: [{ createdAt: "asc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      artist: true,
      fileName: true,
      youtubeId: true,
      createdAt: true,
    },
  });
  return rows.map(toTrackView);
}

export interface PlaylistTrackView {
  id: string;
  youtubeId: string;
  title: string;
  channelTitle: string | null;
  sortOrder: number;
}

export interface PlaylistView {
  id: string;
  title: string;
  description: string | null;
  tracks: PlaylistTrackView[];
}

/** State backsound BERSAMA untuk satu pet (dilihat & diubah kedua pemain). */
export interface MusicSharedStateView {
  source: "library" | "youtube" | "playlist";
  trackId: string | null;
  youtubeId: string | null;
  youtubeTitle: string | null;
  youtubeChannel: string | null;
  playlistId: string | null;
  playlistIndex: number;
  isPlaying: boolean;
  volume: number;
  positionSec: number;
  loopMode: "off" | "all" | "one";
  shuffle: boolean;
  updatedAt: string;
}

type MusicStateRow = {
  musicSource: string;
  musicTrackId: string | null;
  musicYoutubeId: string | null;
  musicYoutubeTitle: string | null;
  musicYoutubeChannel: string | null;
  musicPlaylistId: string | null;
  musicPlaylistIndex: number;
  musicIsPlaying: boolean;
  musicVolume: number;
  musicPositionSec: number;
  musicLoopMode: string;
  musicShuffle: boolean;
  musicUpdatedAt: Date;
};

export function toMusicStateView(p: MusicStateRow): MusicSharedStateView {
  const source =
    p.musicSource === "youtube" || p.musicSource === "playlist"
      ? p.musicSource
      : "library";
  return {
    source,
    trackId: p.musicTrackId,
    youtubeId: p.musicYoutubeId,
    youtubeTitle: p.musicYoutubeTitle,
    youtubeChannel: p.musicYoutubeChannel,
    playlistId: p.musicPlaylistId,
    playlistIndex: p.musicPlaylistIndex,
    isPlaying: p.musicIsPlaying,
    volume: p.musicVolume,
    positionSec: p.musicPositionSec,
    loopMode: p.musicLoopMode === "off" || p.musicLoopMode === "one" ? p.musicLoopMode : "all",
    shuffle: p.musicShuffle,
    updatedAt: p.musicUpdatedAt.toISOString(),
  };
}

export async function listPlaylists(): Promise<PlaylistView[]> {
  const rows = await prisma.musicPlaylist.findMany({
    include: { tracks: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
    orderBy: [{ createdAt: "asc" }, { title: "asc" }],
  });
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    description: p.description,
    tracks: p.tracks.map((t) => ({
      id: t.id,
      youtubeId: t.youtubeId,
      title: t.title,
      channelTitle: t.channelTitle,
      sortOrder: t.sortOrder,
    })),
  }));
}
