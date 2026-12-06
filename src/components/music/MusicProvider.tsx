"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { MusicSharedStateView, MusicTrackView, PlaylistView } from "@/lib/music";

/** Tipe minimal YouTube IFrame API (hanya untuk kontrol volume & deteksi selesai). */
interface YtPlayerLike {
  setVolume: (volume: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
}
interface YtNamespace {
  Player: new (
    el: string | HTMLElement,
    opts: {
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YtPlayerLike }) => void;
        onStateChange?: (e: { data: number; target: YtPlayerLike }) => void;
      };
    }
  ) => YtPlayerLike;
}
function getYtApi(): YtNamespace | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { YT?: YtNamespace }).YT;
}

export type MusicSource = "library" | "youtube" | "playlist";
export type LoopMode = "off" | "all" | "one";
export interface YtVideoPick {
  videoId: string;
  title: string;
  channelTitle: string | null;
}

interface MusicContextValue {
  tracks: MusicTrackView[];
  playlists: PlaylistView[];
  source: MusicSource;
  switchSource: (s: MusicSource) => void;
  currentTrack: MusicTrackView | null;
  selectLibraryTrack: (id: string) => void;
  bgYtVideo: YtVideoPick | null;
  selectYoutubeVideo: (v: YtVideoPick) => void;
  currentPlaylist: PlaylistView | null;
  playlistTrack: PlaylistView["tracks"][number] | null;
  playlistIndex: number;
  selectPlaylist: (id: string) => void;
  nextPlaylist: () => void;
  prevPlaylist: () => void;
  musicOn: boolean;
  musicVolume: number;
  changeVolume: (delta: number) => void;
  toggleMusic: () => Promise<void>;
  loopMode: LoopMode;
  cycleLoopMode: () => void;
  shuffle: boolean;
  toggleShuffle: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  /** Terapkan state musik bersama dari server (dipanggil Dashboard saat memuat pet). */
  applySharedMusicState: (state: MusicSharedStateView & { petId: string }, tracksHint?: MusicTrackView[]) => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error("useMusic harus di dalam MusicProvider");
  return ctx;
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // abaikan
  }
}

