"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import CozyRoom from "./CozyRoom";
import ApkDownloadCard, { APK_FILENAME, APK_HREF } from "./ApkDownloadCard";
import StatusBar from "./StatusBar";
import ActionButtons, { type ActionType } from "./ActionButtons";
import AchievementGallery from "./AchievementGallery";
import ProgressTracker from "./ProgressTracker";
import ActivityLogComponent, { type ActivityLog } from "./ActivityLog";
import CelebrationModal from "./CelebrationModal";
import PetStage from "./PetStage";
import { useMusic } from "@/components/music/MusicProvider";
import PlayerProgress, { type PlayerStat } from "./PlayerProgress";
import CustomizePanel, { type CustomDraft } from "./CustomizePanel";
import GuideBook from "./GuideBook";
import type { StampKey, StampMap } from "@/lib/guide";
import CatSprite from "@/components/cats/CatSprite";
import { playCatSound, playCatSoundForAction, playOneShot, notifyExternalAudio } from "@/lib/sounds";
import { startAmbient, stopAmbient } from "@/lib/ambient";
import { getMood, getStageForDays } from "@/lib/gameLogic";
import {
  CAPSULE_DURATIONS,
  CAPSULE_MAX_LENGTH,
  METIME_NOTES,
  METIME_NOTE_MAX,
} from "@/lib/constants";
import type { AchievementView } from "@/lib/achievements";

/**
 * Cover lagu dari thumbnail YouTube (hqdefault/mqdefault selalu ada).
 * Lagu file tidak punya cover → kotak ungu ber-nada musik.
 */
function MusicCover({
  videoId,
  title,
  hq = false,
  className,
}: {
  videoId: string | null;
  title: string;
  hq?: boolean;
  className?: string;
}) {
  if (!videoId) {
    return (
      <span
        aria-hidden
        className={`flex items-center justify-center bg-[#8A63EF] text-white font-pixel ${className ?? ""}`}
      >
        ♪
      </span>
    );
  }
  const primary = `https://i.ytimg.com/vi/${videoId}/${hq ? "hqdefault" : "mqdefault"}.jpg`;
  const fallback = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={primary}
      alt={title}
      title={title}
      loading="lazy"
      onError={(e) => {
        if (!e.currentTarget.src.includes("mqdefault")) e.currentTarget.src = fallback;
      }}
      className={className}
    />
  );
}

/** Progress bar lagu (tersegmentasi gaya pixel) — membaca posisi dari
 *  provider lewat polling lokal 500ms, jadi hanya komponen ini yang
 *  re-render, bukan seluruh dashboard. */
function PlaybackProgress() {
  const { getPlaybackInfo, musicOn } = useMusic();
  const [info, setInfo] = useState({ position: 0, duration: 0 });
  useEffect(() => {
    if (!musicOn) {
      setInfo({ position: 0, duration: 0 });
      return;
    }
    const read = () => setInfo(getPlaybackInfo());
    read();
    const t = window.setInterval(read, 1000);
    return () => window.clearInterval(t);
  }, [musicOn, getPlaybackInfo]);
  const pct = info.duration > 0 ? Math.min(1, info.position / info.duration) : 0;
  const segments = 24;
  const filled = Math.round(pct * segments);
  const fmt = (s: number) => {
    const v = Number.isFinite(s) && s > 0 ? s : 0;
    return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;
  };
  return (
    <div className="mt-2">
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: segments }).map((_, i) => (
          <span
            key={i}
            className="block h-3 flex-1 border-2 border-[#33263A]"
            style={{
              backgroundColor: i < filled ? "#FF5C97" : "#FFE4EE",
              boxShadow:
                i < filled
                  ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                  : "inset 2px 2px 0 rgba(232,217,200,0.7)",
            }}
          />
        ))}
      </div>
      <div className="flex justify-between font-pixel-body text-base leading-none text-[#8A6F80] mt-1">
        <span>{fmt(info.position)}</span>
        <span>{info.duration > 0 ? fmt(info.duration) : "--:--"}</span>
      </div>
    </div>
  );
}

interface PetState {
  id: string;
  name: string;
  furColor: string;
  level: number;
  xp: number;
  hunger: number;
  happiness: number;
  energy: number;
  cleanliness: number;
  sleeping: boolean;
  adoptedAt: string;
  anniversaryStartDate?: string | null;
  lastUpdatedAt: string;
  inviteCode: string;
  nickname?: string | null;
  collarColor?: string;
  pattern?: string;
  bgTheme?: string;
}

interface CapsuleView {
  id: string;
  authorId: string;
  authorName: string | null;
  createdAt: string;
  unlockAt: string;
  locked: boolean;
  daysRemaining: number;
  content: string | null;
  openedAt: string | null;
  songTitle: string | null;
  songArtist: string | null;
  songUrl: string | null;
}

/**
 * Halaman-halaman dashboard (satu halaman satu fungsi, biar simpel —
 * semua fungsi tetap ada, hanya dipisah per halaman). Halaman aktif juga
 * disimpan di URL (?tab=...) supaya refresh/back tidak kembali ke awal.
 */
type PageKey = "panggung" | "musik" | "botol" | "progress" | "panduan";
const PAGES: Array<{ key: PageKey; label: string; glyph: string }> = [
  { key: "panggung", label: "Panggung", glyph: "♥" },
  { key: "musik", label: "Musik", glyph: "♪" },
  { key: "botol", label: "Botol", glyph: "◆" },
  { key: "progress", label: "Progress", glyph: "★" },
  { key: "panduan", label: "Panduan", glyph: "▤" },
];
function pageFromUrl(): PageKey {
  try {
    const t = new URLSearchParams(window.location.search).get("tab");
    return PAGES.some((p) => p.key === t) ? (t as PageKey) : "panggung";
  } catch {
    return "panggung";
  }
}

/**
 * Sub-halaman di dalam Progress (Achievement & Log dipisah satu-satu
 * supaya tidak membingungkan):
 * Ringkasan (hari bersama + statistik) · Pencapaian · Aktivitas.
 * Tersimpan di URL sebagai ?tab=progress&sub=...
 */
type ProgressTab = "ringkasan" | "pencapaian" | "aktivitas";
const PROGRESS_TABS: Array<{ key: ProgressTab; label: string; glyph: string }> = [
  { key: "ringkasan", label: "Ringkasan", glyph: "♥" },
  { key: "pencapaian", label: "Pencapaian", glyph: "★" },
  { key: "aktivitas", label: "Aktivitas", glyph: "◆" },
];
function progressTabFromUrl(): ProgressTab {
  try {
    const t = new URLSearchParams(window.location.search).get("sub");
    return PROGRESS_TABS.some((p) => p.key === t) ? (t as ProgressTab) : "ringkasan";
  } catch {
    return "ringkasan";
  }
}

interface PetApiResponse {
  pet?: PetState;
  status?: { hunger: number; happiness: number; energy: number; cleanliness: number };
  /** Jam sejak kucing terakhir dirawat/diajak interaksi (mood kesepian). */
  neglectHours?: number;
  capsules?: CapsuleView[];
  daysTogether?: number;
  achievements?: AchievementView[];
  logs?: ActivityLog[];
  currentUserId?: string;
  playerStats?: PlayerStat[];
  quotaResetAt?: string;
  dataRev?: string;
  serverNow?: string;
  error?: string;
}

/** Respons lane sync ringan (/api/pets/[petId]/sync). */
interface SyncResponse {
  serverNow?: string;
  currentUserId?: string;
  status?: { hunger: number; happiness: number; energy: number; cleanliness: number };
  sleeping?: boolean;
  neglectHours?: number;
  lastInteractionAt?: string | null;
  petPatch?: { level: number; xp: number; sleeping: boolean };
  dataRev?: string;
}

