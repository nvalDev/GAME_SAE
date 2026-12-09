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
import { setMusicBackgroundMode } from "@/lib/native";
import type { MusicSharedStateView, MusicTrackView, PlaylistView } from "@/lib/music";

/** Tipe minimal YouTube IFrame API (kontrol volume, posisi & selesai). */
interface YtPlayerLike {
  setVolume: (volume: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  getDuration: () => number;
  getVideoData?: () => { video_id?: string };
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  /** Antrean native YouTube: pindah lagu ditangani player sendiri —
   *  transisi secepat aplikasi YouTube asli, tanpa jeda JavaScript. */
  loadPlaylist?: (opts: {
    playlist: string[];
    index?: number;
    startSeconds?: number;
  }) => void;
  playVideoAt?: (index: number) => void;
  getPlaylistIndex?: () => number;
  setLoop?: (loop: boolean) => void;
  destroy?: () => void;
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
        onError?: (e: { data: number }) => void;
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
  /** Lompat langsung ke lagu playlist pada indeks tertentu (klik di daftar preview). */
  jumpToPlaylistIndex: (index: number) => void;
  /** Posisi & durasi lagu sekarang (untuk progress bar; dibaca polling oleh komponen kecil). */
  getPlaybackInfo: () => { position: number; duration: number };
  /** True bila lagu seharusnya berbunyi (dari pasangan/autoplay) tapi
   *  browser menahan bunyi sampai ada ketukan — UI mengajak mengetuk
   *  sekali agar bisa denger bareng (ala join Spotify). */
  playbackBlocked: boolean;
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

/**
 * Indeks lagu berikutnya yang DETERMINISTIK dari seed bersama.
 * Kunci sinkronisasi berdua: saat lagu selesai, kedua device sama-sama
 * menjalankan ended-handler — bila shuffle memakai Math.random(),
 * tiap device memilih lagu berbeda dan state berantakan. Dengan seed
 * dari identitas lagu yang selesai, kedua device selalu sepakat.
 */
function deterministicNextIndex(length: number, current: number, seed: string): number {
  if (length <= 1) return current;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let pick = Math.abs(h) % length;
  if (pick === current) pick = (pick + 1) % length;
  return pick;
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
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [musicVolume, setMusicVolume] = useState(60);
  const [loopMode, setLoopMode] = useState<LoopMode>("all");
  const [shuffle, setShuffle] = useState(false);

  // Dua elemen audio bergantian (ping-pong): elemen non-aktif memuat
  // lagu file BERIKUTNYA lebih dulu (preload penuh), jadi saat lagu
  // aktif selesai, elemen sebelah langsung memutar tanpa jeda muat —
  // transisi mulus seperti gapless player asli.
  const audioElsRef = useRef<Array<HTMLAudioElement | null>>([null, null]);
  const [activeAudioIdx, setActiveAudioIdx] = useState(0);
  const activeAudioRef = useRef(0);
  const getAudioEl = useCallback(
    () => audioElsRef.current[activeAudioRef.current] ?? null,
    []
  );
  const pauseAllAudio = useCallback(() => {
    audioElsRef.current.forEach((el) => {
      try {
        el?.pause();
      } catch {
        // abaikan
      }
    });
  }, []);
  const ytPlayerRef = useRef<YtPlayerLike | null>(null);
  const playlistIndexRef = useRef(0);
  const nativeQueueRef = useRef(false);
  const ytAutoResumeAtRef = useRef(0);
  // Penjaga anti-ngulang: ENDED yang sama tidak ditangani dua kali,
  // seek drift tidak berulang ke target yang sama, dan sinkron indeks
  // dari event PLAYING basi tidak menarik lagu kembali ke sebelumnya.
  const lastEndedRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });
  const lastFileEndedRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });
  const lastSeekRef = useRef<{ at: number; target: number }>({ at: 0, target: -1 });
  const lastIndexChangeAtRef = useRef(0);
  // Koordinasi audio lain: bunyi eksternal (pesan suara/suara kucing)
  // atau mikrofon aktif menahan resume musik sampai selesai — lalu
  // musik dilanjutkan otomatis ("musik nyala terus").
  const extAudioRef = useRef(false);
  const micActiveRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const preloadTrackIdRef = useRef<string | null>(null);
  const [ytApiLoaded, setYtApiLoaded] = useState(false);
  /** Player API sudah siap (onReady). Beda dengan api termuat: loadVideo
   *  hanya boleh dipanggil setelah ini. */
  const [ytReady, setYtReady] = useState(false);
  /** API gagal dimuat 8 detik: turun ke iframe embed biasa (musik tetap
   *  jalan, volume diatur perangkat — jalur darurat saja). */
  const [ytApiFailed, setYtApiFailed] = useState(false);
  const ytWrapRef = useRef<HTMLDivElement | null>(null);
  const ytLoadedForRef = useRef<string>("");
  const ytStateRef = useRef<number>(-1);
  const musicVolumeRef = useRef(60);
  const ytStartSecRef = useRef(0);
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
  const advanceLibraryRef = useRef<
    (dir: 1 | -1, opts?: { auto?: boolean }) => void
  >(() => undefined);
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
  const listsFetchedAtRef = useRef(0);
  /** Selisih jam server − jam device (dipelajari dari stempel respons
   *  PATCH). Dipakai menghitung umur stempel musik agar koreksi drift
   *  antar-device tidak meleset saat jam HP tidak sinkron. */
  const serverOffsetRef = useRef(0);
  const noteServerStamp = useCallback((iso: string) => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return;
    const off = ms - Date.now();
    if (Math.abs(off) < 300_000) serverOffsetRef.current = off;
  }, []);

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

  // Lagu file berikutnya (berurutan, tanpa shuffle) — dimuat penuh di
  // elemen audio non-aktif agar pergantian lagu di akhir nyaris tanpa
  // jeda. Shuffle/urutan acak tetap memakai jalur biasa.
  const preloadTrack = (() => {
    if (source !== "library" || !currentTrack || currentTrack.source !== "file" || shuffle || tracks.length < 2) {
      return null;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrack.id);
    if (idx < 0) return null;
    const nt = tracks[(idx + 1) % tracks.length];
    return nt && nt.source === "file" && nt.id !== currentTrack.id ? nt : null;
  })();
  preloadTrackIdRef.current = preloadTrack?.id ?? null;

  const activeFileSrc =
    source === "library" && currentTrack?.source === "file" ? currentTrack.url : undefined;

  // Antrean YouTube native dipakai untuk playlist (mode kecuali
  // loop-1/shuffle yang memang butuh kontrol manual per lagu): player
  // YouTube sendiri yang berpindah lagu — secepat & semulus aplikasi
  // YouTube asli, tanpa round-trip JavaScript di antara lagu.
  const nativePlaylistQueue =
    source === "playlist" &&
    loopMode !== "one" &&
    !shuffle &&
    !!currentPlaylist &&
    currentPlaylist.tracks.length > 0 &&
    typeof ytPlayerRef.current?.loadPlaylist === "function";
  nativeQueueRef.current = nativePlaylistQueue;
  const playlistQueueSig =
    nativePlaylistQueue && currentPlaylist
      ? `pl:${currentPlaylist.id}:${currentPlaylist.tracks.map((t) => t.youtubeId).join(",")}`
      : "";

  // Cermin item yang sedang diputar (untuk simpan posisi & banding item bersama).
  useEffect(() => {
    if (playlistIndexRef.current !== playlistIndex) {
      playlistIndexRef.current = playlistIndex;
      lastIndexChangeAtRef.current = Date.now();
    }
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
      if (it.ytId) {
        const p = ytPlayerRef.current;
        if (!p) return posRef.current;
        // Saat transisi lagu, player masih memutar video LAMA sampai
        // buffering lagu baru selesai — waktu darinya adalah posisi
        // lagu lama (sering di detik-detik akhir!). Jangan pernah
        // menyimpan/mengirim itu sebagai posisi lagu yang baru.
        try {
          const vd = p.getVideoData?.()?.video_id;
          if (vd && vd !== it.ytId) return posRef.current;
        } catch {
          // abaikan
        }
        return p.getCurrentTime() ?? 0;
      }
      if (it.isFileTrack) return getAudioEl()?.currentTime ?? 0;
    } catch {
      // abaikan
    }
    return posRef.current;
  }, [getAudioEl]);

  const getPlaybackInfo = useCallback((): { position: number; duration: number } => {
    try {
      const it = itemRef.current;
      if (it.ytId) {
        const p = ytPlayerRef.current;
        let duration = 0;
        try {
          const vd = p?.getVideoData?.()?.video_id;
          if (!vd || vd === it.ytId) duration = p?.getDuration() ?? 0;
        } catch {
          // abaikan
        }
        return { position: readCurrentPos(), duration };
      }
      if (it.isFileTrack) {
        const el = getAudioEl();
        return { position: el?.currentTime ?? 0, duration: el?.duration ?? 0 };
      }
    } catch {
      // abaikan
    }
    return { position: posRef.current, duration: 0 };
  }, [getAudioEl, readCurrentPos]);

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

  /** Perbarui posisi di kontrol media sistem (lockscreen/notifikasi)
   *  supaya seek bar mengikuti lagu seperti pemutar asli. */
  const updateMediaPosition = useCallback(() => {
    try {
      const ms = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession;
      if (!ms || !musicOnRef.current) return;
      const it = itemRef.current;
      let duration = 0;
      try {
        duration = it.ytId
          ? (ytPlayerRef.current?.getDuration() ?? 0)
          : (getAudioEl()?.duration ?? 0);
      } catch {
        duration = 0;
      }
      const position = readCurrentPos();
      if (duration > 0 && Number.isFinite(duration) && Number.isFinite(position)) {
        ms.setPositionState({
          duration,
          playbackRate: 1,
          position: Math.max(0, Math.min(position, duration)),
        });
      }
    } catch {
      // abaikan — tidak semua browser mendukung positionState
    }
  }, [getAudioEl, readCurrentPos]);

  /**
   * Terapkan volume ke player YouTube SEKARANG juga. Kunci perbaikan
   * "volume tidak berfungsi di hosting": video autoplay dari embed sering
   * mulai MUTED (kebijakan browser, terutama HTTPS/HP) — menaikkan angka
   * volume tanpa unMute() tidak akan berbunyi apa pun. Jadi setiap
   * perubahan volume (yang lahir dari ketukan +/- = user gesture, momen
   * yang sah untuk unMute) langsung memanggil unMute + setVolume.
   */
  const applyYtVolume = useCallback(() => {
    const p = ytPlayerRef.current;
    if (!p) return;
    try {
      const v = musicVolumeRef.current;
      if (v > 0 && wantOnRef.current) p.unMute();
      p.setVolume(v);
    } catch {
      // abaikan — dicoba lagi saat onReady / state berubah
    }
  }, []);

  /** Jadwalkan kelanjutan musik setelah jeda (tanpa melawan bunyi
   *  lain/mikrofon yang sedang aktif). */
  const scheduleMusicResume = useCallback(
    (delayMs: number) => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (!wantOnRef.current || micActiveRef.current || extAudioRef.current) return;
        const it = itemRef.current;
        if (it.ytId) {
          const p = ytPlayerRef.current;
          if (p && ytStateRef.current === 2) {
            try {
              applyYtVolume();
              p.playVideo();
              setPlaybackBlocked(false);
            } catch {
              // abaikan
            }
          }
          return;
        }
        if (it.isFileTrack) {
          const el = getAudioEl();
          if (el && el.paused) {
            void el.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
          }
        }
      }, delayMs);
    },
    [applyYtVolume, getAudioEl]
  );

  // Dengarkan sinyal audio eksternal & mikrofon dari seluruh aplikasi.
  useEffect(() => {
    const onExt = (e: Event) => {
      const playing = !!(e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      extAudioRef.current = playing;
      // Ducking: kecilkan musik sebentar selama bunyi lain berbunyi
      // (di Android keduanya bisa overlap), kembalikan sesudahnya.
      try {
        const duck = playing ? 0.35 : 1;
        ytPlayerRef.current?.setVolume(Math.round(musicVolumeRef.current * duck));
        const fv = (musicVolumeRef.current * duck) / 100;
        audioElsRef.current.forEach((el) => {
          if (el) el.volume = fv;
        });
      } catch {
        // abaikan
      }
      if (!playing) scheduleMusicResume(300);
    };
    const onMic = (e: Event) => {
      micActiveRef.current = !!(e as CustomEvent<{ active?: boolean }>).detail?.active;
      if (!micActiveRef.current) scheduleMusicResume(500);
    };
    window.addEventListener("emeng-ext-audio", onExt);
    window.addEventListener("emeng-mic", onMic);
    return () => {
      window.removeEventListener("emeng-ext-audio", onExt);
      window.removeEventListener("emeng-mic", onMic);
    };
  }, [scheduleMusicResume]);

  const syncPositionToServer = useCallback((pos: number) => {
    const petId = petIdRef.current;
    if (!petId || pos <= 0) return;
    void (async () => {
      try {
        const res = await fetch(`/api/pets/${petId}/music-state`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ positionSec: pos }),
          keepalive: true,
        });
        // Tandai stempel ini sebagai milik kita: poll berikutnya tidak
        // perlu menerapkan ulang state sendiri (anti seek/volume bounce).
        const data = (await res.json().catch(() => null)) as {
          musicState?: { updatedAt?: string };
        } | null;
        if (data?.musicState?.updatedAt) {
          lastAppliedRef.current = data.musicState.updatedAt;
          noteServerStamp(data.musicState.updatedAt);
        }
      } catch {
        // abaikan — posisi berikutnya akan dicoba lagi
      }
    })();
  }, []);

  /** Siapkan posisi lanjut dari simpanan untuk item tertentu. */
  const primeRestorePos = useCallback(
    (key: string | null) => {
      const pos = readSavedPos(key);
      restorePosRef.current = pos;
      posRef.current = pos;
      ytStartSecRef.current = pos;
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
      updateMediaPosition();
      ticks += 1;
      // Tiap ~15 detik: koreksi drift pasangan lebih cepat tanggap.
      if (ticks % 3 === 0) syncPositionToServer(pos);
    }, 5000);
    return () => window.clearInterval(t);
  }, [musicOn, savePosLocal, syncPositionToServer, updateMediaPosition]);

  // Simpan posisi ke localStorage saat ditinggalkan. Sinkronisasi penuh
  // ke server (termasuk volume/track terakhir) ditangani flushPersist di
  // bawah — supaya tidak ada perubahan terakhir yang hilang saat tab
  // ditutup cepat.
  useEffect(() => {
    const save = () => {
      savePosLocal();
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
  }, [savePosLocal]);

  // --- Muat daftar lagu & playlist ---
  // Dipanggil ulang tiap ganti halaman: provider terpasang sebelum login
  // (daftar kosong), jadi setelah masuk harus mengambil ulang — inilah yang
  // membuat musik tidak terlihat "reset" saat pindah ke panggung.
  const fetchLists = useCallback(async () => {
    // Dipanggil tiap ganti halaman, tapi jangan menghantam server tiap
    // navigasi: ambil ulang maksimal sekali per 20 detik (cukup cepat
    // menangkap playlist/track baru dari admin).
    const now = Date.now();
    if (listsFetchedAtRef.current > 0 && now - listsFetchedAtRef.current < 20_000) return;
    listsFetchedAtRef.current = now;
    try {
      const [tr, pl] = await Promise.all([
        fetch("/api/music", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { tracks: [] })),
        fetch("/api/music/playlists", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : { playlists: [] }
        ),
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

  // Daftar lagu/playlist juga disegarkan berkala saat tab terlihat:
  // perubahan admin (tambah lagu, ubah isi playlist) sampai ke kedua
  // device tanpa perlu pindah halaman — antrean berdua tetap sama.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchLists();
    }, 60000);
    return () => window.clearInterval(t);
  }, [fetchLists]);

  // Cermin state untuk listener gestur (resume) yang dipasang sekali.
  useEffect(() => {
    musicOnRef.current = musicOn;
    if (!musicOn) setPlaybackBlocked(false);
  }, [musicOn]);

  // Android APK: selama musik aktif, jaga proses + WebView hidup di
  // background. Browser/PWA no-op. Tidak pernah menghentikan player bila
  // permission service native ditolak.
  useEffect(() => {
    void setMusicBackgroundMode(musicOn);
  }, [musicOn]);

  useEffect(() => {
    return () => {
      void setMusicBackgroundMode(false);
    };
  }, []);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  // Setelah reload penuh, autoplay bisa diblokir browser: state bisa saja
  // sudah "on" tapi player YouTube-nya diam — atau berbunyi MUTED (untuk
  // player, autoplay muted tetap berstatus "playing"!). Pada gestur
  // pertama (pointer/key apa pun, termasuk tombol volume): unMute +
  // setVolume + playVideo SELALU dijalankan bila musik ingin menyala,
  // tidak peduli status playing — inilah yang membuat volume yang
  // terlihat naik benar-benar terdengar di hosting/HP.
  useEffect(() => {
    const resume = () => {
      if (!wantOnRef.current) return;
      const it = itemRef.current;
      if (it.ytId) {
        setMusicOn(true);
        const p = ytPlayerRef.current;
        if (p) {
          try {
            p.unMute();
            p.setVolume(musicVolumeRef.current);
            p.playVideo();
            setPlaybackBlocked(false);
          } catch {
            // abaikan — onReady berikutnya akan mencoba lagi
          }
        }
        return;
      }
      const a = getAudioEl();
      if (a && a.paused) {
        setMusicOn(true);
        a.volume = musicVolumeRef.current / 100;
        void a.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
      }
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, []);

  // Penjaga background: saat tab disembunyikan JANGAN pause apa pun —
  // player (YouTube/<audio>) dibiarkan terus berbunyi seperti radio di
  // background. Saat tab terlihat lagi, bila browser sempat mem-pause
  // di tengah jalan, lanjutkan otomatis (tanpa menunggu ketukan).
  useEffect(() => {
    const nudge = () => {
      if (!wantOnRef.current) return;
      const it = itemRef.current;
      if (it.ytId) {
        const p = ytPlayerRef.current;
        if (p && ytStateRef.current !== 1 && ytStateRef.current !== 3) {
          try {
            p.playVideo();
          } catch {
            // abaikan
          }
        }
        return;
      }
      const a = getAudioEl();
      if (a && a.paused) void a.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
    };
    const onVis = () => {
      if (document.visibilityState === "visible") nudge();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", nudge);
    // Page Lifecycle (HP): halaman bisa di-FREEZE browser saat background
    // lama lalu di-RESUME; dari bfcache juga pulang lewat pageshow.
    // Di momen-momen itulah browser kadang sempat mem-pause media —
    // lanjutkan lagi otomatis.
    window.addEventListener("pageshow", nudge);
    document.addEventListener("resume", nudge);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", nudge);
      window.removeEventListener("pageshow", nudge);
      document.removeEventListener("resume", nudge);
    };
  }, [getAudioEl]);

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

  // Volume: cermin ke ref (untuk callback di luar render), terapkan ke
  // elemen audio DAN player YouTube, lalu simpan lokal.
  useEffect(() => {
    musicVolumeRef.current = musicVolume;
    // Kedua elemen (aktif + preload berikutnya) samakan volumenya,
    // supaya lagu hasil pergantian tidak tiba-tiba keras.
    audioElsRef.current.forEach((el) => {
      if (el) el.volume = musicVolume / 100;
    });
    applyYtVolume();
    store("emeng-music-volume", String(musicVolume));
  }, [musicVolume, applyYtVolume]);

  useEffect(() => {
    ytStartSecRef.current = ytStartSec;
  }, [ytStartSec]);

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
    const a = getAudioEl();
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
      void getAudioEl()?.play().catch(() => setMusicOn(false));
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
          // DETERMINISTIK: kedua device menghitung lagu yang sama dari
          // lagu yang baru selesai — tidak ada flap antar-device.
          next = deterministicNextIndex(
            currentPlaylist.tracks.length,
            playlistIndex,
            `${currentPlaylist.id}:${currentPlaylist.tracks[playlistIndex].youtubeId}:auto`
          );
        }
        setPlaylistIndex(next);
        store("emeng-music-playlist-index", String(next));
        primeRestorePos(`yt:${currentPlaylist.tracks[next].youtubeId}`);
        return;
      }
      // Track YouTube dari perpustakaan: loop "semua" = lanjut ke lagu
      // perpustakaan berikutnya (bukan mengulang lagu yang sama terus);
      // loop "1" jatuh ke replay manual di bawah.
      if (source === "library" && libYtId && loopMode === "all") {
        advanceLibraryRef.current(1, { auto: true });
        return;
      }
      // Video tunggal (sumber YouTube): ulangi dari nol.
      try {
        ytPlayerRef.current?.seekTo(0, true);
        ytPlayerRef.current?.playVideo();
      } catch {
        // abaikan
      }
    };
  });

  // === Player YouTube resmi (IFrame API), dibuat SEKALI ===
  // Elemen mount dibuat imperatif di dalam wrapper milik React. Cara lama —
  // <iframe> JSX yang lalu ditempeli `new YT.Player(id)` — rapuh: API
  // mengganti node React dengan iframe-nya sendiri, kontrol volume sering
  // menempel ke player yang sudah terlepas dari DOM, dan di hosting HTTPS
  // itulah yang membuat tombol volume bergerak tapi suara tidak berubah.
  // Di sini player hidup terus di layout; ganti lagu = loadVideoById,
  // berhenti = stopVideo. Tidak ada remount sama sekali.
  useEffect(() => {
    if (!ytApiLoaded || ytPlayerRef.current || !ytWrapRef.current) return;
    const yt = getYtApi();
    if (!yt) return;
    const mount = document.createElement("div");
    ytWrapRef.current.appendChild(mount);
    try {
      ytPlayerRef.current = new yt.Player(mount, {
        width: "2",
        height: "2",
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            setYtReady(true);
            try {
              if (wantOnRef.current && musicVolumeRef.current > 0) e.target.unMute();
              e.target.setVolume(musicVolumeRef.current);
            } catch {
              // abaikan
            }
          },
          onStateChange: (e) => {
            ytStateRef.current = e.data;
            // Baru benar-benar berbunyi: tegaskan volume-suara lagi
            // (autoplay bisa mulai muted).
            if (e.data === 1) {
              applyYtVolume();
              // Masih muted setelah apply = browser menahan bunyi autoplay
              // (khas device yang baru join sesi) — UI akan mengajak mengetuk.
              try {
                setPlaybackBlocked(e.target.isMuted() && musicVolumeRef.current > 0);
              } catch {
                // abaikan
              }
              // Antrean native berpindah lagu sendiri: selaraskan indeks
              // bersama (dan nolkan posisi lagu lama) tanpa memuat ulang.
              if (nativeQueueRef.current && typeof e.target.getPlaylistIndex === "function") {
                try {
                  const yi = e.target.getPlaylistIndex();
                  // Abaikan PLAYING basi sesaat setelah kita sendiri
                  // mengganti indeks (klik next/prev/lompat/apply):
                  // event lama bisa menarik lagu kembali = terasa ngulang.
                  const recentChange = Date.now() - lastIndexChangeAtRef.current < 1500;
                  if (yi >= 0 && yi !== playlistIndexRef.current && !recentChange) {
                    playlistIndexRef.current = yi;
                    lastIndexChangeAtRef.current = Date.now();
                    posRef.current = 0;
                    setPlaylistIndex(yi);
                    store("emeng-music-playlist-index", String(yi));
                  }
                } catch {
                  // abaikan
                }
              }
            }
            // Browser/HP kadang mem-pause paksa di background (tab
            // tersembunyi, buffer, dsb). Selama pengguna/pasangan tidak
            // menekan pause (wantOn), coba lanjutkan sendiri — lagu
            // tidak berhenti dadakan. Dibatasi 3 detik antar percobaan.
            if (e.data === 2 && wantOnRef.current) {
              const now = Date.now();
              if (now - ytAutoResumeAtRef.current > 3000) {
                ytAutoResumeAtRef.current = now;
                window.setTimeout(() => {
                  if (
                    wantOnRef.current &&
                    ytStateRef.current === 2 &&
                    !micActiveRef.current &&
                    !extAudioRef.current
                  ) {
                    try {
                      applyYtVolume();
                      ytPlayerRef.current?.playVideo();
                    } catch {
                      // abaikan
                    }
                  }
                }, 700);
              }
            }
            if (e.data === 0) {
              // ENDED dobel (beberapa embed menembak dua kali / transisi
              // antrean) tidak boleh memajukan lagu dua kali atau
              // mengulang — tangani sekali per video per 3 detik.
              const vid = itemRef.current.ytId ?? "";
              const now = Date.now();
              const dup =
                vid !== "" &&
                vid === lastEndedRef.current.key &&
                now - lastEndedRef.current.at < 2000;
              if (!dup) {
                lastEndedRef.current = { key: vid, at: now };
                onEndedRef.current();
              }
            }
          },
          onError: () => {
            // Video tidak bisa di-embed dsb — biarkan UI tetap tenang.
          },
        },
      });
    } catch {
      ytPlayerRef.current = null;
      return;
    }
    return () => {
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // abaikan
      }
      ytPlayerRef.current = null;
      ytLoadedForRef.current = "";
      ytStateRef.current = -1;
      setYtReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytApiLoaded]);

  // Muat/ganti video atau mulai-hentikan sesuai state bersama.
  // Playlist dimuat sebagai ANTREAN native YouTube (bila mode memungkinkan):
  // perpindahan antar-lagu terjadi di dalam player — tanpa jeda muat
  // JavaScript, persis seperti aplikasi YouTube. Indeks bersama tetap
  // diselaraskan dari event PLAYING (lihat onStateChange di atas).
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!ytPlayId || !musicOn) {
      if (p && ytLoadedForRef.current) {
        try {
          p.stopVideo();
        } catch {
          // abaikan
        }
        ytLoadedForRef.current = "";
        ytStateRef.current = -1;
      }
      return;
    }
    if (!p || !ytReady) return;

    if (nativePlaylistQueue && currentPlaylist && p.loadPlaylist) {
      const ids = currentPlaylist.tracks.map((t) => t.youtubeId);
      const targetIdx = Math.min(Math.max(0, playlistIndex), ids.length - 1);
      try {
        p.setLoop?.(loopMode === "all");
      } catch {
        // abaikan
      }
      if (ytLoadedForRef.current !== playlistQueueSig) {
        let start = Math.floor(ytStartSecRef.current);
        try {
          // Berpindah dari mode manual ke antrean di tengah lagu yang
          // sama: lanjutkan dari posisi sekarang, jangan dari nol.
          if (p.getVideoData?.()?.video_id === ids[targetIdx]) {
            start = Math.floor(p.getCurrentTime() ?? start);
          }
        } catch {
          // abaikan
        }
        try {
          p.loadPlaylist({
            playlist: ids,
            index: targetIdx,
            startSeconds: Math.max(0, start),
          });
          ytLoadedForRef.current = playlistQueueSig;
          ytStateRef.current = -1;
          applyYtVolume();
        } catch {
          // abaikan — dicoba lagi pada render berikutnya
        }
        return;
      }
      let playerIdx = -1;
      try {
        playerIdx = p.getPlaylistIndex?.() ?? -1;
      } catch {
        playerIdx = -1;
      }
      if (playerIdx >= 0 && playerIdx !== targetIdx) {
        // Indeks state berubah (tombol next/prev, pilihan pasangan,
        // pilih playlist): lompat di dalam antrean yang sama.
        try {
          p.playVideoAt?.(targetIdx);
          const start = Math.floor(ytStartSecRef.current);
          if (start > 2) p.seekTo(start, true);
          applyYtVolume();
        } catch {
          // abaikan
        }
        return;
      }
      if (ytStateRef.current === 2) {
        try {
          applyYtVolume();
          p.playVideo();
        } catch {
          // abaikan
        }
      }
      return;
    }

    // Loop-1 untuk YouTube: antrean mini native satu video — player
    // mengulang sendiri dengan mulus, bukan seek manual ke 0 yang
    // kasar/putus-putus di tiap akhir lagu.
    if (loopMode === "one" && p.loadPlaylist) {
      const miniSig = `pl:${ytPlayId}`;
      if (ytLoadedForRef.current !== miniSig) {
        let start = Math.floor(ytStartSecRef.current);
        try {
          if (p.getVideoData?.()?.video_id === ytPlayId) {
            start = Math.floor(p.getCurrentTime() ?? start);
          }
        } catch {
          // abaikan
        }
        try {
          p.loadPlaylist({ playlist: [ytPlayId], index: 0, startSeconds: Math.max(0, start) });
          try {
            p.setLoop?.(true);
          } catch {
            // abaikan
          }
          ytLoadedForRef.current = miniSig;
          ytStateRef.current = -1;
          applyYtVolume();
        } catch {
          // abaikan — dicoba lagi pada render berikutnya
        }
        return;
      }
      if (ytStateRef.current === 2) {
        try {
          applyYtVolume();
          p.playVideo();
        } catch {
          // abaikan
        }
      }
      return;
    }

    if (ytLoadedForRef.current !== ytPlayId) {
      // Berpindah DARI antrean native (loop-1/shuffle diaktifkan di
      // tengah lagu): antrean lama harus dibersihkan dengan memuat
      // video tunggal ini dari posisi sekarang — kalau tidak, player
      // akan lompat ke lagu berikutnya sendiri dan state berdua
      // berantakan. Muat ulang ini sekali efeknya, lalu terkendali.
      const wasQueue = ytLoadedForRef.current.startsWith("pl:");
      let already = false;
      let currentPos = 0;
      try {
        const vd = p.getVideoData?.()?.video_id;
        already = !wasQueue && vd === ytPlayId;
        if (vd === ytPlayId) currentPos = Math.floor(p.getCurrentTime() ?? 0);
      } catch {
        already = false;
      }
      if (already) {
        ytLoadedForRef.current = ytPlayId;
        if (ytStateRef.current === 2) {
          try {
            applyYtVolume();
            p.playVideo();
          } catch {
            // abaikan
          }
        }
        return;
      }
      try {
        p.loadVideoById({
          videoId: ytPlayId,
          startSeconds: Math.max(
            0,
            wasQueue && currentPos > 0 ? currentPos : Math.floor(ytStartSecRef.current)
          ),
        });
        ytLoadedForRef.current = ytPlayId;
        applyYtVolume();
      } catch {
        // abaikan — dicoba lagi pada render berikutnya
      }
      return;
    }
    // Hanya play bila benar-benar paused — saat buffering (3) atau
    // unstarted (-1) panggilan berulang bisa terasa seperti restart.
    if (ytStateRef.current === 2) {
      try {
        applyYtVolume();
        p.playVideo();
      } catch {
        // abaikan
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytPlayId, musicOn, ytReady, ytStartSec, applyYtVolume, nativePlaylistQueue, playlistQueueSig, playlistIndex, loopMode, currentPlaylist]);

  // API YouTube tak kunjung termuat (diblokir jaringan/extension): setelah
  // 8 detik turun ke embed biasa agar musik tetap ada di hosting mana pun.
  useEffect(() => {
    if (!ytPlayId || !musicOn || ytApiLoaded || ytApiFailed) return;
    const t = window.setTimeout(() => setYtApiFailed(true), 8000);
    return () => window.clearTimeout(t);
  }, [ytPlayId, musicOn, ytApiLoaded, ytApiFailed]);

  const persistOn = (on: boolean) => store("emeng-music-on", on ? "1" : "0");

  /** Bila lagu tujuan adalah lagu yang SUDAH dimuat penuh di elemen
   *  non-aktif (preload), jadikan elemen itu aktif — play() nyaris
   *  seketika, tanpa muat ulang. Mengembalikan true bila beralih. */
  const flipToPreloadedIfMatches = useCallback(
    (id: string): boolean => {
      if (preloadTrackIdRef.current !== id) return false;
      const nextIdx = activeAudioRef.current === 0 ? 1 : 0;
      const el = audioElsRef.current[nextIdx];
      if (!el || !el.src) return false;
      try {
        getAudioEl()?.pause();
      } catch {
        // abaikan
      }
      activeAudioRef.current = nextIdx;
      setActiveAudioIdx(nextIdx);
      el.volume = musicVolumeRef.current / 100;
      if (restorePosRef.current > 0 && el.readyState >= 1) {
        try {
          el.currentTime = restorePosRef.current;
        } catch {
          // metadata belum siap — onLoadedMetadata akan seek
        }
      }
      return true;
    },
    [getAudioEl]
  );

  const switchSource = useCallback((s: MusicSource) => {
    wantOnRef.current = false;
    pauseAllAudio();
    setMusicOn(false);
    setSource(s);
    store("emeng-music-source", s);
    store("emeng-music-on", "0");
  }, []);

  const selectLibraryTrack = useCallback(
    (id: string) => {
      savePosLocal();
      const tr = tracks.find((t) => t.id === id);
      primeRestorePos(
        tr?.source === "file" ? `file:${id}` : tr?.youtubeId ? `yt:${tr.youtubeId}` : null
      );
      flipToPreloadedIfMatches(id);
      setSelectedMusicId(id);
      store("emeng-music-track", id);
      store("emeng-music-source", "library");
    },
    [tracks, savePosLocal, primeRestorePos, flipToPreloadedIfMatches]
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

  /** Lompat ke lagu playlist tertentu (klik daftar preview) — sinkron ke pasangan seperti next/prev. */
  const jumpToPlaylistIndex = useCallback(
    (index: number) => {
      const pl = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0];
      if (!pl || pl.tracks.length === 0) return;
      const target = Math.min(Math.max(0, Math.floor(index)), pl.tracks.length - 1);
      if (target === playlistIndex) return;
      savePosLocal();
      setPlaylistIndex(target);
      store("emeng-music-playlist-index", String(target));
      primeRestorePos(`yt:${pl.tracks[target].youtubeId}`);
    },
    [playlists, selectedPlaylistId, playlistIndex, savePosLocal, primeRestorePos]
  );

  const changeVolume = useCallback(
    (delta: number) => {
      // Terapkan langsung di gestur ketukan (+/- adalah user gesture, jadi
      // unMute diizinkan browser) — jangan menunggu render/effect.
      const next = Math.min(100, Math.max(0, musicVolumeRef.current + delta));
      musicVolumeRef.current = next;
      setMusicVolume(next);
      audioElsRef.current.forEach((el) => {
        if (el) el.volume = next / 100;
      });
      applyYtVolume();
      const p = ytPlayerRef.current;
      if (p && wantOnRef.current) {
        try {
          p.playVideo();
        } catch {
          // abaikan
        }
      }
    },
    [applyYtVolume]
  );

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
    (dir: 1 | -1, opts?: { auto?: boolean }) => {
      if (tracks.length === 0) return;
      savePosLocal();
      const curId = currentTrack?.id;
      const idx = Math.max(
        0,
        tracks.findIndex((t) => t.id === curId)
      );
      let nextIdx: number;
      if (shuffle && dir === 1 && tracks.length > 1) {
        if (opts?.auto) {
          // Perpindahan OTOMATIS saat lagu selesai: keputusan harus sama
          // di kedua device (deterministik dari lagu yang selesai).
          // Klik next manual tetap acak — satu device yang memutuskan
          // lalu disinkronkan lewat server.
          nextIdx = deterministicNextIndex(tracks.length, idx, `${curId ?? idx}:auto`);
        } else {
          do {
            nextIdx = Math.floor(Math.random() * tracks.length);
          } while (nextIdx === idx);
        }
      } else {
        nextIdx = (idx + dir + tracks.length) % tracks.length;
      }
      const nt = tracks[nextIdx];
      if (!nt) return;
      if (nt.id === curId) {
        // Satu-satunya lagu: putar ulang dari nol.
        const a = getAudioEl();
        if (a) {
          try {
            a.currentTime = 0;
            void a.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
          } catch {
            // abaikan
          }
        } else {
          setYtStartSec(0);
        }
        return;
      }
      primeRestorePos(
        nt.source === "file" ? `file:${nt.id}` : nt.youtubeId ? `yt:${nt.youtubeId}` : null
      );
      // Lagu berikutnya sudah termuat di elemen sebelah? Beralih ke sana
      // — pergantian nyaris tanpa jeda (restorePos baru saja di-prime).
      flipToPreloadedIfMatches(nt.id);
      setSelectedMusicId(nt.id);
      store("emeng-music-track", nt.id);
    },
    [tracks, currentTrack?.id, shuffle, savePosLocal, primeRestorePos, flipToPreloadedIfMatches]
  );
  advanceLibraryRef.current = advanceLibrary;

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
    // ENDED dobel dari dua elemen ping-pong tidak boleh memajukan lagu dua kali.
    const endKey = itemRef.current.trackId ?? "";
    const endNow = Date.now();
    if (
      endKey !== "" &&
      endKey === lastFileEndedRef.current.key &&
      endNow - lastFileEndedRef.current.at < 1200
    ) {
      return;
    }
    lastFileEndedRef.current = { key: endKey, at: endNow };
    if (loopMode === "off") {
      wantOnRef.current = false;
      setMusicOn(false);
      persistOn(false);
      return;
    }
    if (loopMode === "all") advanceLibrary(1, { auto: true });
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
    const a = getAudioEl();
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
      setPlaybackBlocked(false);
      setMusicOn(true);
      persistOn(true);
      store("emeng-music-track", currentTrack.id);
      store("emeng-music-source", "library");
    } catch {
      setMusicOn(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, musicOn, bgYtVideo, playlistTrack, libYtId, currentTrack, musicVolume, savePosLocal, syncPositionToServer, primeRestorePos]);

  // === Media Session: kontrol di lockscreen / notifikasi / widget
  // seperti YouTube asli. Metadata lagu + tombol play-pause-next-prev-
  // seek digantung ke sesi media sistem; inilah yang membuat browser
  // mobile memperlakukan musik sebagai sesi background yang sah dan
  // menampilkannya di kontrol sistem saat web ditinggalkan.
  useEffect(() => {
    const ms = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession;
    if (!ms) return;
    let title: string | null = null;
    let artist: string | null = null;
    let artId: string | null = null;
    if (source === "youtube" && bgYtVideo) {
      title = bgYtVideo.title;
      artist = bgYtVideo.channelTitle;
      artId = bgYtVideo.videoId;
    } else if (source === "playlist" && playlistTrack) {
      title = playlistTrack.title;
      artist = playlistTrack.channelTitle;
      artId = playlistTrack.youtubeId;
    } else if (currentTrack) {
      title = currentTrack.title;
      artist = currentTrack.artist;
      artId = currentTrack.source === "youtube" ? currentTrack.youtubeId : null;
    }
    try {
      ms.metadata = title
        ? new MediaMetadata({
            title,
            artist: artist || "Emeng Couple Care",
            album: "♪ Musik Panggung Berdua",
            artwork: artId
              ? [{ src: `https://i.ytimg.com/vi/${artId}/hqdefault.jpg`, sizes: "480x360", type: "image/jpeg" }]
              : [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
          })
        : null;
    } catch {
      // abaikan
    }
    try {
      ms.playbackState = title ? (musicOn ? "playing" : "paused") : "none";
    } catch {
      // abaikan
    }
    const onPlay = () => {
      if (!wantOnRef.current) void toggleMusic();
    };
    const onPause = () => {
      if (wantOnRef.current) void toggleMusic();
    };
    const onSeek = (details: { seekTime?: number }) => {
      const t = details?.seekTime;
      if (typeof t !== "number" || !Number.isFinite(t)) return;
      posRef.current = Math.floor(t);
      try {
        if (itemRef.current.ytId) ytPlayerRef.current?.seekTo(t, true);
        else {
          const el = getAudioEl();
          if (el) el.currentTime = t;
        }
      } catch {
        // abaikan
      }
      // Geseran dari lockscreen ikut disinkronkan ke pasangan ± detik.
      syncPositionToServer(Math.floor(t));
      updateMediaPosition();
    };
    // Tombol ±10 detik di lockscreen/notifikasi HP (Android).
    const onSeekBy = (delta: number) => {
      const info = getPlaybackInfo();
      const target = Math.max(
        0,
        Math.min(info.duration > 0 ? info.duration : Number.MAX_SAFE_INTEGER, info.position + delta)
      );
      onSeek({ seekTime: target });
    };
    try {
      ms.setActionHandler("play", onPlay);
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("pause", onPause);
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("nexttrack", () => nextTrack());
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("previoustrack", () => prevTrack());
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("seekto", onSeek);
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("seekbackward", () => onSeekBy(-10));
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("seekforward", () => onSeekBy(10));
    } catch {
      // abaikan
    }
    try {
      ms.setActionHandler("stop", onPause);
    } catch {
      // abaikan
    }
    updateMediaPosition();
  }, [
    source,
    bgYtVideo,
    playlistTrack?.youtubeId,
    playlistTrack?.title,
    playlistTrack?.channelTitle,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    currentTrack?.source,
    currentTrack?.youtubeId,
    musicOn,
    toggleMusic,
    nextTrack,
    prevTrack,
    getAudioEl,
    getPlaybackInfo,
    updateMediaPosition,
    syncPositionToServer,
  ]);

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
      if (!state.updatedAt) return;
      // Tolak state BASI: respons muat-penuh/sync yang datang terlambat
      // tidak boleh menimpa state yang lebih baru (itu bikin lagu
      // balik ke sebelumnya = terasa ngulang/meloncat).
      {
        const incomingMs = Date.parse(state.updatedAt);
        const appliedMs = Date.parse(lastAppliedRef.current);
        if (
          Number.isFinite(incomingMs) &&
          Number.isFinite(appliedMs) &&
          incomingMs < appliedMs
        ) {
          return;
        }
      }
      if (state.updatedAt === lastAppliedRef.current) return;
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
      const prevVol = musicVolumeRef.current;
      musicVolumeRef.current = state.volume;
      // Posisi harapan di receiver: posisi tersimpan + umur stempelnya.
      // Tanpa kompensasi ini device kedua selalu tertinggal sebesar
      // keterlambatan poll + waktu muat player selamanya.
      const stampMs = Date.parse(state.updatedAt);
      const rawAgeSec =
        state.isPlaying && Number.isFinite(stampMs)
          ? Math.max(0, (Date.now() + serverOffsetRef.current - stampMs) / 1000)
          : 0;
      // Stempel basi (>20 detik — pengirim sudah tidak sinkron live)
      // diperlakukan sebagai titik lanjut biasa, bukan live: lompatan
      // puluhan detik dari kompensasi umur adalah sumber lagu
      // terasa melompat/mengulang saat join sesi lama.
      const ageSec = rawAgeSec <= 20 ? rawAgeSec : 0;
      const expectedSec = Math.floor(state.positionSec + ageSec);
      // Item yang sama: cukup sinkronkan on/off, volume, dan geser posisi
      // bila meleset >4 detik — tanpa memuat ulang lagunya.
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
        posRef.current = expectedSec;
        setLoopMode(state.loopMode);
        setShuffle(state.shuffle);
        setMusicVolume(state.volume);
        setMusicOn(state.isPlaying);
        // Volume player hanya disentuh bila benar-benar berubah —
        // panggilan unMute/setVolume tiap patch posisi bisa terasa putus.
        if (state.volume !== prevVol) applyYtVolume();
        // Lagu FILE: elemen <audio> tidak otomatis mengikuti state
        // isPlaying (beda dengan player YouTube yang digerakkan effect).
        // Tanpa ini, pause pasangan tidak menghentikan lagu di device
        // ini — dan play pasangan tidak membunyikannya. Samakan persis.
        if (cur.isFileTrack) {
          const el = getAudioEl();
          if (el) {
            if (!state.isPlaying) {
              try {
                el.pause();
              } catch {
                // abaikan
              }
            } else if (!micActiveRef.current) {
              // Mikrofon sedang merekam pesan suara: jangan lawan sesi
              // audio — sinyal mic-selesai akan melanjutkan musiknya.
              el.volume = state.volume / 100;
              void el.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
            } else {
              el.volume = state.volume / 100;
            }
          }
        }
        if (state.isPlaying && expectedSec > 0) {
          const localPos = readCurrentPos();
          if (localPos <= 2) {
            // Belum benar-benar mulai: jadikan titik mulai muat player —
            // tapi hanya sekali per jendela singkat, bukan setiap patch
            // selama buffering (itu yang bikin awal lagu putus-putus).
            ytStartSecRef.current = expectedSec;
            if (
              Date.now() - lastSeekRef.current.at > 3000 ||
              Math.abs(expectedSec - lastSeekRef.current.target) > 2
            ) {
              lastSeekRef.current = { at: Date.now(), target: expectedSec };
              setYtStartSec(expectedSec);
            }
            if (cur.isFileTrack) {
              restorePosRef.current = expectedSec;
              const el = getAudioEl();
              // Sekali prime per jendela singkat — seek berulang di detik
              // pertama lagu terasa putus-putus.
              if (
                el &&
                el.readyState >= 1 &&
                Date.now() - lastSeekRef.current.at > 3000
              ) {
                lastSeekRef.current = { at: Date.now(), target: expectedSec };
                try {
                  el.currentTime = expectedSec;
                } catch {
                  // abaikan — onLoadedMetadata akan seek
                }
              }
            }
          } else {
            // Seek koreksi SEARAH & anti-thrash: device tertinggal
            // dikoreksi >4 dtk, device di depan hanya ditarik balik
            // bila >8 dtk (seek mundur = terasa "ngulang"), cooldown
            // 10 dtk, dan tidak ke target yang sama berulang kali.
            const behind = expectedSec - localPos;
            const nowMs = Date.now();
            const seekCooldown = nowMs - lastSeekRef.current.at < 10_000;
            const sameTarget =
              Math.abs(expectedSec - lastSeekRef.current.target) < 3;
            if (
              !seekCooldown &&
              !sameTarget &&
              rawAgeSec <= 20 &&
              (behind > 6 || behind < -12)
            ) {
              lastSeekRef.current = { at: nowMs, target: expectedSec };
              if (cur.ytId) {
                // Hanya seek saat benar-benar playing — seek di tengah
                // buffering membuat player restart & terasa putus-putus.
                if (ytStateRef.current === 1) {
                  try {
                    ytPlayerRef.current?.seekTo(expectedSec, true);
                  } catch {
                    setYtStartSec(expectedSec);
                  }
                }
              } else if (cur.isFileTrack) {
                const el = getAudioEl();
                if (el && !el.paused) {
                  try {
                    el.currentTime = expectedSec;
                  } catch {
                    // abaikan
                  }
                }
              }
            }
          }
        }
        return;
      }
      // Item baru: mulai dari posisi harapan bersama (sudah termasuk
      // kompensasi umur stempel di atas).
      restorePosRef.current = expectedSec;
      posRef.current = expectedSec;
      ytStartSecRef.current = expectedSec;
      setYtStartSec(expectedSec);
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
          void getAudioEl()?.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
        }
      }
      if (!state.isPlaying) {
        // Beralih lagu dalam keadaan pause: jangan sampai lagu lama
        // tetap berbunyi di device ini.
        pauseAllAudio();
      }
    },
    [readCurrentPos, applyYtVolume, pauseAllAudio]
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
  // Ref ke payload render terbaru — dipakai flush saat tab ditinggalkan,
  // yang tidak boleh bergantung pada closure render yang sudah lewat.
  const livePayloadRef = useRef<Parameters<typeof sharedSignature>[0] | null>(null);
  livePayloadRef.current = livePayload;

  /** Kirim state bersama TERKINI ke server sekarang juga (dengan posisi
   *  segar). Dipakai debounce biasa maupun flush saat pagehide/hidden,
   *  agar klik volume/track/putar terakhir tidak hilang hanya karena
   *  tab ditutup dalam 350 ms debounce. */
  const flushPersist = useCallback(() => {
    const petId = petIdRef.current;
    const cur = livePayloadRef.current;
    if (!petId || !cur) return;
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const payload = { ...cur, positionSec: savePosLocal() };
    const sig = sharedSignature(payload);
    if (sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    void (async () => {
      try {
        const res = await fetch(`/api/pets/${petId}/music-state`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
        });
        const data = (await res.json().catch(() => null)) as {
          musicState?: { updatedAt?: string };
        } | null;
        if (data?.musicState?.updatedAt) {
          lastAppliedRef.current = data.musicState.updatedAt;
          noteServerStamp(data.musicState.updatedAt);
        }
      } catch {
        lastSentSigRef.current = "";
      }
    })();
    // sharedSignature/savePosLocal stabil / murni dari refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savePosLocal]);

  useEffect(() => {
    const petId = petIdRef.current;
    if (!petId) return;
    if (liveSig === lastSentSigRef.current) return;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(flushPersist, 200);
    return () => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    };
  }, [liveSig, flushPersist]);

  // Flush penuh saat tab disembunyikan/ditinggalkan: volume, track,
  // playlist, loop/shuffle, on/off DAN posisi tersimpan otomatis ke
  // server untuk kedua device — bukan hanya posisi.
  useEffect(() => {
    const flush = () => {
      savePosLocal();
      flushPersist();
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [flushPersist, savePosLocal]);

  // Heartbeat presence di SEMUA halaman (provider hidup di layout):
  // setelah pernah membuka panggung, pemain tetap terlihat online saat
  // berpindah ke halaman lain, bukan hanya saat Dashboard mem-poll.
  useEffect(() => {
    const ping = () => {
      const petId = petIdRef.current;
      if (!petId || document.visibilityState !== "visible") return;
      void fetch(`/api/pets/${petId}/sync`, { method: "POST", keepalive: true }).catch(
        () => undefined
      );
    };
    ping();
    const t = window.setInterval(ping, 15000);
    const onVis = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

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
    jumpToPlaylistIndex,
    getPlaybackInfo,
    playbackBlocked,
    applySharedMusicState,
  };

  return (
    <MusicContext.Provider value={value}>
      {children}
      {/* Player latar persisten: tidak remount saat ganti halaman.
          Dua elemen audio ping-pong: yang non-aktif memuat lagu file
          berikutnya lebih dulu (preload penuh) — pergantian di akhir lagu
          nyaris tanpa jeda. */}
      {[0, 1].map((i) => (
        <audio
          key={i}
          ref={(el) => {
            audioElsRef.current[i] = el;
          }}
          loop={loopMode === "one"}
          onEnded={handleFileEnded}
          onPause={(e) => {
            // Penjaga "musik nyala terus": pause yang BUKAN dari tombol
            // pause kita (wantOn sudah false di semua jalur pause
            // disengaja) berarti browser mem-pause karena bunyi lain —
            // jadwalkan lanjut otomatis begitu bunyi lain selesai.
            if (audioElsRef.current[activeAudioRef.current] !== e.currentTarget) return;
            if (!wantOnRef.current || !musicOnRef.current) return;
            if (micActiveRef.current || extAudioRef.current) return;
            scheduleMusicResume(1200);
          }}
          preload="auto"
          playsInline
          src={
            i === activeAudioIdx
              ? activeFileSrc
              : musicOn && preloadTrack?.source === "file"
                ? preloadTrack.url
                : undefined
          }
          aria-hidden="true"
          className="fixed right-0 bottom-0 h-[2px] w-[2px] opacity-[0.01] pointer-events-none"
          onLoadedMetadata={(e) => {
            if (audioElsRef.current[activeAudioRef.current] !== e.currentTarget) return;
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
      ))}
      {/* Hangatkan koneksi ke YouTube SEBELUM lagu diputar: halaman
          pertama terasa jauh lebih cepat (tanpa delay muat player). */}
      {ytPlayId && (
        <>
          <link rel="preconnect" href="https://www.youtube.com" />
          <link rel="preconnect" href="https://i.ytimg.com" />
        </>
      )}
      {/* Wrapper permanen untuk player YouTube resmi (mount dibuat
          imperatif di useEffect pembuatan player). Player tidak pernah
          di-remount — ganti lagu lewat loadVideoById / antrean native.
          Sengaja tetap DI DALAM viewport 2px nyaris transparan (bukan
          off-screen -9999px): iframe off-screen/benar-benar tersembunyi
          lebih mudah di-pause browser mobile saat background. */}
      <div
        ref={ytWrapRef}
        aria-hidden="true"
        className="fixed right-0 bottom-0 h-[2px] w-[2px] opacity-[0.01] pointer-events-none"
      />
      {/* Jalur darurat: API YouTube gagal termuat sama sekali. Musik tetap
          jalan lewat embed biasa (volume mengikuti perangkat). */}
      {ytApiFailed && !ytReady && ytPlayId && musicOn && (
        <iframe
          key={`${ytPlayId}-${ytStartSec}`}
          title="Backsound YouTube"
          src={`https://www.youtube.com/embed/${ytPlayId}?autoplay=1&rel=0&playsinline=1${ytStartSec > 0 ? `&start=${ytStartSec}` : ""}`}
          className="fixed right-0 bottom-0 h-[2px] w-[2px] opacity-[0.01] pointer-events-none"
          allow="autoplay; encrypted-media; picture-in-picture"
        />
      )}
    </MusicContext.Provider>
  );
}