export default function MusicProvider({ children }: { children: ReactNode }) {
  const [tracks, setTracks] = useState<MusicTrackView[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistView[]>([]);
  const [source, setSource] = useState<MusicSource>("library");
  const [selectedMusicId, setSelectedMusicId] = useState<string>("");
  const [bgYtVideo, setBgYtVideo] = useState<YtVideoPick | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>("");
  const [playlistIndex, setPlaylistIndex] = useState(0);
  const [musicOn, setMusicOn] = useState(false);
  const [musicVolume, setMusicVolume] = useState(60);
  const [loopMode, setLoopMode] = useState<LoopMode>("all");
  const [shuffle, setShuffle] = useState(false);

  const musicRef = useRef<HTMLAudioElement | null>(null);
  const ytPlayerRef = useRef<YtPlayerLike | null>(null);
  const ytForRef = useRef<string>("");
  const ytPlayingRef = useRef(false);
  const resumePendingRef = useRef(false);
  const [ytNonce, setYtNonce] = useState(0);
  const [ytApiLoaded, setYtApiLoaded] = useState(false);
  const [ytVolReady, setYtVolReady] = useState(false);
  // Posisi putar absolut: detik untuk memulai iframe YouTube (start=) dan
  // seek elemen audio file. Disimpan per item (yt:<videoId> / file:<trackId>).
  const [ytStartSec, setYtStartSec] = useState(0);
  const restorePosRef = useRef(0);
  const posRef = useRef(0);
  const itemRef = useRef<{
    source: MusicSource;
    trackId: string | null;
    ytId: string | null;
    playlistId: string | null;
    playlistIndex: number;
    isFileTrack: boolean;
  }>({ source: "library", trackId: null, ytId: null, playlistId: null, playlistIndex: 0, isFileTrack: false });
  const restoredRef = useRef(false);
  const onEndedRef = useRef<() => void>(() => undefined);
  // Sinkronisasi state bersama (server per-pet): petId aktif, stempel terakhir
  // yang diterapkan, tanda tangan payload terakhir yang dikirim, dan
  // keinginan "tetap menyala" untuk resume di gestur pertama.
  const petIdRef = useRef<string | null>(null);
  const lastAppliedRef = useRef<string>("");
  const lastSentSigRef = useRef<string>("");
  const wantOnRef = useRef(false);
  const musicOnRef = useRef(false);
  const sourceRef = useRef<MusicSource>("library");
  const persistTimerRef = useRef<number | null>(null);

  const currentTrack =
    tracks.find((t) => t.id === selectedMusicId) ?? tracks[0] ?? null;
  const currentPlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;
  const playlistTrack =
    currentPlaylist && currentPlaylist.tracks.length > 0
      ? currentPlaylist.tracks[Math.min(playlistIndex, currentPlaylist.tracks.length - 1)]
      : null;
  const libYtId = currentTrack?.source === "youtube" ? currentTrack.youtubeId : null;
  const ytPlayId =
    source === "youtube"
      ? (bgYtVideo?.videoId ?? null)
      : source === "playlist"
        ? (playlistTrack?.youtubeId ?? null)
        : libYtId;

  // Cermin item yang sedang diputar (untuk simpan posisi & banding item bersama).
  useEffect(() => {
    itemRef.current = {
      source,
      trackId: currentTrack?.id ?? null,
      ytId: ytPlayId,
      playlistId: currentPlaylist?.id ?? null,
      playlistIndex,
      isFileTrack: source === "library" && currentTrack?.source === "file",
    };
  }, [source, currentTrack?.id, currentTrack?.source, ytPlayId, currentPlaylist?.id, playlistIndex]);

  const readSavedPos = useCallback((key: string | null): number => {
    if (!key) return 0;
    try {
      const raw = localStorage.getItem("emeng-music-pos");
      if (!raw) return 0;
      const o = JSON.parse(raw) as { key?: unknown; pos?: unknown };
      return o?.key === key && typeof o.pos === "number" && o.pos > 2 ? Math.floor(o.pos) : 0;
    } catch {
      return 0;
    }
  }, []);

  const readCurrentPos = useCallback((): number => {
    const it = itemRef.current;
    try {
      if (it.ytId) return ytPlayerRef.current?.getCurrentTime() ?? 0;
      if (it.isFileTrack) return musicRef.current?.currentTime ?? 0;
    } catch {
      // abaikan
    }
    return 0;
  }, []);

  const savePosLocal = useCallback((): number => {
    const it = itemRef.current;
    const key = it.ytId ? `yt:${it.ytId}` : it.isFileTrack && it.trackId ? `file:${it.trackId}` : null;
    if (!key) return posRef.current;
    const pos = Math.floor(readCurrentPos());
    if (pos > 2) {
      try {
        localStorage.setItem("emeng-music-pos", JSON.stringify({ key, pos, at: Date.now() }));
      } catch {
        // abaikan
      }
      posRef.current = pos;
      return pos;
    }
    return posRef.current;
  }, [readCurrentPos]);

  const syncPositionToServer = useCallback((pos: number) => {
    const petId = petIdRef.current;
    if (!petId || pos <= 0) return;
    void fetch(`/api/pets/${petId}/music-state`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ positionSec: pos }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  /** Siapkan posisi lanjut dari simpanan untuk item tertentu. */
  const primeRestorePos = useCallback(
    (key: string | null) => {
      const pos = readSavedPos(key);
      restorePosRef.current = pos;
      posRef.current = pos;
      setYtStartSec(pos);
      return pos;
    },
    [readSavedPos]
  );

  // Simpan posisi berkala (5 detik lokal) + sinkron ke server tiap ~30 detik,
  // dan sekali lagi saat tab disembunyikan/ditinggalkan.
  useEffect(() => {
    if (!musicOn) return;
    let ticks = 0;
    const t = window.setInterval(() => {
      const pos = savePosLocal();
      ticks += 1;
      if (ticks % 6 === 0) syncPositionToServer(pos);
    }, 5000);
    return () => window.clearInterval(t);
  }, [musicOn, savePosLocal, syncPositionToServer]);

  useEffect(() => {
    const save = () => {
      const pos = savePosLocal();
      if (pos > 0) syncPositionToServer(pos);
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [savePosLocal, syncPositionToServer]);

  // --- Muat daftar lagu & playlist ---
  // Dipanggil ulang tiap ganti halaman: provider terpasang sebelum login
  // (daftar kosong), jadi setelah masuk harus mengambil ulang — inilah yang
  // membuat musik tidak terlihat "reset" saat pindah ke panggung.
  const fetchLists = useCallback(async () => {
    try {
      const [tr, pl] = await Promise.all([
        fetch("/api/music").then((r) => (r.ok ? r.json() : { tracks: [] })),
        fetch("/api/music/playlists").then((r) => (r.ok ? r.json() : { playlists: [] })),
      ]);
      setTracks(tr.tracks ?? []);
      setPlaylists(pl.playlists ?? []);
    } catch {
      // belum login / offline — daftar kosong tidak apa-apa
    }
  }, []);

  const pathname = usePathname();
  useEffect(() => {
    void fetchLists();
  }, [pathname, fetchLists]);

  // Cermin state untuk listener gestur (resume) yang dipasang sekali.
  useEffect(() => {
    musicOnRef.current = musicOn;
  }, [musicOn]);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  // Setelah reload penuh, autoplay bisa diblokir browser: state bisa saja
  // sudah "on" tapi player YouTube-nya diam. Pada gestur pertama: coba
  // playVideo() langsung, dan bila tetap tidak bunyi, remount iframe
  // autoplay-nya (nonce) di dalam jendela gestur yang sama.
  useEffect(() => {
    const resume = () => {
      if (!wantOnRef.current) return;
      const it = itemRef.current;
      if (it.ytId) {
        if (ytPlayingRef.current) return;
        setMusicOn(true);
        const p = ytPlayerRef.current;
        if (p) {
          try {
            p.unMute();
            p.playVideo();
          } catch {
            // lanjut ke fallback remount di bawah
          }
          if (!resumePendingRef.current) {
            resumePendingRef.current = true;
            window.setTimeout(() => {
              resumePendingRef.current = false;
              if (wantOnRef.current && !ytPlayingRef.current) {
                setYtNonce((n) => n + 1);
              }
            }, 1200);
          }
          return;
        }
        setYtNonce((n) => n + 1);
        return;
      }
      const a = musicRef.current;
      if (a && a.paused) {
        setMusicOn(true);
        void a.play().catch(() => undefined);
      }
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, []);

  // --- Pulihkan preferensi dari localStorage ---
  useEffect(() => {
    try {
      const src = localStorage.getItem("emeng-music-source");
      if (src === "youtube" || src === "playlist") setSource(src);
      const t = localStorage.getItem("emeng-music-track");
      if (t) setSelectedMusicId(t);
      const v = Number(localStorage.getItem("emeng-music-volume"));
      if (Number.isFinite(v) && v > 0 && v <= 100) setMusicVolume(v);
      const lm = localStorage.getItem("emeng-music-loop");
      if (lm === "off" || lm === "one" || lm === "all") setLoopMode(lm);
      if (localStorage.getItem("emeng-music-shuffle") === "1") setShuffle(true);
      const pl = localStorage.getItem("emeng-music-playlist");
      if (pl) setSelectedPlaylistId(pl);
      const pi = Number(localStorage.getItem("emeng-music-playlist-index"));
      if (Number.isFinite(pi) && pi >= 0) setPlaylistIndex(Math.floor(pi));
      const ytRaw = localStorage.getItem("emeng-music-yt");
      if (ytRaw) {
        const o = JSON.parse(ytRaw) as { videoId?: unknown; title?: unknown; channelTitle?: unknown };
        if (typeof o.videoId === "string" && typeof o.title === "string") {
          setBgYtVideo({
            videoId: o.videoId,
            title: o.title,
            channelTitle: typeof o.channelTitle === "string" ? o.channelTitle : null,
          });
        }
      }
    } catch {
      // abaikan
    }
  }, []);

  // Pilihan default begitu daftarnya datang.
  useEffect(() => {
    if (!selectedMusicId && tracks.length > 0) setSelectedMusicId(tracks[0].id);
  }, [tracks, selectedMusicId]);
  useEffect(() => {
    if (!selectedPlaylistId && playlists.length > 0) {
      setSelectedPlaylistId(playlists[0].id);
    }
  }, [playlists, selectedPlaylistId]);

  // Volume: audio element + persistensi
  useEffect(() => {
    const a = musicRef.current;
    if (a) a.volume = musicVolume / 100;
    store("emeng-music-volume", String(musicVolume));
  }, [musicVolume]);

  // Pulihkan status "on" sekali saat daftar siap (file: coba putar;
  // YouTube: cukup pasang iframe-nya, autoplay mengikuti kebijakan browser).
  useEffect(() => {
    if (restoredRef.current) return;
    if (tracks.length === 0 && playlists.length === 0) return;
    restoredRef.current = true;
    let storedOn = "0";
    let storedSource: string | null = null;
    try {
      storedOn = localStorage.getItem("emeng-music-on") ?? "0";
      storedSource = localStorage.getItem("emeng-music-source");
    } catch {
      return;
    }
    if (storedOn !== "1") return;
    wantOnRef.current = true;
    const effectiveSource: MusicSource =
      storedSource === "youtube" || storedSource === "playlist" ? storedSource : "library";
    setSource(effectiveSource);
    if (effectiveSource === "youtube" || effectiveSource === "playlist") {
      primeRestorePos(
        effectiveSource === "youtube"
          ? bgYtVideo?.videoId
            ? `yt:${bgYtVideo.videoId}`
            : null
          : playlistTrack?.youtubeId
            ? `yt:${playlistTrack.youtubeId}`
            : null
      );
      setMusicOn(true);
      return;
    }
    const storedTrackId = (() => {
      try {
        return localStorage.getItem("emeng-music-track");
      } catch {
        return null;
      }
    })();
    const storedTrack = tracks.find((t) => t.id === storedTrackId) ?? tracks[0];
    if (!storedTrack) return;
    if (storedTrack.source === "youtube") {
      primeRestorePos(storedTrack.youtubeId ? `yt:${storedTrack.youtubeId}` : null);
      setMusicOn(true);
      return;
    }
    primeRestorePos(`file:${storedTrack.id}`);
    const a = musicRef.current;
    if (!a) return;
    a.volume = musicVolume / 100;
    void a
      .play()
      .then(() => setMusicOn(true))
      .catch(() => setMusicOn(false));
    // hanya sekali saat daftar pertama siap
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, playlists]);

  // Ganti track file saat sedang menyala: langsung putar track baru.
  useEffect(() => {
    if (source === "library" && !libYtId && musicOn && selectedMusicId) {
      void musicRef.current?.play().catch(() => setMusicOn(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMusicId]);

  // --- Muat YouTube IFrame API (hanya untuk kontrol volume & event selesai) ---
  useEffect(() => {
    const win = window as unknown as { onYouTubeIframeAPIReady?: () => void };
    if (getYtApi()?.Player) {
      setYtApiLoaded(true);
      return;
    }
    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // abaikan
      }
      setYtApiLoaded(true);
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      document.head.appendChild(s);
    }
  }, []);

  // Aksi saat video selesai, mengikuti mode loop:
  //  - one: ulang lagu yang sama dari nol
  //  - off: berhenti (hormati toggle bersama)
  //  - all: lanjut ke lagu berikutnya (acak bila shuffle menyala)
  useEffect(() => {
    onEndedRef.current = () => {
      if (loopMode === "off") {
        wantOnRef.current = false;
        setMusicOn(false);
        persistOn(false);
        return;
      }
      if (source === "playlist" && currentPlaylist && currentPlaylist.tracks.length > 0) {
        if (loopMode === "one") {
          try {
            ytPlayerRef.current?.seekTo(0, true);
            ytPlayerRef.current?.playVideo();
          } catch {
            // abaikan
          }
          return;
        }
        if (currentPlaylist.tracks.length === 1) {
          try {
            ytPlayerRef.current?.seekTo(0, true);
            ytPlayerRef.current?.playVideo();
          } catch {
            // abaikan
          }
          return;
        }
        // Lagu yang baru selesai mulai lagi dari nol lain kali dipilih.
        try {
          localStorage.removeItem("emeng-music-pos");
        } catch {
          // abaikan
        }
        let next = (playlistIndex + 1) % currentPlaylist.tracks.length;
        if (shuffle) {
          do {
            next = Math.floor(Math.random() * currentPlaylist.tracks.length);
          } while (next === playlistIndex);
        }
        setPlaylistIndex(next);
        store("emeng-music-playlist-index", String(next));
        primeRestorePos(`yt:${currentPlaylist.tracks[next].youtubeId}`);
        return;
      }
      // Video tunggal: loop ditangani parameter loop pada iframe; fallback manual.
      try {
        ytPlayerRef.current?.seekTo(0, true);
        ytPlayerRef.current?.playVideo();
      } catch {
        // abaikan
      }
    };
  });

  // Pasang kontrol volume ke iframe embed yang sedang terpasang (best effort).
  useEffect(() => {
    if (!ytPlayId || !musicOn || !ytApiLoaded) {
      ytPlayerRef.current = null;
      ytForRef.current = "";
      setYtVolReady(false);
      return;
    }
    const yt = getYtApi();
    if (!yt) return;
    const el = document.getElementById("emeng-yt-bg");
    if (!el) return;
    const forKey = `${ytPlayId}:${ytNonce}`;
    if (ytForRef.current === forKey && ytPlayerRef.current) return;
    ytForRef.current = forKey;
    ytPlayingRef.current = false;
    try {
      ytPlayerRef.current = new yt.Player("emeng-yt-bg", {
        events: {
          onReady: (e) => {
            try {
              e.target.setVolume(musicVolume);
            } catch {
              // abaikan
            }
            setYtVolReady(true);
          },
          onStateChange: (e) => {
            if (e.data === 1) ytPlayingRef.current = true;
            else if (e.data === 2) ytPlayingRef.current = false;
            if (e.data === 0) onEndedRef.current();
          },
        },
      });
    } catch {
      ytPlayerRef.current = null;
      ytForRef.current = "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytPlayId, musicOn, ytApiLoaded, ytNonce]);

  useEffect(() => {
    try {
      ytPlayerRef.current?.setVolume(musicVolume);
    } catch {
      // abaikan
    }
  }, [musicVolume, ytVolReady]);

  const persistOn = (on: boolean) => store("emeng-music-on", on ? "1" : "0");

  const switchSource = useCallback((s: MusicSource) => {
    wantOnRef.current = false;
    musicRef.current?.pause();
    setMusicOn(false);
    setSource(s);
    store("emeng-music-source", s);
    store("emeng-music-on", "0");
  }, []);

  const selectLibraryTrack = useCallback(
    (id: string) => {
      savePosLocal();
      setSelectedMusicId(id);
      store("emeng-music-track", id);
      store("emeng-music-source", "library");
      const tr = tracks.find((t) => t.id === id);
      primeRestorePos(
        tr?.source === "file" ? `file:${id}` : tr?.youtubeId ? `yt:${tr.youtubeId}` : null
      );
    },
    [tracks, savePosLocal, primeRestorePos]
  );

  const selectYoutubeVideo = useCallback(
    (v: YtVideoPick) => {
      savePosLocal();
      setBgYtVideo(v);
      store("emeng-music-yt", JSON.stringify(v));
      store("emeng-music-source", "youtube");
      primeRestorePos(`yt:${v.videoId}`);
    },
    [savePosLocal, primeRestorePos]
  );

  const selectPlaylist = useCallback(
    (id: string) => {
      savePosLocal();
      setSelectedPlaylistId(id);
      setPlaylistIndex(0);
      store("emeng-music-playlist", id);
      store("emeng-music-playlist-index", "0");
      store("emeng-music-source", "playlist");
      const pl = playlists.find((p) => p.id === id);
      primeRestorePos(pl?.tracks[0] ? `yt:${pl.tracks[0].youtubeId}` : null);
    },
    [playlists, savePosLocal, primeRestorePos]
  );

  const nextPlaylist = useCallback(() => {
    const pl = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0];
    if (!pl || pl.tracks.length === 0) return;
    savePosLocal();
    let next = (playlistIndex + 1) % pl.tracks.length;
    if (shuffle && pl.tracks.length > 1) {
      do {
        next = Math.floor(Math.random() * pl.tracks.length);
      } while (next === playlistIndex);
    }
    setPlaylistIndex(next);
    store("emeng-music-playlist-index", String(next));
    primeRestorePos(`yt:${pl.tracks[next].youtubeId}`);
  }, [playlists, selectedPlaylistId, playlistIndex, shuffle, savePosLocal, primeRestorePos]);

  const prevPlaylist = useCallback(() => {
    const pl = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0];
    if (!pl || pl.tracks.length === 0) return;
    savePosLocal();
    const prev = (playlistIndex - 1 + pl.tracks.length) % pl.tracks.length;
    setPlaylistIndex(prev);
    store("emeng-music-playlist-index", String(prev));
    primeRestorePos(`yt:${pl.tracks[prev].youtubeId}`);
  }, [playlists, selectedPlaylistId, playlistIndex, savePosLocal, primeRestorePos]);

  const changeVolume = useCallback((delta: number) => {
    setMusicVolume((v) => Math.min(100, Math.max(0, v + delta)));
  }, []);

  const cycleLoopMode = useCallback(() => {
    setLoopMode((m) => {
      const next: LoopMode = m === "off" ? "all" : m === "all" ? "one" : "off";
      store("emeng-music-loop", next);
      return next;
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      store("emeng-music-shuffle", !s ? "1" : "0");
      return !s;
    });
  }, []);

  /** Loncat lagu di perpustakaan (urutan daftar, atau acak bila shuffle). */
  const advanceLibrary = useCallback(
    (dir: 1 | -1) => {
      if (tracks.length === 0) return;
      savePosLocal();
      const curId = currentTrack?.id;
      const idx = Math.max(
        0,
        tracks.findIndex((t) => t.id === curId)
      );
      let nextIdx: number;
      if (shuffle && dir === 1 && tracks.length > 1) {
        do {
          nextIdx = Math.floor(Math.random() * tracks.length);
        } while (nextIdx === idx);
      } else {
        nextIdx = (idx + dir + tracks.length) % tracks.length;
      }
      const nt = tracks[nextIdx];
      if (!nt) return;
      if (nt.id === curId) {
        // Satu-satunya lagu: putar ulang dari nol.
        const a = musicRef.current;
        if (a) {
          try {
            a.currentTime = 0;
            void a.play().catch(() => undefined);
          } catch {
            // abaikan
          }
        } else {
          setYtStartSec(0);
        }
        return;
      }
      setSelectedMusicId(nt.id);
      store("emeng-music-track", nt.id);
      primeRestorePos(
        nt.source === "file" ? `file:${nt.id}` : nt.youtubeId ? `yt:${nt.youtubeId}` : null
      );
    },
    [tracks, currentTrack?.id, shuffle, savePosLocal, primeRestorePos]
  );

  const nextTrack = useCallback(() => {
    if (source === "playlist") nextPlaylist();
    else if (source === "library") advanceLibrary(1);
    // sumber YouTube tunggal: tidak ada lagu berikutnya
  }, [source, nextPlaylist, advanceLibrary]);

  const prevTrack = useCallback(() => {
    if (source === "playlist") prevPlaylist();
    else if (source === "library") advanceLibrary(-1);
  }, [source, prevPlaylist, advanceLibrary]);

  /** Selesai lagu file: off -> berhenti; all -> lagu berikutnya di antrean. */
  const handleFileEnded = useCallback(() => {
    if (loopMode === "off") {
      wantOnRef.current = false;
      setMusicOn(false);
      persistOn(false);
      return;
    }
    if (loopMode === "all") advanceLibrary(1);
    // "one" ditangani atribut loop elemen audio
  }, [loopMode, advanceLibrary]);

  const toggleMusic = useCallback(async () => {
    // Semua sumber YouTube (tab YouTube, playlist, atau track perpustakaan YT):
    // cukup pasang/cabut iframe-nya lewat state.
    if (source === "youtube") {
      if (!bgYtVideo) return;
      const next = !musicOn;
      wantOnRef.current = next;
      if (next) primeRestorePos(`yt:${bgYtVideo.videoId}`);
      else syncPositionToServer(savePosLocal());
      setMusicOn(next);
      persistOn(next);
      store("emeng-music-source", "youtube");
      store("emeng-music-yt", JSON.stringify(bgYtVideo));
      return;
    }
    if (source === "playlist") {
      if (!playlistTrack) return;
      const next = !musicOn;
      wantOnRef.current = next;
      if (next) primeRestorePos(`yt:${playlistTrack.youtubeId}`);
      else syncPositionToServer(savePosLocal());
      setMusicOn(next);
      persistOn(next);
      store("emeng-music-source", "playlist");
      if (currentPlaylist) store("emeng-music-playlist", currentPlaylist.id);
      return;
    }
    // Perpustakaan
    if (libYtId) {
      const next = !musicOn;
      wantOnRef.current = next;
      if (next) primeRestorePos(`yt:${libYtId}`);
      else syncPositionToServer(savePosLocal());
      setMusicOn(next);
      persistOn(next);
      store("emeng-music-source", "library");
      if (currentTrack) store("emeng-music-track", currentTrack.id);
      return;
    }
    const a = musicRef.current;
    if (!a || !currentTrack) return;
    if (musicOn) {
      syncPositionToServer(savePosLocal());
      a.pause();
      wantOnRef.current = false;
      setMusicOn(false);
      persistOn(false);
      return;
    }
    try {
      a.volume = musicVolume / 100;
      wantOnRef.current = true;
      primeRestorePos(`file:${currentTrack.id}`);
      if (restorePosRef.current > 0) {
        try {
          a.currentTime = restorePosRef.current;
        } catch {
          // metadata belum siap — onLoadedMetadata yang akan seek
        }
      }
      await a.play();
      setMusicOn(true);
      persistOn(true);
      store("emeng-music-track", currentTrack.id);
      store("emeng-music-source", "library");
    } catch {
      setMusicOn(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, musicOn, bgYtVideo, playlistTrack, libYtId, currentTrack, musicVolume, savePosLocal, syncPositionToServer, primeRestorePos]);

  // --- State bersama di server (publik berdua, bukan personal) ---
  const sharedSignature = (s: {
    source: MusicSource;
    trackId: string | null;
    youtube: YtVideoPick | null;
    playlistId: string | null;
    playlistIndex: number;
    isPlaying: boolean;
    volume: number;
    positionSec: number;
    loopMode: LoopMode;
    shuffle: boolean;
  }) => JSON.stringify(s);

  const applySharedMusicState = useCallback(
    (state: MusicSharedStateView & { petId: string }, tracksHint?: MusicTrackView[]) => {
      if (!state.updatedAt || state.updatedAt === lastAppliedRef.current) return;
      lastAppliedRef.current = state.updatedAt;
      petIdRef.current = state.petId;
      if (tracksHint && tracksHint.length > 0) setTracks(tracksHint);
      const appliedYoutube: YtVideoPick | null =
        state.source === "youtube" && state.youtubeId
          ? {
              videoId: state.youtubeId,
              title: state.youtubeTitle ?? "",
              channelTitle: state.youtubeChannel,
            }
          : null;
      lastSentSigRef.current = sharedSignature({
        source: state.source,
        trackId: state.source === "library" ? state.trackId : null,
        youtube: appliedYoutube,
        playlistId: state.source === "playlist" ? state.playlistId : null,
        playlistIndex: state.playlistIndex,
        isPlaying: state.isPlaying,
        volume: state.volume,
        positionSec: state.positionSec,
        loopMode: state.loopMode,
        shuffle: state.shuffle,
      });
      wantOnRef.current = state.isPlaying;
      // Item yang sama: cukup sinkronkan on/off, volume, dan geser posisi
      // bila meleset jauh (>15 detik) — tanpa memuat ulang lagunya.
      const cur = itemRef.current;
      const sameItem =
        cur.source === state.source &&
        (state.source === "library"
          ? (state.trackId ?? null) === (cur.trackId ?? null)
          : state.source === "youtube"
            ? (state.youtubeId ?? null) === (cur.ytId ?? null)
            : state.playlistId === (cur.playlistId ?? null) &&
              state.playlistIndex === cur.playlistIndex);
      if (sameItem) {
        posRef.current = state.positionSec;
        setLoopMode(state.loopMode);
        setShuffle(state.shuffle);
        setMusicVolume(state.volume);
        setMusicOn(state.isPlaying);
        if (state.isPlaying && state.positionSec > 0) {
          const localPos = readCurrentPos();
          if (Math.abs(localPos - state.positionSec) > 15) {
            if (cur.ytId) {
              try {
                ytPlayerRef.current?.seekTo(state.positionSec, true);
              } catch {
                setYtStartSec(state.positionSec);
              }
            } else if (cur.isFileTrack && musicRef.current) {
              try {
                musicRef.current.currentTime = state.positionSec;
              } catch {
                // abaikan
              }
            }
          }
        }
        return;
      }
      // Item baru: mulai dari posisi bersama yang terakhir disimpan.
      restorePosRef.current = state.positionSec;
      posRef.current = state.positionSec;
      setYtStartSec(state.positionSec);
      setSource(state.source);
      if (state.trackId) setSelectedMusicId(state.trackId);
      if (appliedYoutube) setBgYtVideo(appliedYoutube);
      if (state.playlistId) setSelectedPlaylistId(state.playlistId);
      setPlaylistIndex(state.playlistIndex);
      setLoopMode(state.loopMode);
      setShuffle(state.shuffle);
      setMusicVolume(state.volume);
      setMusicOn(state.isPlaying);
      if (state.isPlaying && state.source === "library" && state.trackId) {
        // Track file: mulai dari elemen audio yang sudah terpasang.
        const t = tracksHint?.find((x) => x.id === state.trackId);
        if (t?.source === "file") {
          void musicRef.current?.play().catch(() => undefined);
        }
      }
    },
    [readCurrentPos]
  );

  // Kirim perubahan lokal ke server (terdebounce; digabung agar tidak spam).
  const livePayload = {
    source,
    trackId: source === "library" ? (currentTrack?.id ?? null) : null,
    youtube: source === "youtube" ? bgYtVideo : null,
    playlistId: source === "playlist" ? (currentPlaylist?.id ?? null) : null,
    playlistIndex,
    isPlaying: musicOn,
    volume: musicVolume,
    positionSec: posRef.current,
    loopMode,
    shuffle,
  };
  const liveSig = sharedSignature(livePayload);
  useEffect(() => {
    const petId = petIdRef.current;
    if (!petId) return;
    if (liveSig === lastSentSigRef.current) return;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      lastSentSigRef.current = liveSig;
      void fetch(`/api/pets/${petId}/music-state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(livePayload),
        keepalive: true,
      }).catch(() => {
        lastSentSigRef.current = "";
      });
    }, 350);
    return () => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    };
    // livePayload dibaca dari closure render terbaru via liveSig
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveSig]);

  const value: MusicContextValue = {
    tracks,
    playlists,
    source,
    switchSource,
    currentTrack,
    selectLibraryTrack,
    bgYtVideo,
    selectYoutubeVideo,
    currentPlaylist,
    playlistTrack,
    playlistIndex,
    selectPlaylist,
    nextPlaylist,
    prevPlaylist,
    musicOn,
    musicVolume,
    changeVolume,
    toggleMusic,
    loopMode,
    cycleLoopMode,
    shuffle,
    toggleShuffle,
    nextTrack,
    prevTrack,
    applySharedMusicState,
  };

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Player latar persisten: tidak remount saat ganti halaman */}
      <audio
        ref={musicRef}
        loop={loopMode === "one"}
        onEnded={handleFileEnded}
        preload="none"
        src={source === "library" && currentTrack?.source === "file" ? currentTrack.url : undefined}
        className="hidden"
        onLoadedMetadata={(e) => {
          if (restorePosRef.current > 0) {
            try {
              e.currentTarget.currentTime = restorePosRef.current;
            } catch {
              // abaikan
            }
            restorePosRef.current = 0;
          }
        }}
      />
      {ytPlayId && musicOn && (
        <iframe
          key={`${ytPlayId}-${ytStartSec}-${ytNonce}`}
          id="emeng-yt-bg"
          title="Backsound YouTube"
          src={`https://www.youtube.com/embed/${ytPlayId}?autoplay=1&loop=1&playlist=${ytPlayId}&rel=0&enablejsapi=1${ytStartSec > 0 ? `&start=${ytStartSec}` : ""}`}
          className="absolute h-[2px] w-[2px] opacity-0 pointer-events-none"
          style={{ left: -9999, top: 0 }}
          allow="autoplay; encrypted-media"
        />
      )}
    </MusicContext.Provider>
  );
}