export default function Dashboard({ petId }: { petId: string }) {
  const [pet, setPet] = useState<PetState | null>(null);
  const [status, setStatus] = useState<{ hunger: number; happiness: number; energy: number; cleanliness: number }>({
    hunger: 80,
    happiness: 80,
    energy: 80,
    cleanliness: 90,
  });
  const [daysTogether, setDaysTogether] = useState(0);
  const [neglectHours, setNeglectHours] = useState<number>(0);
  const [capsules, setCapsules] = useState<CapsuleView[]>([]);
  const [meTimeBusy, setMeTimeBusy] = useState(false);
  const [meTimeCustom, setMeTimeCustom] = useState("");
  const meTimeInputRef = useRef<HTMLInputElement | null>(null);
  // Form & hasil botol pesan berjangka untuk diri sendiri di masa depan
  const [capsuleContent, setCapsuleContent] = useState("");
  const [capsuleDuration, setCapsuleDuration] = useState<number>(30);
  const [capsuleBusy, setCapsuleBusy] = useState(false);
  const [capsuleSongId, setCapsuleSongId] = useState("");
  // Sumber lagu botol: perpustakaan admin / file dari perangkat sendiri / YouTube Music
  const [capsuleSongSource, setCapsuleSongSource] = useState<"library" | "file" | "youtube">("library");
  const capsuleFileRef = useRef<HTMLInputElement | null>(null);
  const [capsuleFileLabel, setCapsuleFileLabel] = useState("");
  const [ytQuery, setYtQuery] = useState("");
  const [ytResults, setYtResults] = useState<
    Array<{ videoId: string; title: string; channelTitle: string | null; thumbnail: string | null }>
  >([]);
  const [ytSelected, setYtSelected] = useState<{ videoId: string; title: string; channelTitle: string | null } | null>(null);
  const [ytBusy, setYtBusy] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [openedCapsule, setOpenedCapsule] = useState<{
    content: string;
    authorName: string | null;
    songTitle: string | null;
    songArtist: string | null;
    songUrl: string | null;
  } | null>(null);
  // Backsound hidup di MusicProvider (layout) supaya tidak mati saat
  // ganti halaman. Daftar track dipakai bersama untuk pilihan lagu botol.
  const [bgYtQuery, setBgYtQuery] = useState("");
  const [bgYtResults, setBgYtResults] = useState<
    Array<{ videoId: string; title: string; channelTitle: string | null; thumbnail: string | null }>
  >([]);
  const [bgYtBusy, setBgYtBusy] = useState(false);
  const [bgYtError, setBgYtError] = useState<string | null>(null);
  const {
    source: musicSource,
    switchSource: switchMusicSource,
    tracks: musicTracks,
    currentTrack,
    selectLibraryTrack,
    bgYtVideo,
    selectYoutubeVideo,
    playlists,
    currentPlaylist,
    playlistTrack,
    playlistIndex,
    selectPlaylist,
    loopMode,
    cycleLoopMode,
    shuffle,
    toggleShuffle,
    nextTrack,
    prevTrack,
    jumpToPlaylistIndex,
    musicOn,
    musicVolume,
    changeVolume,
    toggleMusic,
    playbackBlocked,
  } = useMusic();
  const [achievements, setAchievements] = useState<AchievementView[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [newlyUnlocked, setNewlyUnlocked] = useState<AchievementView | null>(null);
  const [action, setAction] = useState("IDLE");
  // Reaksi kucing atas aksi terakhir bila berlebihan (sebal/kesal):
  // teks bubble khusus + levelnya untuk ekspresi sprite.
  const [actionBubble, setActionBubble] = useState<string | null>(null);
  const [actionReaction, setActionReaction] = useState<string | null>(null);
  // Umpan balik instan dari tombol aksi (partikel di panggung).
  const [burst, setBurst] = useState<{ action: string; seq: number } | null>(null);
  const burstSeqRef = useRef(0);
  const actionLockRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [quotaResetAt, setQuotaResetAt] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState<CustomDraft | null>(null);
  const [customSaving, setCustomSaving] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Cap panduan: terbuka saat pemain mencoba tiap fitur, tersimpan di browser.
  const [stamps, setStamps] = useState<StampMap>({});
  const earnStamp = useCallback((key: StampKey) => {
    setStamps((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      try {
        window.localStorage.setItem("emeng-stamps", JSON.stringify(next));
      } catch {
        // abaikan
      }
      return next;
    });
  }, []);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("emeng-stamps");
      if (saved) setStamps(JSON.parse(saved) as StampMap);
    } catch {
      // abaikan
    }
  }, []);

  // Cozy ambience: tema ruangan + suara hujan lembut + mode santai.
  const [cozyTheme, setCozyTheme] = useState<"day" | "sunset" | "night" | null>(null);
  const [ambientOn, setAmbientOn] = useState(false);
  const [cozyMode, setCozyMode] = useState(false);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("emeng-cozy");
      if (saved) {
        const p = JSON.parse(saved) as { theme?: "day" | "sunset" | "night" | null; cozy?: boolean };
        if (p.theme) setCozyTheme(p.theme);
        if (p.cozy) {
          setCozyMode(true);
          setAmbientOn(startAmbient());
        }
      }
    } catch {
      // abaikan
    }
  }, []);
  const saveCozy = (theme: "day" | "sunset" | "night" | null, cozy: boolean) => {
    try {
      window.localStorage.setItem("emeng-cozy", JSON.stringify({ theme, cozy }));
    } catch {
      // abaikan
    }
  };
  const cycleTheme = () => {
    const order = ["day", "sunset", "night"] as const;
    const current = cozyTheme ?? (pet?.bgTheme === "night" || pet?.bgTheme === "sunset" ? pet.bgTheme : "day");
    const next = order[(order.indexOf(current) + 1) % order.length];
    setCozyTheme(next);
    saveCozy(next, cozyMode);
    earnStamp("theme");
  };
  const toggleAmbient = () => {
    if (ambientOn) {
      stopAmbient();
      setAmbientOn(false);
    } else {
      setAmbientOn(startAmbient());
      earnStamp("rain");
    }
  };
  const toggleCozyMode = () => {
    if (cozyMode) {
      setCozyMode(false);
      stopAmbient();
      setAmbientOn(false);
      setCozyTheme("day");
      saveCozy("day", false);
    } else {
      setCozyMode(true);
      setAmbientOn(startAmbient());
      setCozyTheme("night");
      saveCozy("night", true);
      earnStamp("cozy");
    }
  };
  const handleToggleMusic = () => {
    if (!musicOn) earnStamp("music");
    void toggleMusic();
  };

  const [activePage, setActivePage] = useState<PageKey>(() =>
    typeof window === "undefined" ? "panggung" : pageFromUrl()
  );
  const [progressTab, setProgressTab] = useState<ProgressTab>(() =>
    typeof window === "undefined" ? "ringkasan" : progressTabFromUrl()
  );
  const progressTabRef = useRef<ProgressTab>(progressTab);
  useEffect(() => {
    progressTabRef.current = progressTab;
  }, [progressTab]);

  // Statistik milik SAE sendiri (single player).
  const currentStat = playerStats.find((s) => s.isCurrentUser) ?? playerStats[0] ?? null;

  const goToPage = useCallback((p: PageKey) => {
    setActivePage(p);
    try {
      window.history.replaceState(
        null,
        "",
        p === "progress" ? `?tab=progress&sub=${progressTabRef.current}` : `?tab=${p}`
      );
    } catch {
      // abaikan — navigasi tab tetap jalan tanpa URL
    }
    window.scrollTo({ top: 0 });
  }, []);
  const goToProgressTab = useCallback((t: ProgressTab) => {
    setProgressTab(t);
    progressTabRef.current = t;
    try {
      window.history.replaceState(null, "", `?tab=progress&sub=${t}`);
    } catch {
      // abaikan
    }
    window.scrollTo({ top: 0 });
  }, []);

  // Urutan respons muat-penuh (anti balapan: respons lama tidak boleh
  // menimpa yang lebih baru) & sidik jari data sinkron terakhir.
  const loadSeqRef = useRef(0);
  const dataRevRef = useRef<string>("");
  const meTimeDirtyRef = useRef(false);
  const searchBgYoutube = async () => {
    const q = bgYtQuery.trim();
    if (!q || bgYtBusy) return;
    setBgYtBusy(true);
    setBgYtError(null);
    try {
      const res = await fetch(`/api/music/youtube/search?q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Pencarian YouTube gagal ♥");
      const results = (data.results ?? []) as typeof bgYtResults;
      setBgYtResults(results);
      if (results.length === 0) {
        setBgYtError("Kosong ♥");
      }
    } catch (e) {
      setBgYtError(e instanceof Error ? e.message : "Pencarian YouTube gagal ♥");
      setBgYtResults([]);
    } finally {
      setBgYtBusy(false);
    }
  };

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const res = await fetch(`/api/pets/${petId}`, { cache: "no-store" });
      const data: PetApiResponse = await res.json();
      if (seq !== loadSeqRef.current) return; // sudah ada muat yang lebih baru
      if (!res.ok || !data.pet) {
        setError("Coba lagi ♥");
        return;
      }
      setPet(data.pet);
      setStatus(
        data.status ?? {
          hunger: data.pet.hunger,
          happiness: data.pet.happiness,
          energy: data.pet.energy,
          cleanliness: data.pet.cleanliness,
        }
      );
      setDaysTogether(data.daysTogether ?? 0);
      setNeglectHours(data.neglectHours ?? 0);
      setCapsules(data.capsules ?? []);
      setAchievements(data.achievements ?? []);
      setLogs(data.logs ?? []);
      setPlayerStats(data.playerStats ?? []);
      setCurrentUserId(data.currentUserId ?? null);
      setQuotaResetAt(data.quotaResetAt ?? null);
      if (data.dataRev) dataRevRef.current = data.dataRev;
      setError(null);
    } catch {
      if (seq === loadSeqRef.current) setError("Koneksi gagal ♥");
    }
  }, [petId]);

  // Sinkronisasi realtime (aman di hosting serverless): lane RINGAN /sync
  // tiap 3,5 detik HANYA saat tab terlihat & online. Decay dihitung per jam,
  // jadi interval ini cukup untuk rasa realtime tanpa menghantam server.
  // Saat hidden/offline: timer dibatalkan total (bukan poll tiap 3 detik),
  // lalu jalan lagi seketika saat fokus/online. Satu tick menunggu respons
  // sebelumnya selesai (inFlight) — tidak ada request tumpang tindih.
  useEffect(() => {
    const POLL_MS = 3500;
    void load();
    let cancelled = false;
    let timer: number | null = null;
    let failures = 0;
    let inFlight = false;

    const canPoll = () =>
      document.visibilityState === "visible" && navigator.onLine;

    const schedule = (ms: number) => {
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (cancelled || !canPoll()) return;
      timer = window.setTimeout(tick, ms);
    };

    const tick = async () => {
      if (cancelled) return;
      if (!canPoll()) return;
      if (inFlight) {
        schedule(800);
        return;
      }
      inFlight = true;
      try {
        const res = await fetch(`/api/pets/${petId}/sync`, { cache: "no-store" });
        if (cancelled) return;
        if (!res.ok) throw new Error("Sinkronisasi gagal.");
        const data = (await res.json().catch(() => ({}))) as SyncResponse;
        if (cancelled) return;
        failures = 0;

        if (data.status) {
          const ns = data.status;
          // Hindari re-render bila angka status tidak berubah.
          setStatus((prev) =>
            prev.hunger === ns.hunger &&
            prev.happiness === ns.happiness &&
            prev.energy === ns.energy &&
            prev.cleanliness === ns.cleanliness
              ? prev
              : ns
          );
        }
        if (typeof data.neglectHours === "number") setNeglectHours(data.neglectHours);
        if (data.petPatch) {
          const patch = data.petPatch;
          setPet((prev) =>
            prev &&
            prev.level === patch.level &&
            prev.xp === patch.xp &&
            prev.sleeping === patch.sleeping
              ? prev
              : prev
                ? { ...prev, level: patch.level, xp: patch.xp, sleeping: patch.sleeping }
                : prev
          );
        }
        if (data.dataRev && data.dataRev !== dataRevRef.current) {
          const prevRev = dataRevRef.current;
          dataRevRef.current = data.dataRev;
          // Sidik jari berubah = ada aksi/kapsul baru: ambil payload lengkapnya sekali.
          if (prevRev) void load();
        }

        inFlight = false;
        schedule(POLL_MS);
      } catch {
        inFlight = false;
        if (cancelled) return;
        failures += 1;
        schedule(Math.min(30_000, POLL_MS * 2 ** failures));
      }
    };

    const kick = () => {
      if (canPoll()) schedule(0);
    };
    const onVis = () => kick();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", kick);
    window.addEventListener("online", kick);
    schedule(POLL_MS);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", kick);
      window.removeEventListener("online", kick);
    };
  }, [load, petId]);

  const prevUnlockedRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const unlockedSet = new Set(
      (achievements ?? []).filter((a) => a.unlocked).map((a) => a.key)
    );
    if (prevUnlockedRef.current === null) {
      prevUnlockedRef.current = unlockedSet;
      return;
    }
    const prev = prevUnlockedRef.current;
    for (const a of achievements ?? []) {
      if (a.unlocked && !prev.has(a.key)) {
        setNewlyUnlocked(a);
        earnStamp("achievement");
        break;
      }
    }
    prevUnlockedRef.current = unlockedSet;
  }, [achievements, earnStamp]);

  const performAction = async (actionType: ActionType, opts?: { silent?: boolean }) => {
    // Umpan balik visual langsung (optimistik) supaya tombol terasa instan.
    // Request yang terlalu bertumpuk dalam 220ms diabaikan, bukan antrean.
    const now = Date.now();
    if (now - actionLockRef.current < 220) return;
    actionLockRef.current = now;
    earnStamp(actionType.toLowerCase() as StampKey);
    setError(null);
    setActionBubble(null);
    setActionReaction(null);
    setAction(actionType);
    setBurst({ action: actionType, seq: ++burstSeqRef.current });
    if (!opts?.silent) playCatSoundForAction(actionType);
    try {
      const res = await fetch(`/api/pets/${petId}/interact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionType }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Coba lagi ♥");
        void load();
        return;
      }
      setPet(data.pet);
      if (data.status) setStatus(data.status);
      // Baru saja dirawat lagi: jam kesepian kembali ke nol.
      setNeglectHours(0);
      if (
        (data.reaction === "sebal" || data.reaction === "kesal") &&
        typeof data.message === "string" &&
        data.message
      ) {
        setActionBubble(data.message);
        setActionReaction(data.reaction);
        if (data.reaction === "kesal") {
          setError(data.message);
          playOneShot("/assets/cat-mad.mp3", 0.55);
        }
      }
      // Perbarui hitungan hari ini secara optimistis (reset 00.00 WIB).
      if (data.quota) {
        setPlayerStats((prev) =>
          prev.map((s) => {
            if (!s.isCurrentUser && s.userId !== currentUserId) return s;
            return {
              ...s,
              todayInteractions: s.todayInteractions + 1,
              todayCounts: {
                ...s.todayCounts,
                [actionType]: data.quota.usedToday,
              },
              todayTotals: {
                ...(s.todayTotals ?? {}),
                [actionType]:
                  data.quota.totalToday ??
                  (s.todayTotals?.[actionType] ?? 0) + 1,
              },
              quota: s.quota.map((q) =>
                q.action === actionType
                  ? {
                      ...q,
                      used: data.quota.usedToday,
                      totalToday:
                        data.quota.totalToday ??
                        (q.totalToday ?? 0) + 1,
                    }
                  : q
              ),
            };
          })
        );
      }
      // Kucing SAE digelus = malu-malu: mwehehe ♥
      if (actionType === "PET") playCatSound("malu");
      if (data.newlyUnlocked && data.newlyUnlocked.length > 0) {
        setNewlyUnlocked(data.newlyUnlocked[0]);
      }
    } catch {
      setError("Koneksi gagal ♥");
    }
  };

  /** Ubah/ganti status me-time milik sendiri (Safe Space). */
  const setMeTime = async (active: boolean, note?: string | null) => {
    if (meTimeBusy) return;
    setMeTimeBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/me-time`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          active,
          note: note ?? (METIME_NOTES[0] as string),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal mengubah me-time.");
      meTimeDirtyRef.current = false;
      setPlayerStats((prev) =>
        prev.map((s) =>
          s.isCurrentUser || s.userId === currentUserId
            ? { ...s, isMeTimeMode: data.isMeTimeMode, meTimeNote: data.meTimeNote }
            : s
        )
      );
      if (active) earnStamp("metime");
      setNotice(active ? "☾ Me-time ♥" : "♥ Kembali lagi~");
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah me-time.");
    } finally {
      setMeTimeBusy(false);
    }
  };

  /** Cari lagu di YouTube Music (via API server) untuk dibungkus ke botol. */
  const searchYoutube = async () => {
    const q = ytQuery.trim();
    if (!q || ytBusy) return;
    setYtBusy(true);
    setYtError(null);
    try {
      const res = await fetch(`/api/music/youtube/search?q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Pencarian YouTube gagal ♥");
      const results = (data.results ?? []) as typeof ytResults;
      setYtResults(results);
      if (results.length === 0) {
        setYtError("Kosong ♥");
      }
    } catch (e) {
      setYtError(e instanceof Error ? e.message : "Pencarian YouTube gagal ♥");
      setYtResults([]);
    } finally {
      setYtBusy(false);
    }
  };

  /** Simpan botol pesan berjangka baru untuk diri sendiri (lagu opsional dari 3 sumber). */
  const createCapsule = async () => {
    const content = capsuleContent.trim();
    if (!content || capsuleBusy) return;

    // Validasi sumber lagu sebelum kirim
    const chosenFile =
      capsuleSongSource === "file" ? capsuleFileRef.current?.files?.[0] : undefined;
    if (capsuleSongSource === "file" && !chosenFile) {
      setError("Pilih lagunya dulu ♥");
      return;
    }
    if (capsuleSongSource === "youtube" && !ytSelected) {
      setError("Pilih lagunya dulu ♥");
      return;
    }

    setCapsuleBusy(true);
    setError(null);
    try {
      let res: Response;
      if (capsuleSongSource === "file" && chosenFile) {
        const form = new FormData();
        form.set("file", chosenFile);
        form.set("content", content);
        form.set("durationDays", String(capsuleDuration));
        form.set("songTitle", chosenFile.name.replace(/\.[^.]+$/, "").slice(0, 120));
        res = await fetch(`/api/pets/${petId}/capsules`, { method: "POST", body: form });
      } else {
        res = await fetch(`/api/pets/${petId}/capsules`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content,
            durationDays: capsuleDuration,
            songId: capsuleSongSource === "library" ? capsuleSongId || null : null,
            youtube: capsuleSongSource === "youtube" ? ytSelected : null,
          }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan botol pesan.");
      setCapsuleContent("");
      setCapsuleSongId("");
      setCapsuleFileLabel("");
      if (capsuleFileRef.current) capsuleFileRef.current.value = "";
      setYtSelected(null);
      earnStamp("bottle");
      setNotice("◆ Botol tersimpan ♥");
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan botol pesan.");
    } finally {
      setCapsuleBusy(false);
    }
  };

  /** Buka botol yang sudah waktunya (atau beri tahu sisa harinya bila belum). */
  const openCapsule = async (capsuleId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/capsules/${capsuleId}/open`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setNotice(data.error ?? "◈ Masih terkunci ♥");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Gagal membuka botol pesan.");
      setOpenedCapsule({
        content: data.capsule.content,
        authorName: data.capsule.authorName ?? null,
        songTitle: data.capsule.songTitle ?? null,
        songArtist: data.capsule.songArtist ?? null,
        songUrl: data.capsule.songUrl ?? null,
      });
      if (data.newlyUnlocked?.[0]) setNewlyUnlocked(data.newlyUnlocked[0]);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka botol pesan.");
    }
  };

  const openCustomize = () => {
    setCustomDraft({
      catName: currentStat?.catName ?? "",
      catPurpose: currentStat?.catPurpose ?? "",
    });
    setCustomError(null);
    setCustomOpen(true);
  };

  const closeCustomize = () => {
    setCustomOpen(false);
    setCustomDraft(null);
    setCustomError(null);
  };

  const saveCustomize = async () => {
    if (!customDraft) return;
    if (customDraft.catName.trim().length > 20) {
      setCustomError("Nama kucingmu maksimal 20 karakter.");
      return;
    }
    if (customDraft.catPurpose.trim().length > 40) {
      setCustomError("Tujuan kucingmu maksimal 40 karakter.");
      return;
    }
    setCustomSaving(true);
    setCustomError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/my-cat`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          catName: customDraft.catName.trim() || null,
          catPurpose: customDraft.catPurpose.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCustomError(data.error ?? "Gagal menyimpan nama kucingmu.");
        return;
      }
      closeCustomize();
      setNotice("♥ Tersimpan");
      void load();
    } catch {
      setCustomError("Koneksi gagal. Coba lagi.");
    } finally {
      setCustomSaving(false);
    }
  };

  const stage = getStageForDays(daysTogether);
  // Mood dari satu sumber (gameLogic.getMood): termasuk kesepian karena
  // ditinggal berjam-jam dan kekenyangan — bukan cuma stat rendah.
  const mood: string = pet
    ? getMood(status, pet.sleeping, { neglectHours })
    : "loading";

  const prevMoodRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevMoodRef.current;
    const negativeMoods = ["sad", "lonely", "overfull", "hungry", "dirty", "tired"];
    if (prev && negativeMoods.includes(mood) && !negativeMoods.includes(prev)) {
      // bunyi kucing "marah" saat mood terganggu / status rendah
      playOneShot("/assets/cat-mad.mp3", 0.55);
    }
    prevMoodRef.current = mood;
  }, [mood]);

  // Stepper volume bersama untuk file & YouTube (naik/turun per 10).
  const volumeStepper = (
    <span className="flex items-center gap-1.5" role="group" aria-label="Volume musik">
      <button
        type="button"
        onClick={() => changeVolume(-10)}
        disabled={musicVolume <= 0}
        aria-label="Kecilkan volume"
        className="pixel-btn bg-white text-[#33263A] font-pixel text-[10px] px-2 py-1 leading-none disabled:opacity-40"
      >
        −
      </button>
      <span className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <span
            key={i}
            className="block w-2.5 h-3 border-2 border-[#33263A]"
            style={{
              backgroundColor: i < Math.round(musicVolume / 20) ? "#FF5C97" : "#FFE4EE",
            }}
          />
        ))}
      </span>
      <button
        type="button"
        onClick={() => changeVolume(10)}
        disabled={musicVolume >= 100}
        aria-label="Besarin volume"
        className="pixel-btn bg-white text-[#33263A] font-pixel text-[10px] px-2 py-1 leading-none disabled:opacity-40"
      >
        +
      </button>
    </span>
  );

  // Isi keterangan me-time bebas dari server (jangan timpa saat sedang diketik).
  useEffect(() => {
    if (document.activeElement !== meTimeInputRef.current) {
      setMeTimeCustom(currentStat?.meTimeNote ?? "");
    }
  }, [currentStat?.meTimeNote]);

  const canToggleMusic =
    musicSource === "youtube"
      ? !!bgYtVideo
      : musicSource === "playlist"
        ? !!playlistTrack
        : !!currentTrack;
  // Kartu "lagu yang sedang diputar" di halaman Musik.
  const nowPlaying =
    musicSource === "youtube"
      ? { title: bgYtVideo?.title ?? null, artist: bgYtVideo?.channelTitle ?? null, videoId: bgYtVideo?.videoId ?? null }
      : musicSource === "playlist"
        ? { title: playlistTrack?.title ?? null, artist: playlistTrack?.channelTitle ?? null, videoId: playlistTrack?.youtubeId ?? null }
        : {
            title: currentTrack?.title ?? null,
            artist: currentTrack?.artist ?? null,
            videoId: currentTrack?.source === "youtube" ? currentTrack.youtubeId : null,
          };
  const myMeTime = currentStat?.isMeTimeMode ?? false;
  const myMeTimeNote = currentStat?.meTimeNote ?? METIME_NOTES[0];

  // Keterangan me-time tersimpan OTOMATIS: setelah berhenti mengetik
  // ~0,9 detik, teks langsung dikirim ke server (tanpa notice, tanpa
  // muat ulang penuh) walau pemain lupa menekan SIMPAN / menutup tab.
  useEffect(() => {
    if (!myMeTime || !meTimeDirtyRef.current) return;
    const note = meTimeCustom.trim();
    if (!note || note === (currentStat?.meTimeNote ?? "")) return;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/pets/${petId}/me-time`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: true, note }),
          });
          if (!res.ok) return; // tombol SIMPAN manual tetap tersedia
          meTimeDirtyRef.current = false;
          setPlayerStats((prev) =>
            prev.map((s) =>
              s.isCurrentUser || s.userId === currentUserId
                ? { ...s, isMeTimeMode: true, meTimeNote: note }
                : s
            )
          );
        } catch {
          // diam saja — dicoba lagi saat edit berikutnya / SIMPAN manual
        }
      })();
    }, 900);
    return () => window.clearTimeout(t);
  }, [meTimeCustom, myMeTime, currentStat?.meTimeNote, currentUserId, petId]);

  const previewNickname = pet?.nickname ?? null;
  const openedYoutubeId = (() => {
    if (!openedCapsule?.songUrl?.includes("youtube.com")) return null;
    try {
      return new URL(openedCapsule.songUrl).searchParams.get("v");
    } catch {
      return null;
    }
  })();

  // Aksi terakhir hanya sesaat: setelah 2,6 detik ekspresi sprite kembali
  // mengikuti kondisi dasar pet (mood/status), bukan aksi yang sudah lewat.
  useEffect(() => {
    if (!action || action === "IDLE") return;
    const t = setTimeout(() => setAction("IDLE"), 2600);
    return () => clearTimeout(t);
  }, [action]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  // Pintasan papan ketik yang sunyi: 1–5 = aksi rawat, Esc = tutup panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (e.key === "Escape") {
        if (customOpen) closeCustomize();
        setNotice(null);
        setError(null);
        return;
      }
      if (activePage !== "panggung" || !pet) return;
      const map: Record<string, ActionType> = {
        "1": "PET",
        "2": "FEED",
        "3": "PLAY",
        "4": "CLEAN",
        "5": pet.sleeping ? "WAKE" : "SLEEP",
      };
      const a = map[e.key];
      if (a) performAction(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePage, customOpen, pet]);

  // Browser menahan audio sampai ada sentuhan pertama (autoplay policy).
  useEffect(() => {
    if (!ambientOn) return;
    const resume = () => startAmbient();
    window.addEventListener("pointerdown", resume, { once: true });
    return () => window.removeEventListener("pointerdown", resume);
  }, [ambientOn]);

  useEffect(() => () => stopAmbient(), []);

  if (!pet) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center animate-fade-in-up">
          <div className="flex justify-center mb-4">
            <div className="w-28 sm:w-36">
              <CatSprite who="sae" expression="tidur" />
            </div>
          </div>
          <p className="font-pixel text-[10px] text-[#D94F7C] leading-relaxed">
            {error ?? "MEMUAT KUCING..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-5 pb-8">
      <CozyRoom
        pages={PAGES}
        activePage={activePage}
        onNavigate={goToPage}
        musicOn={musicOn}
        headerActions={
          <>
            <button
              type="button"
              onClick={() => goToPage("panduan")}
              title="Buku panduan"
              aria-label="Buka buku panduan"
              className={`pixel-btn font-pixel text-xs px-3 py-1.5 leading-none ${
                activePage === "panduan" ? "bg-[#B83E69] text-white" : "bg-white text-[#B83E69]"
              }`}
            >
              ?
            </button>
            <button
              type="button"
              onClick={toggleCozyMode}
              aria-pressed={cozyMode}
              title={cozyMode ? "Mode santai: mati" : "Mode santai"}
              aria-label={cozyMode ? "Matikan mode santai" : "Mode santai"}
              className={`pixel-btn font-pixel text-xs px-3 py-1.5 leading-none ${
                cozyMode ? "bg-[#5B82C9] text-white" : "bg-white text-[#5B82C9]"
              }`}
            >
              ☾
            </button>
            <button
              type="button"
              onClick={() => canToggleMusic && handleToggleMusic()}
              disabled={!canToggleMusic}
              title={musicOn ? "Jeda musik" : "Putar musik"}
              aria-label={musicOn ? "Jeda musik" : "Putar musik"}
              className={`pixel-btn font-pixel text-xs px-3 py-1.5 leading-none ${
                musicOn ? "bg-[#FF5C97] text-white" : "bg-white text-[#8A63EF]"
              }`}
            >
              {musicOn ? "♪" : "♫"}
            </button>
            <button
              type="button"
              onClick={() => (customOpen ? closeCustomize() : openCustomize())}
              title={customOpen ? "Tutup kustomisasi" : "Kustomisasi"}
              aria-label={customOpen ? "Tutup kustomisasi" : "Kustomisasi"}
              className={`pixel-btn font-pixel text-xs px-3 py-1.5 leading-none ${
                customOpen ? "bg-white text-[#7B68C9]" : "bg-[#8C7BE3] text-white"
              }`}
            >
              {customOpen ? "✕" : "★"}
            </button>
            {currentStat?.email === "sae@gmail.com" && (
              <Link
                href="/admin"
                title="Admin"
                aria-label="Admin"
                className="pixel-btn bg-[#F08A5D] text-white font-pixel text-xs px-3 py-1.5 leading-none"
              >
                ⚙
              </Link>
            )}
            <a
              href={APK_HREF}
              download={APK_FILENAME}
              title="Unduh APK"
              aria-label="Unduh APK"
              className="pixel-btn bg-[#59B98C] text-white font-pixel text-xs px-3 py-1.5 leading-none"
            >
              ↓
            </a>
          </>
        }
      >
        <div className="space-y-3 sm:space-y-4">
        {/* Halaman Panggung — status ringkas + panggung + aksi + sisi */}
        {activePage === "panggung" && (
          <div className="space-y-3 sm:space-y-4 animate-fade-in-up">
            <StatusBar status={status} mood={mood} />

            <div className="grid xl:grid-cols-[minmax(0,1fr)_280px] gap-3 sm:gap-4 items-start">
              {/* Tengah: jendela panggung + nampan tombol perawatan */}
              <div className="space-y-3 min-w-0">
                <PetStage
                  nickname={previewNickname}
                  stageLabel={stage.label}
                  level={pet.level}
                  daysTogether={daysTogether}
                  mood={mood}
                  sleeping={pet.sleeping}
                  hunger={status.hunger}
                  status={status}
                  action={action}
                  actionBubbleText={actionBubble}
                  actionReaction={actionReaction}
                  bgTheme={pet.bgTheme}
                  themeOverride={cozyTheme}
                  ambientOn={ambientOn}
                  cozyMode={cozyMode}
                  onCycleTheme={cycleTheme}
                  onToggleAmbient={toggleAmbient}
                  catName={currentStat?.catName ?? null}
                  catPurpose={currentStat?.catPurpose ?? null}
                  meTimeActive={myMeTime}
                  meTimeNote={myMeTimeNote}
                  capsules={capsules}
                  burst={burst}
                  onCapsuleClick={(id) => {
                    void openCapsule(id);
                    goToPage("botol");
                  }}
                  onInteraction={(kind) => earnStamp(kind)}
                  onCanvasAction={(a, opts) => performAction(a as ActionType, opts)}
                />
                <ActionButtons
                  sleeping={pet.sleeping}
                  activeAction={action}
                  onAction={performAction}
                  todayTotals={
                    currentStat?.todayTotals as Partial<Record<ActionType, number>> | undefined
                  }
                />
              </div>

              {/* Sisi: me-time + rak botol + unduh APK */}
              <div className="grid sm:grid-cols-2 xl:grid-cols-1 gap-3 items-start">
                <div className="room-note room-note--lilac p-3 space-y-2">
                  <button
                    type="button"
                    disabled={meTimeBusy}
                    onClick={() => void setMeTime(!myMeTime)}
                    aria-pressed={myMeTime}
                    className={`pixel-btn w-full font-pixel text-[8px] px-3 py-2 leading-none ${
                      myMeTime ? "bg-[#8C7BE3] text-white" : "bg-white text-[#7B68C9]"
                    }`}
                  >
                    ☾ ME-TIME {myMeTime ? "✓" : ""}
                  </button>
                  {myMeTime && (
                    <div className="flex flex-wrap gap-1.5">
                      {METIME_NOTES.map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={meTimeBusy}
                          onClick={() => void setMeTime(true, n)}
                          className={`pixel-btn font-pixel-body text-base px-2 py-1 leading-none ${
                            myMeTimeNote === n
                              ? "bg-[#8C7BE3] text-white"
                              : "bg-[#FFF8EC] text-[#7D677C]"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  {myMeTime && (
                    <form
                      className="space-y-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void setMeTime(true, meTimeCustom.trim() || undefined);
                      }}
                    >
                      <input
                        ref={meTimeInputRef}
                        value={meTimeCustom}
                        onChange={(e) => {
                          setMeTimeCustom(e.target.value);
                          meTimeDirtyRef.current = true;
                        }}
                        maxLength={METIME_NOTE_MAX}
                        placeholder="Lagi ngapain..."
                        aria-label="Keterangan lagi ngapain saat me-time"
                        className="pixel-input font-pixel-body w-full px-2.5 py-1.5 text-lg leading-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <span className="font-pixel-body text-sm leading-none text-[#7D677C]">
                          {meTimeCustom.length}/{METIME_NOTE_MAX}
                        </span>
                        <button
                          type="submit"
                          disabled={meTimeBusy}
                          className="pixel-btn bg-[#8C7BE3] text-white font-pixel text-[8px] px-2 py-1 leading-none disabled:opacity-60"
                        >
                          ✓
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Rak botol pesan di dinding */}
                <div className="room-shelf p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <p className="pixel-micro text-[#8C5834]">◆ BOTOL</p>
                    <button
                      type="button"
                      onClick={() => goToPage("botol")}
                      aria-label="Lihat semua botol"
                      className="font-pixel-body text-base leading-none text-[#B83E69] cursor-pointer"
                    >
                      →
                    </button>
                  </div>
                  {capsules.length === 0 ? (
                    <p className="font-pixel-body text-base leading-tight text-[#7D677C]">
                      Belum ada ♥
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {capsules.slice(0, 3).map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => {
                              void openCapsule(c.id);
                              goToPage("botol");
                            }}
                            className="w-full flex items-center gap-2 border-2 border-[#33263A] bg-[#FFF8EC] px-2 py-1.5 text-left cursor-pointer active:translate-y-0.5"
                          >
                            <span aria-hidden className="flex flex-col items-center flex-none">
                              <span className="block w-[5px] h-[5px] bg-[#7FB3D5] border border-[#33263A]" />
                              <span
                                className={`flex items-center justify-center w-3.5 h-5 border-2 border-[#33263A] ${
                                  c.locked ? "bg-[#AED6F1]/85 capsule-shine" : "bg-[#FFC9DE]"
                                }`}
                              />
                            </span>
                            <span className="font-pixel-body text-lg leading-none text-[#33263A] truncate">
                              {c.locked ? `◈ ${c.daysRemaining}h` : "♥ Baca"}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div aria-hidden className="room-shelf-plank -mx-2.5 -mb-2.5 mt-2" />
                </div>

                {/* Sudut unduhan APK di dalam aplikasi */}
                <div className="sm:col-span-2 xl:col-span-1">
                  <ApkDownloadCard />
                </div>
            </div>
            </div>
          </div>
        )}

        {/* Halaman Musik — player tetap hidup di layout, jadi musik tidak putus saat pindah halaman */}
        {activePage === "musik" && (
          <section className="room-note p-3 sm:p-4 animate-fade-in-up" aria-label="Musik">
            <h2 className="font-pixel text-[10px] text-[#B83E69] leading-relaxed mb-3">
              ♪ MUSIK
            </h2>

            <div className="grid md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3 items-start">
              {/* Kartu lagu yang sedang diputar — cover dari YouTube */}
              <div className="w-full">
                <div className="border-[3px] border-[#33263A] bg-[#FFF8EC] shadow-[4px_4px_0_#33263A] p-2.5">
                  <button
                    type="button"
                    onClick={handleToggleMusic}
                    disabled={!canToggleMusic}
                    title={musicOn ? "Jeda" : "Putar"}
                    aria-label={musicOn ? "Jeda musik" : "Putar musik"}
                    className="block w-full cursor-pointer disabled:cursor-default"
                  >
                    <MusicCover
                      videoId={nowPlaying.videoId}
                      title={nowPlaying.title ?? "Belum ada lagu"}
                      hq
                      className="pixel-img block w-full aspect-video object-cover border-2 border-[#33263A] bg-[#FFE4EE]"
                    />
                  </button>
                  <p className="font-pixel-body text-xl sm:text-2xl leading-tight text-[#33263A] mt-2 text-center line-clamp-2">
                    {nowPlaying.title ?? (musicSource === "playlist" ? "Playlist kosong" : "Belum ada lagu")}
                  </p>
                  <p className="font-pixel-body text-lg leading-tight text-[#8A6F80] text-center truncate">
                    {nowPlaying.artist ?? "♪"}
                  </p>
                  {musicSource === "playlist" && playlistTrack && currentPlaylist && (
                    <p className="font-pixel-body text-base leading-tight text-[#B08CA0] text-center mt-0.5">
                      {playlistIndex + 1}/{currentPlaylist.tracks.length} · {currentPlaylist.title}
                    </p>
                  )}
                  <PlaybackProgress />
                  {playbackBlocked && (
                    <p className="font-pixel-body text-center text-base sm:text-lg leading-tight text-[#D94F7C] mt-1.5">
                      ♥ Ketuk layar sekali biar bunyi ♪
                    </p>
                  )}
                </div>
              </div>
              {/* Backsound panggung: toggle on/off + pilih sumber (perpustakaan / YouTube) */}
              <div className="relative flex flex-wrap items-center justify-center gap-2 border-[3px] border-[#33263A] bg-[#FFF3EC] shadow-[3px_3px_0_#33263A] px-3 py-2">
                {/* Player YouTube tak terlihat — backsound murni latar.
                    Autoplay dimulai iframe-nya sendiri (terbukti bisa bunyi);
                    IFrame API hanya menempel untuk kontrol volume. */}
                <span className="flex gap-1.5" role="radiogroup" aria-label="Sumber musik">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={musicSource === "library"}
                    onClick={() => switchMusicSource("library")}
                    className={`pixel-btn font-pixel-body text-base px-2.5 py-1.5 leading-none ${
                      musicSource === "library" ? "bg-[#8A63EF] text-white" : "bg-white text-[#8A6F80]"
                    }`}
                    style={{ borderColor: "#8A63EF" }}
                  >
                    ♥ Perpustakaan
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={musicSource === "youtube"}
                    onClick={() => switchMusicSource("youtube")}
                    className={`pixel-btn font-pixel-body text-base px-2.5 py-1.5 leading-none ${
                      musicSource === "youtube" ? "bg-[#F43F5E] text-white" : "bg-white text-[#F43F5E]"
                    }`}
                    style={{ borderColor: "#F43F5E" }}
                  >
                    ▶ YouTube
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={musicSource === "playlist"}
                    onClick={() => switchMusicSource("playlist")}
                    className={`pixel-btn font-pixel-body text-base px-2.5 py-1.5 leading-none ${
                      musicSource === "playlist" ? "bg-[#FF8F5E] text-white" : "bg-white text-[#FF8F5E]"
                    }`}
                    style={{ borderColor: "#FF8F5E" }}
                  >
                    ♪ Playlist
                  </button>
                </span>

                {musicSource === "library" ? (
                  musicTracks.length === 0 ? (
                    <span className="font-pixel-body text-base sm:text-lg leading-none text-[#B08CA0]">
                      Belum ada lagu ♥
                    </span>
                  ) : (
                    <>
                      <select
                        value={currentTrack?.id ?? ""}
                        onChange={(e) => selectLibraryTrack(e.target.value)}
                        aria-label="Pilih lagu dari perpustakaan"
                        className="pixel-input font-pixel-body text-lg leading-none px-2 py-1.5 max-w-[220px]"
                      >
                        {musicTracks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.source === "youtube" ? "▶ " : "♪ "}
                            {t.title}
                            {t.artist ? ` — ${t.artist}` : ""}
                          </option>
                        ))}
                      </select>
                    </>
                  )
                ) : musicSource === "youtube" ? (
                  <>
                    <span className="flex gap-2 w-full sm:w-auto">
                      <input
                        value={bgYtQuery}
                        onChange={(e) => setBgYtQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void searchBgYoutube();
                          }
                        }}
                        placeholder="Cari lagu..."
                        aria-label="Cari lagu YouTube untuk backsound"
                        className="pixel-input font-pixel-body flex-1 sm:w-56 px-3 py-1.5 text-lg leading-none"
                        maxLength={100}
                      />
                      <button
                        type="button"
                        disabled={bgYtBusy || !bgYtQuery.trim()}
                        onClick={() => void searchBgYoutube()}
                        className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed flex-none disabled:opacity-60"
                      >
                        {bgYtBusy ? "..." : "CARI ▶"}
                      </button>
                    </span>

                    {bgYtError && (
                      <p role="alert" className="basis-full font-pixel-body text-base leading-tight text-[#9B1C31] text-center">
                        ⚠ {bgYtError}
                      </p>
                    )}
                    {bgYtResults.length > 0 && (
                      <ul className="basis-full max-h-44 overflow-y-auto overscroll-contain space-y-1.5">
                        {bgYtResults.map((r) => {
                          const selected = bgYtVideo?.videoId === r.videoId;
                          return (
                            <li key={r.videoId}>
                              <button
                                type="button"
                                onClick={() =>
                                  selectYoutubeVideo({
                                    videoId: r.videoId,
                                    title: r.title,
                                    channelTitle: r.channelTitle,
                                  })
                                }
                                aria-pressed={selected}
                                className={`w-full flex items-center gap-2 text-left border-2 px-2 py-1 ${
                                  selected
                                    ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97]"
                                    : "border-[#33263A] bg-white shadow-[2px_2px_0_#33263A]"
                                }`}
                              >
                                {r.thumbnail ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={r.thumbnail} alt="" className="w-14 h-9 object-cover border border-[#33263A] flex-none" />
                                ) : (
                                  <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                                )}
                                <span className="flex-1 min-w-0">
                                  <span className="font-pixel-body block text-lg leading-tight text-[#33263A] truncate">{r.title}</span>
                                  <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                    {r.channelTitle ?? "YouTube Music"}
                                  </span>
                                </span>
                                {selected && <span className="font-pixel text-[#FF5C97] text-[9px] flex-none">♪</span>}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {bgYtVideo && !musicOn && (
                      <p className="basis-full font-pixel-body text-center text-base leading-tight text-[#8A63EF] truncate">
                        ♪ {bgYtVideo.title}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {playlists.length === 0 ? (
                      <span className="font-pixel-body text-base sm:text-lg leading-none text-[#B08CA0]">
                        Belum ada playlist ♥
                      </span>
                    ) : (
                      <>
                        <select
                          value={currentPlaylist?.id ?? ""}
                          onChange={(e) => selectPlaylist(e.target.value)}
                          aria-label="Pilih playlist"
                          className="pixel-input font-pixel-body text-lg leading-none px-2 py-1.5 max-w-[220px]"
                        >
                          {playlists.map((p) => (
                            <option key={p.id} value={p.id}>
                              ♪ {p.title} ({p.tracks.length})
                            </option>
                          ))}
                        </select>

                        {playlistTrack && (
                          <p className="basis-full font-pixel-body text-center text-base leading-tight text-[#8A63EF] truncate">
                            ♪ {playlistTrack.title} ({playlistIndex + 1}/{currentPlaylist?.tracks.length})
                          </p>
                        )}
                      </>
                    )}
                  </>
                )}

                {/* Transport standar: acak, sebelumnya, putar/matiin, berikutnya, loop, volume */}
                <div
                  className="basis-full flex flex-wrap items-center justify-center gap-1.5"
                  role="group"
                  aria-label="Kontrol putar musik"
                >
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    aria-pressed={shuffle}
                    title="Acak urutan putar"
                    className={`pixel-btn font-pixel text-[8px] px-2.5 py-2 leading-none ${
                      shuffle ? "bg-[#FF5C97] text-white" : "bg-white text-[#33263A]"
                    }`}
                  >
                    ⇄
                  </button>
                  <button
                    type="button"
                    onClick={prevTrack}
                    disabled={musicSource === "youtube" || !canToggleMusic}
                    aria-label="Lagu sebelumnya"
                    className="pixel-btn bg-white text-[#33263A] font-pixel text-[10px] px-2.5 py-2 leading-none disabled:opacity-40"
                  >
                    ‹‹
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMusic}
                    disabled={!canToggleMusic}
                    aria-pressed={musicOn}
                    className={`pixel-btn font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-50 ${
                      musicOn ? "bg-[#FF5C97] text-white" : "bg-white text-[#FF5C97]"
                    }`}
                    style={musicOn ? undefined : { borderColor: "#FF5C97" }}
                  >
                    {musicOn ? "❚❚" : "▶"}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    disabled={musicSource === "youtube" || !canToggleMusic}
                    aria-label="Lagu berikutnya"
                    className="pixel-btn bg-white text-[#33263A] font-pixel text-[10px] px-2.5 py-2 leading-none disabled:opacity-40"
                  >
                    ››
                  </button>
                  <button
                    type="button"
                    onClick={cycleLoopMode}
                    aria-label={`Mode loop: ${loopMode}`}
                    title="Ganti mode loop: mati, semua, ulangi satu lagu"
                    className={`pixel-btn font-pixel text-[8px] px-2.5 py-2 leading-none ${
                      loopMode === "off" ? "bg-white text-[#8A6F80]" : "bg-[#8A63EF] text-white"
                    }`}
                    style={{ borderColor: "#8A63EF" }}
                  >
                    ↻{loopMode === "one" ? "¹" : loopMode === "all" ? "∞" : ""}
                  </button>
                  {volumeStepper}
                </div>
              </div>
              </div>

              {/* Preview isi playlist dengan cover YouTube — klik buat lompat */}
              {musicSource === "playlist" && currentPlaylist && (
                <div className="mt-4">
                  <h3 className="font-pixel text-[9px] text-[#D94F7C] leading-relaxed">
                    ♪ {currentPlaylist.title.toUpperCase()} ({currentPlaylist.tracks.length})
                  </h3>
                  {currentPlaylist.tracks.length === 0 ? (
                    <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mt-2">
                      Kosong ♥
                    </p>
                  ) : (
                    <ol className="mt-2 space-y-1.5 max-h-80 overflow-y-auto overscroll-contain pr-1">
                      {currentPlaylist.tracks.map((t, i) => {
                        const active = i === playlistIndex;
                        return (
                          <li key={t.id}>
                            <button
                              type="button"
                              onClick={() => jumpToPlaylistIndex(i)}
                              aria-current={active ? "true" : undefined}
                              title={active ? "Lagu ini yang sedang diputar" : `Putar: ${t.title}`}
                              className={`w-full flex items-center gap-2.5 text-left border-2 px-2 py-1.5 ${
                                active
                                  ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97]"
                                  : "border-[#33263A] bg-white shadow-[2px_2px_0_#33263A]"
                              }`}
                            >
                              <span className="font-pixel text-[10px] text-[#B08CA0] w-6 flex-none text-center">
                                {active ? "♪" : i + 1}
                              </span>
                              <MusicCover
                                videoId={t.youtubeId}
                                title={t.title}
                                className="w-20 aspect-video object-cover border border-[#33263A] flex-none bg-[#FFE4EE]"
                              />
                              <span className="flex-1 min-w-0">
                                <span className="font-pixel-body block text-lg leading-tight text-[#33263A] truncate">
                                  {t.title}
                                </span>
                                <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                  {t.channelTitle ?? "YouTube Music"}
                                </span>
                              </span>
                              {active && (
                                <span className="font-pixel text-[8px] text-[#FF5C97] flex-none">
                                  ♪
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}
          </section>
        )}

        {activePage === "progress" && (
          <div className="space-y-3 animate-fade-in-up">
            <nav aria-label="Bagian Progress" className="flex gap-2 flex-wrap">
              {PROGRESS_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => goToProgressTab(t.key)}
                  aria-current={progressTab === t.key ? "page" : undefined}
                  data-active={progressTab === t.key}
                  className={`room-door font-pixel text-[8px] sm:text-[9px] px-3 py-2 leading-relaxed whitespace-nowrap ${
                    progressTab === t.key ? "" : "bg-[#FFF8EC]"
                  }`}
                >
                  {t.glyph} {t.label.toUpperCase()}
                </button>
              ))}
            </nav>

            {progressTab === "ringkasan" && (
              <div className="grid md:grid-cols-[240px_minmax(0,1fr)] gap-3 items-start">
                <ProgressTracker daysTogether={daysTogether} />
                <PlayerProgress
                  playerStats={currentStat ? [currentStat] : []}
                  mood={mood}
                  sleeping={pet.sleeping}
                  quotaResetAt={quotaResetAt}
                />
              </div>
            )}
          </div>
        )}

        {activePage === "botol" && (
          <>
            {/* Rak botol pesan berjangka buat diri sendiri di masa depan */}
            <section className="room-note p-3 sm:p-4 animate-fade-in-up" aria-label="Rak botol">
              <h3 className="font-pixel text-[10px] text-[#B83E69] leading-relaxed mb-3">
                ◆ BOTOL
              </h3>

              {openedCapsule && (
                <div role="status" className="mb-3 border-[3px] border-[#FF5C97] bg-[#FFF0F6] shadow-[4px_4px_0_#FF5C97] p-3">
                  <p className="font-pixel-body text-2xl leading-tight text-[#33263A] break-words">
                    {openedCapsule.content}
                  </p>
                  {openedCapsule.songUrl && (
                    <div className="mt-2 border-2 border-[#A183F5] bg-white p-2">
                      <p className="font-pixel-body text-lg leading-tight text-[#8A63EF]">
                        ♪ {openedCapsule.songTitle ?? "Lagu"}
                        {openedCapsule.songArtist ? ` — ${openedCapsule.songArtist}` : ""}
                      </p>
                      {openedYoutubeId ? (
                        <iframe
                          title={`Putar ${openedCapsule.songTitle ?? "lagu botol"}`}
                          src={`https://www.youtube.com/embed/${openedYoutubeId}`}
                          className="block w-full max-w-md aspect-video mt-1.5 border-2 border-[#33263A]"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        // eslint-disable-next-line jsx-a11y/media-has-caption
                        <audio
                          controls
                          preload="metadata"
                          src={openedCapsule.songUrl}
                          className="block w-64 max-w-full mt-1.5"
                          onPlay={() => notifyExternalAudio(true)}
                          onPause={() => notifyExternalAudio(false)}
                          onEnded={() => notifyExternalAudio(false)}
                        />
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenedCapsule(null)}
                    className="pixel-btn bg-white text-[#D94F7C] font-pixel text-[8px] px-3 py-1.5 leading-relaxed mt-2"
                    style={{ borderColor: "#FF5C97" }}
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 items-start">
              <div className="room-shelf p-2.5">
                <p className="pixel-micro text-[#8C5834] mb-2">◆ RAK ({capsules.length})</p>
              <ul className="space-y-1.5">
                {capsules.length === 0 && (
                  <li className="font-pixel-body text-xl text-[#B08CA0] leading-tight">
                    Belum ada ♥
                  </li>
                )}
                {capsules.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 border-2 border-[#33263A] bg-[#FFF3EC] shadow-[3px_3px_0_#33263A] px-3 py-2"
                  >
                    <span className="flex flex-col items-center flex-none" aria-hidden>
                      <span className="block w-[6px] h-[6px] bg-[#7FB3D5] border border-[#33263A]" />
                      <span
                        className={`flex items-center justify-center w-4 h-6 border-2 border-[#33263A] ${
                          c.locked ? "bg-[#AED6F1]/85 capsule-shine" : "bg-[#FFC9DE]"
                        }`}
                      >
                        {!c.locked && <span className="font-pixel text-[#D94F7C] text-[8px] leading-none">♥</span>}
                      </span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="font-pixel-body block text-xl leading-tight text-[#33263A] truncate">
                        {c.locked ? `◈ ${c.daysRemaining}h` : "♥ Terbuka"}
                      </span>
                      {!c.locked && c.songTitle && (
                        <span className="font-pixel-body block text-base leading-none text-[#8A63EF] mt-0.5 truncate">
                          ♪ {c.songTitle}
                        </span>
                      )}
                    </span>
                    {!c.locked && (
                      <button
                        type="button"
                        onClick={() => void openCapsule(c.id)}
                        aria-label="Buka botol"
                        className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[9px] px-3 py-2 leading-none flex-none"
                      >
                        ♥
                      </button>
                    )}
                  </li>
                ))}
              </ul>
                <div aria-hidden className="room-shelf-plank -mx-2.5 -mb-2.5 mt-2" />
              </div>

              <div className="space-y-2">
              <textarea
                value={capsuleContent}
                onChange={(e) => setCapsuleContent(e.target.value)}
                aria-label="Isi botol"
                className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-tight resize-none"
                rows={3}
                maxLength={CAPSULE_MAX_LENGTH}
                placeholder="Tulis untuk dirimu... ♥"
              />
              <p className="font-pixel-body text-base leading-none text-[#B08CA0] text-right">
                {capsuleContent.length}/{CAPSULE_MAX_LENGTH}
              </p>
              <div>
                <p className="pixel-micro text-[#8A6F80] mb-1.5">♪ LAGU</p>
                <div className="flex flex-wrap gap-1.5 mb-2" role="radiogroup" aria-label="Sumber lagu botol">
                  {(
                    [
                      { key: "library", label: "♥ Perpustakaan" },
                      { key: "file", label: "♪ File dari perangkatku" },
                      { key: "youtube", label: "▶ YouTube Music" },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      role="radio"
                      aria-checked={capsuleSongSource === s.key}
                      onClick={() => setCapsuleSongSource(s.key)}
                      className={`pixel-btn font-pixel-body text-base px-3 py-1.5 leading-none ${
                        capsuleSongSource === s.key
                          ? "bg-[#FF5C97] text-white"
                          : "bg-[#FFF3EC] text-[#8A6F80]"
                      }`}
                      style={{ borderColor: capsuleSongSource === s.key ? "#FF5C97" : "#33263A" }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {capsuleSongSource === "library" && (
                  <>
                    <select
                      value={capsuleSongId}
                      onChange={(e) => setCapsuleSongId(e.target.value)}
                      aria-label="Pilih lagu dari perpustakaan"
                      className="pixel-input font-pixel-body text-lg leading-none px-2 py-1.5 w-full sm:w-auto max-w-full"
                    >
                      <option value="">Tanpa lagu</option>
                      {musicTracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          ♪ {t.title}
                          {t.artist ? ` — ${t.artist}` : ""}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {capsuleSongSource === "file" && (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="pixel-btn bg-[#FF8F5E] text-white font-pixel text-[8px] px-3 py-2 leading-none cursor-pointer">
                        ♪ PILIH FILE
                        <input
                          ref={capsuleFileRef}
                          type="file"
                          accept="audio/*,.mp3,.m4a,.ogg,.wav,.webm"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            setCapsuleFileLabel(f ? f.name : "");
                          }}
                        />
                      </label>
                      <span className="font-pixel-body text-lg leading-none text-[#8A6F80] truncate max-w-[240px]">
                        {capsuleFileLabel}
                      </span>
                    </div>
                  </>
                )}

                {capsuleSongSource === "youtube" && (
                  <>
                    <div className="flex gap-2">
                      <input
                        value={ytQuery}
                        onChange={(e) => setYtQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void searchYoutube();
                          }
                        }}
                        placeholder="Cari lagu..."
                        className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
                        maxLength={100}
                      />
                      <button
                        type="button"
                        disabled={ytBusy || !ytQuery.trim()}
                        onClick={() => void searchYoutube()}
                        className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 flex-none disabled:opacity-60"
                      >
                        {ytBusy ? "..." : "▶"}
                      </button>
                    </div>
                    {ytError && (
                      <p role="alert" className="font-pixel-body text-base leading-tight text-[#9B1C31] mt-1.5">
                        ⚠ {ytError}
                      </p>
                    )}
                    {ytResults.length > 0 && (
                      <ul className="space-y-1.5 mt-2">
                        {ytResults.map((r) => {
                          const selected = ytSelected?.videoId === r.videoId;
                          return (
                            <li key={r.videoId}>
                              <button
                                type="button"
                                onClick={() =>
                                  setYtSelected({
                                    videoId: r.videoId,
                                    title: r.title,
                                    channelTitle: r.channelTitle,
                                  })
                                }
                                aria-pressed={selected}
                                className={`w-full flex items-center gap-2 text-left border-2 px-2 py-1.5 ${
                                  selected
                                    ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97]"
                                    : "border-[#33263A] bg-[#FFF3EC] shadow-[2px_2px_0_#33263A]"
                                }`}
                              >
                                {r.thumbnail ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={r.thumbnail}
                                    alt=""
                                    className="w-16 h-10 object-cover border border-[#33263A] flex-none"
                                  />
                                ) : (
                                  <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                                )}
                                <span className="flex-1 min-w-0">
                                  <span className="font-pixel-body block text-lg leading-tight text-[#33263A] truncate">
                                    {r.title}
                                  </span>
                                  <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                    {r.channelTitle ?? "YouTube Music"}
                                  </span>
                                </span>
                                {selected && <span className="font-pixel text-[#FF5C97] text-[9px] flex-none">♥</span>}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {ytSelected && (
                      <p className="font-pixel-body text-base leading-tight text-[#8A63EF] mt-1.5 truncate">
                        ♪ {ytSelected.title}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {CAPSULE_DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setCapsuleDuration(d)}
                    className={`pixel-btn font-pixel-body text-base px-3 py-1.5 leading-none ${
                      capsuleDuration === d ? "bg-[#FF5C97] text-white" : "bg-[#FFF3EC] text-[#8A6F80]"
                    }`}
                    style={{ borderColor: capsuleDuration === d ? "#FF5C97" : "#33263A" }}
                    aria-pressed={capsuleDuration === d}
                  >
                    {d} hari
                  </button>
                ))}
                <button
                  type="button"
                  disabled={capsuleBusy || !capsuleContent.trim()}
                  onClick={() => void createCapsule()}
                  className="pixel-btn bg-[#A183F5] text-white font-pixel text-[8px] px-4 py-2.5 leading-relaxed ml-auto disabled:opacity-60"
                >
                  {capsuleBusy ? "..." : "◆ SIMPAN ♥"}
                </button>
              </div>
              </div>
              </div>
            </section>
          </>
        )}

        {/* Sub-halaman Pencapaian & Aktivitas — tampil sendiri-sendiri,
            tidak lagi bersebelahan yang membingungkan. */}
        {activePage === "progress" && progressTab === "pencapaian" && (
          <AchievementGallery achievements={achievements} />
        )}
        {activePage === "progress" && progressTab === "aktivitas" && (
          <ActivityLogComponent logs={logs} />
        )}

        {activePage === "panduan" && (
          <GuideBook
            stamps={stamps}
            onStamp={earnStamp}
            onTryAction={(a) => {
              goToPage("panggung");
              void performAction(a);
            }}
            onComposeBottle={(d) => {
              setCapsuleDuration(d);
              goToPage("botol");
            }}
            onToggleMeTime={() => void setMeTime(!myMeTime)}
            meTimeActive={myMeTime}
            theme={
              cozyTheme ??
              (pet.bgTheme === "night" || pet.bgTheme === "sunset" ? pet.bgTheme : "day")
            }
            onSetTheme={(t) => {
              setCozyTheme(t);
              saveCozy(t, cozyMode);
              earnStamp("theme");
            }}
            ambientOn={ambientOn}
            onToggleAmbient={toggleAmbient}
            cozyMode={cozyMode}
            onToggleCozy={toggleCozyMode}
            musicOn={musicOn}
            onToggleMusic={handleToggleMusic}
            onOpenAchievements={() => {
              goToProgressTab("pencapaian");
              goToPage("progress");
            }}
          />
        )}

        {/* Floating celebration */}
        <CelebrationModal achievement={newlyUnlocked} onClose={() => setNewlyUnlocked(null)} />

        {/* Toast ringkas, tidak menggeser layout */}
        {(notice || error) && (
          <div className="fixed bottom-4 inset-x-0 mx-auto z-40 flex flex-col items-center gap-1.5 w-[min(92vw,420px)] pointer-events-none">
            {notice && (
              <div className="pointer-events-auto w-full flex items-center justify-between gap-2 border-[3px] border-[#2F9A70] bg-[#E4F6EB] shadow-[4px_4px_0_#2F9A70] px-3 py-2 font-pixel-body text-xl leading-none text-[#14532d] animate-toast-in">
                <span className="truncate">♥ {notice}</span>
                <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi" className="font-pixel text-[9px] flex-none">✕</button>
              </div>
            )}
            {error && (
              <div role="alert" className="pointer-events-auto w-full flex items-center justify-between gap-2 pixel-error px-3 py-2 font-pixel-body text-xl leading-none animate-toast-in">
                <span className="truncate">⚠ {error}</span>
                <button type="button" onClick={() => setError(null)} aria-label="Tutup pesan" className="font-pixel text-[9px] flex-none">✕</button>
              </div>
            )}
          </div>
        )}
        </div>
      </CozyRoom>

      {customOpen && customDraft && (
        <CustomizePanel
          draft={customDraft}
          onChange={setCustomDraft}
          onSave={saveCustomize}
          onCancel={closeCustomize}
          saving={customSaving}
          error={customError}
        />
      )}
    </div>
  );
}
