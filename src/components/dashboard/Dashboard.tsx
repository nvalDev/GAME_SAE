"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import StatusBar from "./StatusBar";
import ActionButtons, { type ActionType } from "./ActionButtons";
import type { ActivityLog, PartnerInfo } from "./PartnerPanel";
import { formatActivity } from "./PartnerPanel";
import AchievementGallery from "./AchievementGallery";
import ProgressTracker from "./ProgressTracker";
import ActivityLogComponent from "./ActivityLog";
import CelebrationModal from "./CelebrationModal";
import PetStage from "./PetStage";
import RelationshipPanel from "./RelationshipPanel";
import { useMusic } from "@/components/music/MusicProvider";
import type { RelationshipResult } from "@/lib/relationship";
import PlayerProgress, { type PlayerStat } from "./PlayerProgress";
import ChatHistory from "./ChatHistory";
import LoveNoteComposer from "./LoveNoteComposer";
import CustomizePanel, { type CustomDraft } from "./CustomizePanel";
import CatSprite from "@/components/cats/CatSprite";
import { playCatSound, playCatSoundForAction, playOneShot, notifyExternalAudio } from "@/lib/sounds";
import { getMood, getStageForDays } from "@/lib/gameLogic";
import { catWhoFromUser, type CatWho } from "@/lib/catSprites";
import type { NoteEmotion } from "@/lib/emotions";
import {
  CAPSULE_DURATIONS,
  CAPSULE_MAX_LENGTH,
  METIME_NOTES,
  METIME_NOTE_MAX,
  MICRO_GESTURES,
  STAGES,
  type MicroGesture,
} from "@/lib/constants";
import type { AchievementView } from "@/lib/achievements";
import type { MusicSharedStateView, MusicTrackView } from "@/lib/music";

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
    const t = window.setInterval(read, 500);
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
            className="block h-3 flex-1 border-2 border-[#4A3B47]"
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
  loveNote?: string | null;
  nickname?: string | null;
  collarColor?: string;
  pattern?: string;
  bgTheme?: string;
}

interface ChatLogEntry {
  id: string;
  userId: string;
  action: string;
  emotion: string | null;
  message: string | null;
  audioUrl: string | null;
  createdAt: string;
  user?: { id: string; name: string | null; email?: string | null } | null;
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

const GESTURE_META: Record<MicroGesture, { glyph: string; label: string; hint: string; bg: string; sound?: string }> = {
  TITIP_SNACK: { glyph: "◆", label: "SNACK", hint: "Titip snack buat kucing pasangan", bg: "bg-[#FF8F5E]", sound: "/assets/cat-meow.mp3" },
  SELIMUTIN: { glyph: "☾", label: "SELIMUT", hint: "Selimuti kucing pasangan yang lagi tidur / me-time", bg: "bg-[#A183F5]" },
  HEADPAT_JARAK_JAUH: { glyph: "♥", label: "HEADPAT", hint: "Headpat jarak jauh buat kucing pasangan", bg: "bg-[#FF5C97]", sound: "/assets/cat-purr.mp3" },
  KIRIM_LAGU: { glyph: "♪", label: "LAGU", hint: "Tempelkan stiker lagu kecil di ruangan", bg: "bg-[#54D199]" },
};

/**
 * Halaman-halaman dashboard (satu halaman satu fungsi, biar simpel —
 * kata SAE, UI lama terlalu kompleks dalam satu scroll panjang).
 * Semua fungsi tetap ada, hanya dipisah per halaman. Halaman aktif juga
 * disimpan di URL (?tab=...) supaya refresh/back tidak kembali ke awal.
 */
type PageKey = "panggung" | "musik" | "catatan" | "botol" | "progress";
const PAGES: Array<{ key: PageKey; label: string; glyph: string }> = [
  { key: "panggung", label: "Panggung", glyph: "♥" },
  { key: "musik", label: "Musik", glyph: "♪" },
  { key: "catatan", label: "Catatan", glyph: "✉" },
  { key: "botol", label: "Botol", glyph: "◆" },
  { key: "progress", label: "Progress", glyph: "★" },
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
 * Sub-halaman di dalam Progress (kata SAE, Achievement & Log berdampingan
 * membingungkan — jadi dipisah satu-satu seperti halaman utama):
 * Ringkasan (kedekatan + hari ini) · Pencapaian · Aktivitas.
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
  parallelPlay?: boolean;
  capsules?: CapsuleView[];
  musicTracks?: MusicTrackView[];
  musicState?: MusicSharedStateView;
  relationship?: RelationshipResult;
  daysTogether?: number;
  achievements?: AchievementView[];
  logs?: ActivityLog[];
  chatLogs?: ChatLogEntry[];
  partner?: PartnerInfo | null;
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
  musicState?: MusicSharedStateView;
  presence?: Array<{
    userId: string;
    lastSeenAt: string;
    isMeTimeMode: boolean;
    meTimeNote: string | null;
  }>;
  status?: { hunger: number; happiness: number; energy: number; cleanliness: number };
  sleeping?: boolean;
  neglectHours?: number;
  parallelPlay?: boolean;
  lastInteractionAt?: string | null;
  petPatch?: { level: number; xp: number; sleeping: boolean; loveNote: string | null };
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
  const [parallelPlay, setParallelPlay] = useState(false);
  const [relationship, setRelationship] = useState<RelationshipResult | null>(null);
  const [capsules, setCapsules] = useState<CapsuleView[]>([]);
  // Micro-gesture terakhir (untuk animasi di kucing penerima)
  const [gestureWho, setGestureWho] = useState<CatWho | null>(null);
  const [gestureAction, setGestureAction] = useState<string | null>(null);
  const [gestureBusy, setGestureBusy] = useState(false);
  const [meTimeBusy, setMeTimeBusy] = useState(false);
  const [meTimeCustom, setMeTimeCustom] = useState("");
  const meTimeInputRef = useRef<HTMLInputElement | null>(null);
  // Form & hasil botol pesan berjangka
  const [capsuleContent, setCapsuleContent] = useState("");
  const [capsuleDuration, setCapsuleDuration] = useState<number>(30);
  const [capsuleBusy, setCapsuleBusy] = useState(false);
  const [capsuleSongId, setCapsuleSongId] = useState("");
  // Sumber lagu botol: perpustakaan admin / file dari perangkat sendiri / YouTube Music
  const [capsuleSongSource, setCapsuleSongSource] = useState<"library" | "file" | "youtube">("library");
  const capsuleFileRef = useRef<HTMLInputElement | null>(null);
  const [capsuleFileLabel, setCapsuleFileLabel] = useState("Belum ada file dipilih");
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
  // Backsound kini hidup di MusicProvider (layout) supaya tidak mati saat
  // ganti halaman. Di sini hanya daftar track untuk pilihan lagu botol.
  const [musicTracks, setMusicTracks] = useState<MusicTrackView[]>([]);
  const [bgYtQuery, setBgYtQuery] = useState("");
  const [bgYtResults, setBgYtResults] = useState<
    Array<{ videoId: string; title: string; channelTitle: string | null; thumbnail: string | null }>
  >([]);
  const [bgYtBusy, setBgYtBusy] = useState(false);
  const [bgYtError, setBgYtError] = useState<string | null>(null);
  const {
    source: musicSource,
    switchSource: switchMusicSource,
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
    applySharedMusicState,
    musicOn,
    musicVolume,
    changeVolume,
    toggleMusic,
    playbackBlocked,
  } = useMusic();
  const [achievements, setAchievements] = useState<AchievementView[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [chatLogs, setChatLogs] = useState<ChatLogEntry[]>([]);
  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [loveNote, setLoveNote] = useState<string | null>(null);
  const [newlyUnlocked, setNewlyUnlocked] = useState<AchievementView | null>(null);
  const [action, setAction] = useState("IDLE");
  // Reaksi kucing atas aksi terakhir bila berlebihan (sebal/kesal):
  // teks bubble khusus + levelnya untuk ekspresi sprite.
  const [actionBubble, setActionBubble] = useState<string | null>(null);
  const [actionReaction, setActionReaction] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [quotaResetAt, setQuotaResetAt] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState<CustomDraft | null>(null);
  const [customSaving, setCustomSaving] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageKey>(() =>
    typeof window === "undefined" ? "panggung" : pageFromUrl()
  );
  // Notifikasi aktivitas pasangan: toast sesaat + badge angka di tombol
  // Progress & sub-tombol Aktivitas (dibersihkan saat membuka Aktivitas).
  const [activityToast, setActivityToast] = useState<{
    id: string;
    text: string;
    at: number;
  } | null>(null);
  const [unreadActivity, setUnreadActivity] = useState(0);
  // Popup shortcut chat di halaman Panggung (tanpa pindah halaman).
  const [chatPopupOpen, setChatPopupOpen] = useState(false);
  const seenLogIdsRef = useRef<Set<string>>(new Set());
  const seenLogInitRef = useRef(false);
  const activePageRef = useRef<PageKey>(activePage);
  useEffect(() => {
    activePageRef.current = activePage;
  }, [activePage]);
  const [progressTab, setProgressTab] = useState<ProgressTab>(() =>
    typeof window === "undefined" ? "ringkasan" : progressTabFromUrl()
  );
  const progressTabRef = useRef<ProgressTab>(progressTab);
  useEffect(() => {
    progressTabRef.current = progressTab;
  }, [progressTab]);
  const goToPage = useCallback((p: PageKey) => {
    setActivePage(p);
    activePageRef.current = p;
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
    if (t === "aktivitas") setUnreadActivity(0);
    try {
      window.history.replaceState(null, "", `?tab=progress&sub=${t}`);
    } catch {
      // abaikan
    }
    window.scrollTo({ top: 0 });
  }, []);

  // Toast aktivitas hilang sendiri setelah 6 detik.
  useEffect(() => {
    if (!activityToast) return;
    const t = window.setTimeout(() => setActivityToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [activityToast]);

  const unlockedKeysRef = useRef<Set<string>>(new Set());
  // Urutan respons muat-penuh (anti balapan: respons lama tidak boleh
  // menimpa yang lebih baru) & sidik jari data sinkron terakhir.
  const loadSeqRef = useRef(0);
  const dataRevRef = useRef<string>("");
  const meTimeDirtyRef = useRef(false);
  // Selisih jam server − jam device, dipelajari dari serverNow tiap
  // respons sync/muat. Status ONLINE dihitung dengan jam server terkoreksi
  // ini, jadi akurat walau jam HP/browser meleset beberapa menit.
  const serverOffsetRef = useRef(0);
  const serverNowMs = useCallback(
    () => Date.now() + serverOffsetRef.current,
    []
  );
  const noteServerNow = useCallback((iso?: string) => {
    if (!iso) return;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return;
    const off = ms - Date.now();
    if (Math.abs(off) < 300_000) serverOffsetRef.current = off;
  }, []);
  // Peringatan "pasangan baru online": stempel waktu (jam device) saat
  // transisi offline→online terdeteksi dari lane sync.
  const [partnerJustOnlineAt, setPartnerJustOnlineAt] = useState<number | null>(null);
  const prevPartnerOnlineRef = useRef<boolean | null>(null);
  const lastPartnerAlertAtRef = useRef(0);
  // Deteksi note baru masuk (untuk sound gombal/malu saat diterima)
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const seenChatInitRef = useRef(false);

  // Backsound (state, preferensi, player) kini hidup di MusicProvider — lihat
  // components/music/MusicProvider.tsx. Di sini hanya kontrol & pencarian UI.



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
        setBgYtError("Hasilnya kosong... coba kata kunci lain ya ♥");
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
        setError("Gagal memuat data kucing.");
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
      setParallelPlay(data.parallelPlay ?? false);
      setRelationship(data.relationship ?? null);
      setCapsules(data.capsules ?? []);
      setMusicTracks(data.musicTracks ?? []);
      // State musik bersama (server) menang atas preferensi lokal lama.
      if (data.musicState) {
        applySharedMusicState(
          { ...data.musicState, petId },
          data.musicTracks ?? []
        );
      }
      setAchievements(data.achievements ?? []);
      setLogs(data.logs ?? []);
      // Notifikasi aktivitas pasangan: bandingkan log dengan yang sudah
      // pernah terlihat. Muat pertama hanya mengisi baseline (tidak ada
      // toast retroaktif). Aksi milik sendiri & sesi parallel-play tidak
      // dinotifikasi (yang kedua sudah punya banner sendiri di panggung).
      {
        const freshLogs = (data.logs ?? []).filter((l) => !seenLogIdsRef.current.has(l.id));
        freshLogs.forEach((l) => seenLogIdsRef.current.add(l.id));
        if (seenLogInitRef.current) {
          const partnerLogs = freshLogs.filter(
            (l) => l.user?.id && l.user.id !== data.currentUserId && l.action !== "PARALLEL_PLAY"
          );
          if (partnerLogs.length > 0) {
            const latest = partnerLogs[0];
            setActivityToast({
              id: latest.id,
              text: formatActivity(latest.action, latest.user?.name ?? "Pasanganmu", data.pet.name),
              at: Date.now(),
            });
            const viewingActivity =
              activePageRef.current === "progress" &&
              progressTabRef.current === "aktivitas";
            if (!viewingActivity) {
              setUnreadActivity((n) => Math.min(99, n + partnerLogs.length));
            }
            if (
              latest.action === "TITIP_SNACK" ||
              latest.action === "SELIMUTIN" ||
              latest.action === "HEADPAT_JARAK_JAUH" ||
              latest.action === "KIRIM_LAGU"
            ) {
              playCatSound("gombal");
            }
          }
        } else {
          seenLogInitRef.current = true;
        }
      }
      setChatLogs(data.chatLogs ?? []);
      // Note BARU dari pasangan: senang -> cihuy (gombal), malu -> mwehehe.
      {
        const incoming = (data.chatLogs ?? []).filter(
          (c) => !seenChatIdsRef.current.has(c.id)
        );
        incoming.forEach((c) => seenChatIdsRef.current.add(c.id));
        if (seenChatInitRef.current) {
          for (const c of incoming) {
            const mine =
              c.userId === data.currentUserId || c.user?.id === data.currentUserId;
            if (mine) continue;
            if (c.emotion === "malu") playCatSound("malu");
            else if (c.emotion === "senang") playCatSound("gombal");
          }
        } else {
          seenChatInitRef.current = true;
        }
      }
      setPartner(data.partner ?? null);
      setLoveNote(data.pet?.loveNote ?? null);
      setPlayerStats(data.playerStats ?? []);
      setCurrentUserId(data.currentUserId ?? null);
      setQuotaResetAt(data.quotaResetAt ?? null);
      noteServerNow(data.serverNow);
      if (data.dataRev) dataRevRef.current = data.dataRev;
      setError(null);
    } catch {
      if (seq === loadSeqRef.current) setError("Koneksi gagal. Coba lagi.");
    }
  }, [petId]);

  // Sinkronisasi realtime (aman di hosting serverless): lane RINGAN
  // /sync tiap 1,5 detik saat tab terlihat — isinya state musik bersama,
  // presence/terakhir-online kedua pemain, status decay, dan sidik jari
  // data berat. Payload lengkap hanya dimuat ulang bila sidik jari itu
  // berubah (aksi/chat/kapsul baru) atau dipicu aksi lokal. Berhenti
  // total saat tab hidden/offline (hemat baterai & kuota server), jalan
  // lagi seketika saat tab terlihat/fokus/online. Satu tick menunggu
  // respons sebelumnya selesai (inFlight) — tidak ada request tumpang
  // tindih walau focus/visibility menembak beruntun.
  useEffect(() => {
    void load();
    let cancelled = false;
    let timer: number | null = null;
    let failures = 0;
    let inFlight = false;

    const schedule = (ms: number) => {
      if (cancelled) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(tick, ms);
    };

    const tick = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible" || !navigator.onLine) {
        schedule(3000);
        return;
      }
      if (inFlight) {
        schedule(1200);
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
        noteServerNow(data.serverNow);

        if (data.musicState) {
          applySharedMusicState({ ...data.musicState, petId });
        }
        if (data.status) {
          const ns = data.status;
          // Hindari re-render tiap 1,5 detik bila angka status tidak berubah
          // (HP terasa lebih mulus saat musik berjalan).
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
        if (typeof data.parallelPlay === "boolean") setParallelPlay(data.parallelPlay);
        if (data.petPatch) {
          const patch = data.petPatch;
          setPet((prev) =>
            prev &&
            prev.level === patch.level &&
            prev.xp === patch.xp &&
            prev.sleeping === patch.sleeping &&
            (prev.loveNote ?? null) === (patch.loveNote ?? null)
              ? prev
              : prev
                ? { ...prev, level: patch.level, xp: patch.xp, sleeping: patch.sleeping, loveNote: patch.loveNote }
                : prev
          );
          setLoveNote(patch.loveNote ?? null);
        }
        if (data.presence && data.presence.length > 0) {
          const byUser = new Map(data.presence.map((p) => [p.userId, p]));
          setPlayerStats((prev) => {
            let changed = false;
            const next = prev.map((s) => {
              const p = byUser.get(s.userId);
              if (
                p &&
                (s.lastSeenAt !== p.lastSeenAt ||
                  s.isMeTimeMode !== p.isMeTimeMode ||
                  s.meTimeNote !== p.meTimeNote)
              ) {
                changed = true;
                return { ...s, lastSeenAt: p.lastSeenAt, isMeTimeMode: p.isMeTimeMode, meTimeNote: p.meTimeNote };
              }
              return s;
            });
            return changed ? next : prev;
          });
          setPartner((prev) => {
            if (!prev) return prev;
            const p = byUser.get(prev.userId);
            if (!p) return prev;
            return new Date(prev.lastSeenAt).getTime() === new Date(p.lastSeenAt).getTime()
              ? prev
              : { ...prev, lastSeenAt: p.lastSeenAt as unknown as Date };
          });
        }
        if (data.dataRev && data.dataRev !== dataRevRef.current) {
          const prevRev = dataRevRef.current;
          dataRevRef.current = data.dataRev;
          // Sidik jari berubah = ada aksi/chat/kapsul baru (dari device
          // pasangan): ambil payload lengkapnya sekali.
          if (prevRev) void load();
        }

        inFlight = false;
        schedule(1500);
      } catch {
        inFlight = false;
        if (cancelled) return;
        failures += 1;
        schedule(Math.min(30_000, 1500 * 2 ** failures));
      }
    };

    const kick = () => schedule(0);
    const onVis = () => {
      if (document.visibilityState === "visible") kick();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", kick);
    window.addEventListener("online", kick);
    schedule(1500);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", kick);
      window.removeEventListener("online", kick);
    };
  }, [load, petId, applySharedMusicState]);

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
        break;
      }
    }
    prevUnlockedRef.current = unlockedSet;
    unlockedKeysRef.current = unlockedSet;
  }, [achievements]);

  // Backsound & player YouTube-nya kini tinggal di MusicProvider (layout).



  const performAction = async (actionType: ActionType, opts?: { silent?: boolean }) => {
    // Tanpa batas aktivitas harian (ala Pou): tidak ada guard kuota di
    // client maupun server. Berlebihan ditahan oleh reaksi kucingnya
    // sendiri (strain), bukan oleh penolakan aksi.
    setLoading(true);
    setError(null);
    setActionBubble(null);
    setActionReaction(null);
    if (!opts?.silent) playCatSoundForAction(actionType);
    try {
      const res = await fetch(`/api/pets/${petId}/interact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: actionType }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Aksi gagal.");
        void load();
        return;
      }
      setPet(data.pet);
      if (data.status) setStatus(data.status);
      setAction(actionType);
      // Baru saja dirawat lagi: jam kesepian kembali ke nol.
      setNeglectHours(0);
      if (typeof data.neglectHours === "number" && data.neglectHours >= 12) {
        setNotice(
          `Ehe... dia kangen ditinggal ${Math.round(data.neglectHours)} jam. Nggak marah kok, pelan-pelan aja temani dia ♥`
        );
      }
      // Kucing beneran: aksi berlebihan bikin sebal/kesal — tampilkan
      // reaksinya di bubble dan beri tahu pemain kenapa stat bisa turun.
      if (
        (data.reaction === "sebal" || data.reaction === "kesal") &&
        typeof data.message === "string" &&
        data.message
      ) {
        setActionBubble(data.message);
        setActionReaction(data.reaction);
        if (data.reaction === "kesal") {
          setError(`Ups, kucingnya mau jeda dulu... ${data.message}`);
          playOneShot("/assets/cat-mad.mp3", 0.55);
        } else {
          setNotice(`Kucingnya minta jeda sebentar... ${data.message}`);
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
      if (actionType === "PET") {
        const myStatNow =
          playerStats.find((s) => s.isCurrentUser) ??
          playerStats.find((s) => s.userId === currentUserId);
        const myWho = myStatNow
          ? (catWhoFromUser(myStatNow) ??
            (playerStats[0]?.userId === myStatNow.userId ? "daniel" : "sae"))
          : null;
        if (myWho === "sae") playCatSound("malu");
      }
      if (data.newlyUnlocked && Object.keys(data.newlyUnlocked).length > 0) {
        setNewlyUnlocked(data.newlyUnlocked[0]);
      }
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setLoading(false);
    }
  };

  const sendLoveNote = async (note: string, emotion: NoteEmotion) => {
    const res = await fetch(`/api/pets/${petId}/note`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note, emotion }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Gagal mengirim catatan cinta.");
    }
    setLoveNote(data.pet?.loveNote ?? null);
    // Sound momen: gombal (senang) -> cihuy, malu -> mwehehe
    if (emotion === "senang") playCatSound("gombal");
    else if (emotion === "malu") playCatSound("malu");
    // Segarkan statistik/kuota setelah terkirim.
    void load();
  };

  const sendVoice = async (blob: Blob, ext: string, emotion: NoteEmotion) => {
    const form = new FormData();
    form.set("file", blob, `suara.${ext}`);
    form.set("petId", petId);
    form.set("emotion", emotion);
    const res = await fetch("/api/cats/voice", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Gagal mengirim pesan suara.");
    }
    void load();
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
      setNotice(
        active
          ? "Me-time aktif ♥ Kucingmu santai di kardus — hunger/bahagia/energi di-pause. Pasanganmu bisa titip snack/selimut diam-diam ya."
          : "Me-time selesai ♥ Selamat datang kembali... pelan-pelan aja ya."
      );
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah me-time.");
    } finally {
      setMeTimeBusy(false);
    }
  };

  /** Micro-gesture ke kucing pasangan: animasi lokal + tercatat di activity log. */
  const doGesture = async (gesture: MicroGesture) => {
    if (gestureBusy) return;
    setGestureBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/gestures`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gesture }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal mengirim gestur.");
      const partnerStat =
        playerStats.find((s) => s.userId !== currentUserId) ?? null;
      const targetWho: CatWho | null = partnerStat
        ? (catWhoFromUser(partnerStat) ??
          (playerStats[0]?.userId === partnerStat.userId ? "daniel" : "sae"))
        : null;
      setGestureWho(targetWho);
      setGestureAction(gesture);
      window.setTimeout(() => {
        setGestureWho(null);
        setGestureAction(null);
      }, 2700);
      const sound = GESTURE_META[gesture].sound;
      if (sound) {
        playOneShot(sound, 0.5);
      }
      if (data.newlyUnlocked?.[0]) setNewlyUnlocked(data.newlyUnlocked[0]);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengirim gestur.");
    } finally {
      setGestureBusy(false);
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
        setYtError("Hasilnya kosong... coba kata kunci lain ya ♥");
      }
    } catch (e) {
      setYtError(e instanceof Error ? e.message : "Pencarian YouTube gagal ♥");
      setYtResults([]);
    } finally {
      setYtBusy(false);
    }
  };

  /** Simpan botol pesan berjangka baru (lagu opsional dari 3 sumber). */
  const createCapsule = async () => {
    const content = capsuleContent.trim();
    if (!content || capsuleBusy) return;

    // Validasi sumber lagu sebelum kirim
    const chosenFile =
      capsuleSongSource === "file" ? capsuleFileRef.current?.files?.[0] : undefined;
    if (capsuleSongSource === "file" && !chosenFile) {
      setError("Pilih file lagunya dulu ya ♥ (atau pilih Tanpa lagu di Perpustakaan)");
      return;
    }
    if (capsuleSongSource === "youtube" && !ytSelected) {
      setError("Pilih satu lagunya dulu ya ♥ — cari di YouTube Music, lalu klik hasilnya.");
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
      setCapsuleFileLabel("Belum ada file dipilih");
      if (capsuleFileRef.current) capsuleFileRef.current.value = "";
      setYtSelected(null);
      setNotice("Botolnya tersimpan ♥ Tenang aja, dia nunggu di rak sampai waktunya tiba.");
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
        setNotice(data.error ?? "Botolnya masih terkunci... pelan-pelan aja ya ♥");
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
    const my =
      playerStats.find((s) => s.isCurrentUser) ??
      playerStats.find((s) => s.userId === currentUserId);
    setCustomDraft({
      catName: my?.catName ?? "",
      catPurpose: my?.catPurpose ?? "",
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
      setNotice("Nama kucingmu tersimpan ♥ Pasanganmu langsung bisa melihatnya!");
      void load();
    } catch {
      setCustomError("Koneksi gagal. Coba lagi.");
    } finally {
      setCustomSaving(false);
    }
  };

  const stage = getStageForDays(daysTogether);
  const stageIndex = STAGES.findIndex((s) => s.key === stage.key);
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

  const heartCollar = unlockedKeysRef.current.has("YEAR_1");
  const crown = unlockedKeysRef.current.has("YEAR_3");
  const halo = unlockedKeysRef.current.has("YEAR_6") || stageIndex >= 4;

  const currentStat =
    playerStats.find((s) => s.isCurrentUser) ??
    playerStats.find((s) => s.userId === currentUserId) ??
    null;
  // Resolusi siapa (SAE/Daniel) untuk tiap user; fallback urutan member
  // (member pertama = Daniel, kedua = SAE pada data seed).
  const whoForStat = (stat: PlayerStat) =>
    catWhoFromUser(stat) ??
    (playerStats[0]?.userId === stat.userId ? "daniel" : "sae");
  const whoForUserId = (userId?: string | null) => {
    const st = playerStats.find((s) => s.userId === userId);
    return st ? whoForStat(st) : null;
  };
  const currentWho = currentStat ? whoForStat(currentStat) : null;
  const lastLog = logs[0] ?? null;
  const lastLogWho = whoForUserId(lastLog?.user?.id);
  const latestNoteLog = logs.find((l) => l.action === "LOVE_NOTE") ?? null;
  const partnerStat =
    playerStats.find((s) => !s.isCurrentUser && s.userId !== currentUserId) ?? null;
  const noteSenderWho =
    whoForUserId(latestNoteLog?.user?.id) ??
    (partnerStat ? whoForStat(partnerStat) : null);
  // Siapa yang menidurkan pet (untuk menentukan kucing mana yang tidur).
  const sleeperWho = pet?.sleeping
    ? whoForUserId(logs.find((l) => l.action === "SLEEP")?.user?.id)
    : null;
  const chatMessages = chatLogs.map((l) => ({
    id: l.id,
    text: l.message ?? "",
    emotion: l.emotion ?? null,
    audioUrl: l.audioUrl ?? null,
    createdAt: l.createdAt,
    who: whoForUserId(l.user?.id ?? l.userId),
    senderName: l.user?.name ?? "Dia",
    isMine: l.userId === currentUserId || l.user?.id === currentUserId,
  }));
  const statForWho = (who: "sae" | "daniel") =>
    playerStats.find((s) => whoForStat(s) === who) ?? null;
  const saeStat = statForWho("sae");
  const danielStat = statForWho("daniel");
  // Konsepnya DUA kucing: header menampilkan nama masing-masing kucing
  // (dari kustomisasi personal), bukan nama panggung tunggal.
  const danielCatDisplay = danielStat?.catName?.trim() || "kucing Daniel";

  // Stepper volume bersama untuk file & YouTube (naik/turun per 10).
  const volumeStepper = (
    <span className="flex items-center gap-1.5" role="group" aria-label="Volume backsound">
      <button
        type="button"
        onClick={() => changeVolume(-10)}
        disabled={musicVolume <= 0}
        aria-label="Kecilkan volume"
        className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[10px] px-2 py-1 leading-none disabled:opacity-40"
      >
        −
      </button>
      <span className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <span
            key={i}
            className="block w-2.5 h-3 border-2 border-[#4A3B47]"
            style={{
              backgroundColor: i < Math.round(musicVolume / 20) ? "#FF5C97" : "#FFE4EE",
            }}
          />
        ))}
      </span>
      <span className="font-pixel-body text-base leading-none text-[#8A6F80] w-9 text-center">
        {musicVolume}%
      </span>
      <button
        type="button"
        onClick={() => changeVolume(10)}
        disabled={musicVolume >= 100}
        aria-label="Besarin volume"
        className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[10px] px-2 py-1 leading-none disabled:opacity-40"
      >
        +
      </button>
    </span>
  );
  const saeCatDisplay = saeStat?.catName?.trim() || "kucing SAE";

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
  const meTimeByWho: Partial<Record<CatWho, { active: boolean; note: string | null }>> = {
    sae: { active: saeStat?.isMeTimeMode ?? false, note: saeStat?.meTimeNote ?? null },
    daniel: {
      active: danielStat?.isMeTimeMode ?? false,
      note: danielStat?.meTimeNote ?? null,
    },
  };
  const myMeTime = currentStat?.isMeTimeMode ?? false;
  const myMeTimeNote = currentStat?.meTimeNote ?? METIME_NOTES[0];

  // Keterangan me-time tersimpan OTOMATIS: setelah berhenti mengetik
  // ~0,9 detik, teks langsung dikirim ke server (tanpa notice, tanpa
  // muat ulang penuh) — pasangan langsung bisa membaca "lagi ngapain"
  // walau pemain lupa menekan SIMPAN / menutup tab.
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
  // Online dihitung dengan jam server terkoreksi (serverNowMs) — akurat
  // di semua device walau jam lokal meleset.
  const isOnlineStat = (s: PlayerStat | null) =>
    s ? serverNowMs() - new Date(s.lastSeenAt).getTime() < 45_000 : true;
  const partnerOnlineNow = partnerStat ? isOnlineStat(partnerStat) : false;
  const partnerWhoNow = partnerStat ? whoForStat(partnerStat) : null;

  // Peringatan "pasangan baru saja online": transisi offline → online
  // terdeteksi dari lane sync (presence merge tiap 1,5 detik). Banner di
  // panggung (dekat foto profil pasangan) tampil sesaat + bunyi gombal
  // lembut, dengan cooldown 60 detik supaya tidak berulang-ulang bila
  // koneksi pasangan naik-turun di batas 45 detik.
  useEffect(() => {
    const prev = prevPartnerOnlineRef.current;
    // Pertama kali data pasangan diketahui: jadikan baseline tanpa
    // peringatan (banner hanya untuk kedatangan baru SETELAH sesi jalan).
    if (prev === null) {
      if (partnerStat) prevPartnerOnlineRef.current = partnerOnlineNow;
      return;
    }
    prevPartnerOnlineRef.current = partnerOnlineNow;
    if (prev === false && partnerOnlineNow) {
      const now = Date.now();
      if (now - lastPartnerAlertAtRef.current >= 60_000) {
        lastPartnerAlertAtRef.current = now;
        setPartnerJustOnlineAt(now);
        playCatSound("gombal");
      }
    }
    // partnerStat berubah identitas tiap merge presence (lane sync)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerStat]);

  useEffect(() => {
    if (!partnerJustOnlineAt) return;
    const t = window.setTimeout(() => setPartnerJustOnlineAt(null), 9000);
    return () => window.clearTimeout(t);
  }, [partnerJustOnlineAt]);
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
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  if (!pet) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center animate-fade-in-up">
          <div className="flex justify-center gap-4 mb-4">
            <div className="w-28 sm:w-36">
              <CatSprite who="sae" expression="tidur" flip />
            </div>
            <div className="w-28 sm:w-36">
              <CatSprite who="daniel" expression="tidur" />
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
    <div className="min-h-screen py-6 px-3 sm:py-8 sm:px-4 pb-16">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="text-center animate-fade-in-up">
          <h1 className="font-pixel pixel-title-shadow text-[#FF5C97] text-lg sm:text-3xl leading-[1.7]">
            EMENG COUPLE CARE
          </h1>
          <p className="font-pixel-body text-[#8A6F80] text-2xl leading-none mt-2">
            Rawat dua kucing kita bersama — {danielCatDisplay} ♥ {saeCatDisplay}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => (customOpen ? closeCustomize() : openCustomize())}
              className="pixel-btn bg-[#A183F5] text-white font-pixel text-[9px] sm:text-[10px] px-4 py-3 leading-relaxed"
            >
              {customOpen ? "✕ TUTUP KUSTOMISASI" : "★ KUSTOMISASI"}
            </button>
            {currentStat &&
              ["daniel@gmail.com", "sae@gmail.com"].includes(
                currentStat.email.toLowerCase()
              ) && (
                <Link
                  href="/admin"
                  className="pixel-btn bg-[#FF8F5E] text-white font-pixel text-[9px] sm:text-[10px] px-4 py-3 leading-relaxed"
                >
                  ★ ADMIN EMOSI
                </Link>
              )}
          </div>
          {notice && (
            <div className="mt-4 max-w-xl mx-auto border-[3px] border-[#2BB87E] bg-[#E2F8EE] shadow-[4px_4px_0_#2BB87E] px-4 py-2.5 font-pixel-body text-xl leading-tight text-[#14532d]">
              ♥ {notice}
            </div>
          )}
        </div>

        {/* Navigasi halaman — satu halaman satu fungsi, simpel buat SAE:
            tidak semua ditumpuk dalam satu scroll lagi. */}
        <nav
          aria-label="Halaman-halaman"
          className="sticky top-2 z-40 overflow-x-auto overscroll-contain pb-0.5"
        >
          <div className="flex gap-1.5 sm:gap-2 justify-start sm:justify-center min-w-max sm:min-w-0 px-0.5">
            {PAGES.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => goToPage(p.key)}
                aria-current={activePage === p.key ? "page" : undefined}
                className={`pixel-btn font-pixel text-[9px] sm:text-[10px] px-3 sm:px-4 py-2.5 sm:py-3 leading-relaxed whitespace-nowrap ${
                  activePage === p.key
                    ? "bg-[#FF5C97] text-white"
                    : "bg-white text-[#D94F7C]"
                }`}
              >
                {p.glyph} {p.label.toUpperCase()}
                {p.key === "panggung" && partnerOnlineNow && (
                  <span
                    aria-label="pasangan sedang online"
                    className="inline-block align-middle w-2 h-2 ml-1.5 rounded-full bg-[#2BB87E] animate-pulse"
                  />
                )}
                {p.key === "musik" && musicOn && (
                  <span
                    aria-label="musik sedang jalan"
                    className="inline-block align-middle w-2 h-2 ml-1.5 rounded-full bg-[#2BB87E] animate-pulse"
                  />
                )}
                {p.key === "progress" && unreadActivity > 0 && (
                  <span
                    aria-label={`${unreadActivity} aktivitas baru dari pasangan`}
                    className="inline-flex items-center justify-center align-middle min-w-5 h-5 px-1 ml-1.5 rounded-full bg-[#FF5C97] text-white font-pixel text-[8px] leading-none border-2 border-[#4A3B47]"
                  >
                    {unreadActivity > 99 ? "99+" : unreadActivity}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>

        {/* Toast aktivitas pasangan — muncul di halaman mana pun,
            ketuk untuk lompat ke Progress (log aktivitas ada di sana). */}
        {activityToast && (
          <div className="fixed inset-x-0 top-[76px] sm:top-[84px] z-50 flex justify-center px-3 pointer-events-none">
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto w-full max-w-md border-[3px] border-[#2BB87E] bg-[#E2F8EE] shadow-[4px_4px_0_#2BB87E] px-4 py-2.5 flex items-start gap-2 animate-fade-in-up"
            >
              <button
                type="button"
                onClick={() => {
                  setActivityToast(null);
                  goToPage("progress");
                  goToProgressTab("aktivitas");
                }}
                className="flex-1 text-left min-w-0 cursor-pointer"
              >
                <span className="font-pixel-body text-lg sm:text-xl leading-tight text-[#14532d] block">
                  ♥ {activityToast.text}
                </span>
                <span className="font-pixel-body text-sm leading-none text-[#8A6F80] block mt-0.5">
                  ketuk buat lihat aktivitas terakhir ♥
                </span>
              </button>
              <button
                type="button"
                aria-label="Tutup notifikasi aktivitas"
                onClick={() => setActivityToast(null)}
                className="pixel-btn bg-white text-[#14532d] font-pixel text-[9px] px-2 py-1 leading-none flex-none"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Error tampil di semua halaman (dulu hanya di panggung) */}
        {error && (
          <div role="alert" className="pixel-error font-pixel-body px-4 py-2.5 text-xl leading-tight">
            ⚠ {error}
          </div>
        )}

        {/* Halaman Panggung — semua tampilan kucing ada di atas sini */}
        {activePage === "panggung" && (
          <>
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
          currentWho={currentWho}
          sleeperWho={sleeperWho}
          lastLogWho={lastLogWho}
          lastLogAction={lastLog?.action ?? null}
          lastLogAt={lastLog?.createdAt ?? null}
          loveNoteText={loveNote}
          loveNoteSenderWho={noteSenderWho}
          loveNoteAt={latestNoteLog?.createdAt ?? null}
          noteEmotion={latestNoteLog?.emotion ?? null}
          noteAudioUrl={latestNoteLog?.audioUrl ?? null}
          saeCatName={saeStat?.catName ?? null}
          danielCatName={danielStat?.catName ?? null}
          saeCatPurpose={saeStat?.catPurpose ?? null}
          danielCatPurpose={danielStat?.catPurpose ?? null}
          saeOnline={isOnlineStat(saeStat)}
          danielOnline={isOnlineStat(danielStat)}
          partnerWho={partnerWhoNow}
          partnerOnline={partnerOnlineNow}
          partnerLastSeenAt={partnerStat?.lastSeenAt ?? null}
          selfLastSeenAt={currentStat?.lastSeenAt ?? null}
          partnerJustOnline={partnerJustOnlineAt !== null}
          parallelPlay={parallelPlay}
          meTimeByWho={meTimeByWho}
          capsules={capsules}
          onCapsuleClick={(id) => {
            void openCapsule(id);
            // Isi botol yang terbuka tampil di halaman Botol.
            goToPage("botol");
          }}
          gestureWho={gestureWho}
          gestureAction={gestureAction}
          onCanvasAction={(a, opts) => performAction(a as ActionType, opts)}
        >
          {/* Safe Space: toggle me-time + status ringan */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={meTimeBusy}
                onClick={() => void setMeTime(!myMeTime)}
                className={`pixel-btn font-pixel text-[9px] px-4 py-3 leading-relaxed ${
                  myMeTime ? "bg-[#8A63EF] text-white" : "bg-white text-[#8A63EF]"
                }`}
                style={myMeTime ? undefined : { borderColor: "#8A63EF" }}
              >
                {myMeTime ? "☾ LAGI ME-TIME ♥ (ketuk buat selesai)" : "☾ LAGI RECHARGE / ME-TIME"}
              </button>
              {myMeTime &&
                METIME_NOTES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={meTimeBusy}
                    onClick={() => void setMeTime(true, n)}
                    className={`pixel-btn font-pixel-body text-base px-3 py-1.5 leading-none ${
                      myMeTimeNote === n
                        ? "bg-[#8A63EF] text-white"
                        : "bg-[#FFF3EC] text-[#8A6F80]"
                    }`}
                    style={{ borderColor: "#8A63EF" }}
                  >
                    {n}
                  </button>
                ))}
            </div>
            {myMeTime && (
              <form
                className="flex flex-wrap items-center justify-center gap-2 w-full max-w-md"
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
                  placeholder="Lagi ngapain? mis: lagi gambar, lagi dengerin lagu..."
                  aria-label="Keterangan lagi ngapain saat me-time"
                  className="pixel-input font-pixel-body flex-1 min-w-[200px] px-3 py-1.5 text-lg leading-none"
                />
                <button
                  type="submit"
                  disabled={meTimeBusy}
                  className="pixel-btn bg-[#8A63EF] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-60"
                  style={{ borderColor: "#8A63EF" }}
                >
                  SIMPAN ♥
                </button>
                <span className="font-pixel-body text-sm leading-none text-[#B08CA0]">
                  {meTimeCustom.length}/{METIME_NOTE_MAX} · pasanganmu bisa lihat ini ya
                </span>
              </form>
            )}
            <p className="font-pixel-body text-center text-base sm:text-lg leading-tight text-[#B08CA0]">
              {myMeTime
                ? "Kucingmu lagi santai di kardus... hunger/bahagia/energi di-pause. Pasanganmu bisa titip snack/selimut diam-diam ya ♥"
                : "Butuh ruang sebentar? Aktifkan me-time — kucingmu rehat di kardus, tidak ada yang dikejar ♥"}
            </p>
          </div>

          <StatusBar status={status} mood={mood} />
          <ActionButtons
            sleeping={pet.sleeping}
            onAction={performAction}
            todayCounts={
              currentStat?.todayCounts as Partial<Record<ActionType, number>> | undefined
            }
            todayTotals={
              currentStat?.todayTotals as Partial<Record<ActionType, number>> | undefined
            }
          />
          <p className="font-pixel-body text-center text-lg sm:text-xl leading-tight text-[#B08CA0]">
            Hanya untuk <span className="text-[#D94F7C]">kucingmu sendiri</span> ♥ ·
            aktivitas bebas tanpa batas · hitungan hari ini reset 00.00 WIB · kalau berlebihan kucingnya cuma minta jeda dulu ya, pelan-pelan aja ♥
          </p>

          {/* Micro-gestures: perhatian tanpa kata buat kucing pasangan */}
          <div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
              {MICRO_GESTURES.map((g) => {
                const meta = GESTURE_META[g];
                return (
                  <button
                    key={g}
                    type="button"
                    disabled={gestureBusy}
                    onClick={() => void doGesture(g)}
                    title={meta.hint}
                    className={`pixel-btn ${meta.bg} text-white flex flex-col items-center gap-1 py-2.5 sm:py-3 px-0.5 border-[3px] border-[#4A3B47] disabled:opacity-60`}
                  >
                    <span className="font-pixel text-base leading-none">{meta.glyph}</span>
                    <span className="font-pixel text-[7px] sm:text-[9px] leading-relaxed text-center">
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="font-pixel-body text-center text-base sm:text-lg leading-tight text-[#B08CA0] mt-2">
              Perhatian tanpa kata buat kucing pasanganmu... pelan-pelan aja, nggak ada yang mendesak ♥
            </p>
          </div>

        </PetStage>
          </>
        )}

        {/* Halaman Musik — player tetap hidup di layout, jadi musik tidak putus saat pindah halaman */}
        {activePage === "musik" && (
          <section className="pixel-panel p-3 sm:p-5 animate-fade-in-up" aria-label="Musik panggung berdua">
            <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1">
              ♪ MUSIK KITA
            </h2>
            <p className="font-pixel-body text-lg sm:text-xl leading-tight text-[#8A6F80] mb-3">
              Pilih lagu &amp; atur volumenya di sini ya — musiknya tetap jalan saat pindah halaman atau web ditinggalkan ♥
            </p>
            <p
              role="status"
              className="font-pixel-body text-base sm:text-lg leading-tight mb-3"
              style={{ color: partnerOnlineNow ? "#14532d" : "#8A6F80" }}
            >
              {partnerOnlineNow
                ? "♥ Pasanganmu lagi online — lagu ini persis sama yang kalian dengarkan berdua, pelan-pelan aja ya ♥"
                : "Pasanganmu belum terlihat online — semua pilihan lagumu tetap tersimpan untuk kalian berdua ♥"}
            </p>

            {/* Kartu lagu yang sedang diputar — cover dari YouTube */}
            <div className="mx-auto w-full max-w-md mb-4">
              <div className="border-[3px] border-[#4A3B47] bg-white shadow-[5px_5px_0_#4A3B47] p-3">
                <button
                  type="button"
                  onClick={() => void toggleMusic()}
                  disabled={!canToggleMusic}
                  title={musicOn ? "Jeda" : "Putar"}
                  aria-label={musicOn ? "Jeda musik" : "Putar musik"}
                  className="block w-full cursor-pointer disabled:cursor-default"
                >
                  <MusicCover
                    videoId={nowPlaying.videoId}
                    title={nowPlaying.title ?? "Belum ada lagu"}
                    hq
                    className="pixel-img block w-full aspect-video object-cover border-2 border-[#4A3B47] bg-[#FFE4EE]"
                  />
                </button>
                <p className="font-pixel-body text-xl sm:text-2xl leading-tight text-[#4A3B47] mt-2 text-center line-clamp-2">
                  {nowPlaying.title ??
                    (musicSource === "playlist"
                      ? "Playlist ini masih kosong... tambahkan lagu di Admin ya ♥"
                      : "Belum ada lagu dipilih ♥")}
                </p>
                <p className="font-pixel-body text-lg leading-tight text-[#8A6F80] text-center truncate">
                  {nowPlaying.artist ?? "♪ Musik panggung kita"}
                </p>
                {musicSource === "playlist" && playlistTrack && currentPlaylist && (
                  <p className="font-pixel-body text-base leading-tight text-[#B08CA0] text-center mt-0.5">
                    Lagu {playlistIndex + 1} dari {currentPlaylist.tracks.length} · {currentPlaylist.title}
                  </p>
                )}
                <PlaybackProgress />
                {playbackBlocked ? (
                  <p className="font-pixel-body text-center text-base sm:text-lg leading-tight text-[#D94F7C] mt-1.5">
                    ♥ Lagu buat berdua sudah siap — ketuk layar sekali ya biar bunyi bareng ♪
                  </p>
                ) : !musicOn && partnerOnlineNow && canToggleMusic ? (
                  <button
                    type="button"
                    onClick={() => void toggleMusic()}
                    className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[9px] px-4 py-2 leading-relaxed mt-2 mx-auto block"
                  >
                    ♪ DENGER BARENG — PUTAR ♥
                  </button>
                ) : (
                  <p className="font-pixel-body text-center text-base leading-tight text-[#B08CA0] mt-1">
                    {musicOn
                      ? partnerOnlineNow
                        ? "♪ Lagi denger bareng sama dia ♥"
                        : "♪ Lagi muter buat berdua..."
                      : "Ketuk covernya buat putar ya ♥"}
                  </p>
                )}
              </div>
            </div>
          {/* Backsound panggung: toggle on/off + pilih sumber (perpustakaan / YouTube) */}
          <div className="relative flex flex-wrap items-center justify-center gap-2 border-[3px] border-[#4A3B47] bg-[#FFF3EC] shadow-[3px_3px_0_#4A3B47] px-3 py-2">
            {/* Player YouTube tak terlihat — backsound murni latar.
                Autoplay dimulai iframe-nya sendiri (terbukti bisa bunyi);
                IFrame API hanya menempel untuk kontrol volume. */}

            <span className="font-pixel text-[9px] text-[#8A63EF] leading-relaxed">♪ MUSIK PANGGUNG</span>
            <span className="flex gap-1.5" role="radiogroup" aria-label="Sumber backsound">
              <button
                type="button"
                role="radio"
                aria-checked={musicSource === "library"}
                onClick={() => switchMusicSource("library")}
                className={`pixel-btn font-pixel-body text-base px-2.5 py-1 leading-none ${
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
                className={`pixel-btn font-pixel-body text-base px-2.5 py-1 leading-none ${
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
                className={`pixel-btn font-pixel-body text-base px-2.5 py-1 leading-none ${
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
                  Belum ada lagu... Daniel belum naruh lagu di admin ♥
                </span>
              ) : (
                <>
                  <select
                    value={currentTrack?.id ?? ""}
                    onChange={(e) => selectLibraryTrack(e.target.value)}
                    aria-label="Pilih lagu backsound"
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
                    placeholder="Cari lagu YouTube buat backsound..."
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
                                : "border-[#4A3B47] bg-white shadow-[2px_2px_0_#4A3B47]"
                            }`}
                          >
                            {r.thumbnail ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.thumbnail} alt="" className="w-14 h-9 object-cover border border-[#4A3B47] flex-none" />
                            ) : (
                              <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                            )}
                            <span className="flex-1 min-w-0">
                              <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">{r.title}</span>
                              <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                {r.channelTitle ?? "YouTube Music"}
                              </span>
                            </span>
                            {selected && <span className="font-pixel text-[#FF5C97] text-[8px] flex-none">♪ JADI BACKSOUND</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {bgYtVideo && !musicOn && (
                  <p className="basis-full font-pixel-body text-center text-base leading-tight text-[#8A63EF]">
                    ♪ {bgYtVideo.title}
                    {bgYtVideo.channelTitle ? ` — ${bgYtVideo.channelTitle}` : ""} siap... pencet PUTAR ya ♥
                  </p>
                )}
              </>
            ) : (
              <>
                {playlists.length === 0 ? (
                  <span className="font-pixel-body text-base sm:text-lg leading-none text-[#B08CA0]">
                    Belum ada playlist... Daniel bisa buat di Admin ♥
                  </span>
                ) : (
                  <>
                    <select
                      value={currentPlaylist?.id ?? ""}
                      onChange={(e) => selectPlaylist(e.target.value)}
                      aria-label="Pilih playlist backsound"
                      className="pixel-input font-pixel-body text-lg leading-none px-2 py-1.5 max-w-[220px]"
                    >
                      {playlists.map((p) => (
                        <option key={p.id} value={p.id}>
                          ♪ {p.title} ({p.tracks.length})
                        </option>
                      ))}
                    </select>

                    <p className="basis-full font-pixel-body text-center text-base leading-tight text-[#8A63EF]">
                      {playlistTrack
                        ? `${musicOn ? "♪ Lagi muter" : "♪ Siap putar"}: ${playlistTrack.title} (${playlistIndex + 1}/${currentPlaylist?.tracks.length}) — muter terus pelan-pelan aja ya ♥`
                        : "Playlist ini masih kosong... tambahkan lagu di Admin ya ♥"}
                    </p>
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
                  shuffle ? "bg-[#FF5C97] text-white" : "bg-white text-[#4A3B47]"
                }`}
              >
                ⇄ ACAK
              </button>
              <button
                type="button"
                onClick={prevTrack}
                disabled={musicSource === "youtube" || !canToggleMusic}
                aria-label="Lagu sebelumnya"
                className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[10px] px-2.5 py-2 leading-none disabled:opacity-40"
              >
                ‹‹
              </button>
              <button
                type="button"
                onClick={() => void toggleMusic()}
                disabled={!canToggleMusic}
                aria-pressed={musicOn}
                className={`pixel-btn font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-50 ${
                  musicOn ? "bg-[#FF5C97] text-white" : "bg-white text-[#FF5C97]"
                }`}
                style={musicOn ? undefined : { borderColor: "#FF5C97" }}
              >
                {musicOn ? "❚❚ MATIIN" : "▶ PUTAR"}
              </button>
              <button
                type="button"
                onClick={nextTrack}
                disabled={musicSource === "youtube" || !canToggleMusic}
                aria-label="Lagu berikutnya"
                className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[10px] px-2.5 py-2 leading-none disabled:opacity-40"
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
                ↻ LOOP {loopMode === "one" ? "1" : loopMode.toUpperCase()}
              </button>
              {volumeStepper}
            </div>
          </div>

            {/* Preview isi playlist dengan cover YouTube — klik buat lompat */}
            {musicSource === "playlist" && currentPlaylist && (
              <div className="mt-4">
                <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
                  ♪ ISI PLAYLIST — {currentPlaylist.title.toUpperCase()} ({currentPlaylist.tracks.length})
                </h3>
                {currentPlaylist.tracks.length === 0 ? (
                  <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mt-2">
                    Playlist ini masih kosong... tambahkan lagu di Admin ya ♥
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
                                : "border-[#4A3B47] bg-white shadow-[2px_2px_0_#4A3B47]"
                            }`}
                          >
                            <span className="font-pixel text-[10px] text-[#B08CA0] w-6 flex-none text-center">
                              {active ? "♪" : i + 1}
                            </span>
                            <MusicCover
                              videoId={t.youtubeId}
                              title={t.title}
                              className="w-20 aspect-video object-cover border border-[#4A3B47] flex-none bg-[#FFE4EE]"
                            />
                            <span className="flex-1 min-w-0">
                              <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">
                                {t.title}
                              </span>
                              <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                {t.channelTitle ?? "YouTube Music"}
                              </span>
                            </span>
                            {active && (
                              <span className="font-pixel text-[8px] text-[#FF5C97] flex-none">
                                {musicOn ? "MUTER ♪" : "LAGU INI"}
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

        {/* Panel kustomisasi (toggle dari header) */}
        {customOpen && customDraft && (
          <CustomizePanel
            draft={customDraft}
            onChange={setCustomDraft}
            onSave={saveCustomize}
            onCancel={closeCustomize}
            saving={customSaving}
            error={customError}
            currentWho={currentWho}
          />
        )}

        {activePage === "progress" && (
          <>
            <p className="font-pixel-body text-center text-lg sm:text-xl leading-tight text-[#8A6F80]">
              Pilih bagiannya ya — satu-satu aja, pelan-pelan ♥
            </p>

            {/* Sub-navigasi Progress: Ringkasan · Pencapaian · Aktivitas */}
            <nav aria-label="Bagian Progress" className="flex justify-center gap-1.5 sm:gap-2 flex-wrap">
              {PROGRESS_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => goToProgressTab(t.key)}
                  aria-current={progressTab === t.key ? "page" : undefined}
                  className={`pixel-btn font-pixel text-[9px] sm:text-[10px] px-3 sm:px-4 py-2.5 leading-relaxed whitespace-nowrap ${
                    progressTab === t.key
                      ? "bg-[#8A63EF] text-white"
                      : "bg-white text-[#8A63EF]"
                  }`}
                  style={progressTab === t.key ? undefined : { borderColor: "#8A63EF" }}
                >
                  {t.glyph} {t.label.toUpperCase()}
                  {t.key === "aktivitas" && unreadActivity > 0 && (
                    <span
                      aria-label={`${unreadActivity} aktivitas baru`}
                      className="inline-flex items-center justify-center align-middle min-w-5 h-5 px-1 ml-1.5 rounded-full bg-[#FF5C97] text-white font-pixel text-[8px] leading-none border-2 border-[#4A3B47]"
                    >
                      {unreadActivity > 99 ? "99+" : unreadActivity}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {progressTab === "ringkasan" && (
              <>
                {/* Kita berdua: level kedekatan + hari kebersamaan */}
                <RelationshipPanel relationship={relationship} />
                <ProgressTracker daysTogether={daysTogether} />

                {/* Hari ini masing-masing (statistik saja — kirim catatan ada di Catatan) */}
                <PlayerProgress
                  playerStats={playerStats}
                  mood={mood}
                  sleeping={pet.sleeping}
                  quotaResetAt={quotaResetAt}
                />
              </>
            )}
          </>
        )}

        {/* Arsip chat berdua untuk kedua pengguna */}
        {activePage === "catatan" && (
          <section className="pixel-panel p-3 sm:p-5 animate-fade-in-up" aria-label="Catatan berdua">
            <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1">
              ✉ CATATAN BERDUA
            </h2>
            <p className="font-pixel-body text-lg sm:text-xl leading-tight text-[#8A6F80] mb-3">
              Tulis catatan buat dia di sini ya — semua catatan cinta kalian tersimpan di bawahnya ♥
            </p>
            {partnerStat && partnerWhoNow && (
              <LoveNoteComposer
                recipientWho={partnerWhoNow}
                loveNote={loveNote}
                onSendNote={sendLoveNote}
                onSendVoice={sendVoice}
              />
            )}
            <ChatHistory messages={chatMessages} petId={petId} onChanged={() => void load()} />
          </section>
        )}

        {activePage === "botol" && (
          <>
        {/* Botol pesan berjangka (Slow-Burn Time Capsule) */}
        <section className="pixel-card p-4 sm:p-5 animate-fade-in-up" aria-label="Botol pesan berjangka">
          <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1.5">
            ★ BOTOL PESAN BERJANGKA ★
          </h3>
          <p className="font-pixel-body text-lg sm:text-xl leading-tight text-[#8A6F80] mb-4">
            Tulis pelan-pelan, kunci botolnya, lalu biar waktu yang bekerja. Isinya baru
            terbuka sebagai kejutan hangat — tanpa ada yang perlu buru-buru ♥
          </p>

          {openedCapsule && (
            <div role="status" className="mb-4 border-[3px] border-[#FF5C97] bg-[#FFF0F6] shadow-[4px_4px_0_#FF5C97] px-4 py-3">
              <p className="font-pixel text-[8px] text-[#D94F7C] leading-relaxed mb-1.5">
                ♥ BOTOL DARI {openedCapsule.authorName ?? "DIA"} SUDAH TERBUKA ♥
              </p>
              <p className="font-pixel-body text-2xl leading-tight text-[#4A3B47] break-words">
                {openedCapsule.content}
              </p>
              {openedCapsule.songUrl && (
                <div className="mt-3 border-2 border-[#A183F5] bg-white px-3 py-2">
                  <p className="font-pixel-body text-lg leading-tight text-[#8A63EF]">
                    ♪ {openedCapsule.songTitle ?? "Lagunya"}
                    {openedCapsule.songArtist ? ` — ${openedCapsule.songArtist}` : ""} ikut
                    dibungkus bareng botol ini... dengerin pelan-pelan ya ♥
                  </p>
                  {openedYoutubeId ? (
                    <iframe
                      title={`Putar ${openedCapsule.songTitle ?? "lagu botol"}`}
                      src={`https://www.youtube.com/embed/${openedYoutubeId}`}
                      className="block w-full max-w-md aspect-video mt-1.5 border-2 border-[#4A3B47]"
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
                TUTUP PELAN-PELAN
              </button>
            </div>
          )}

          <ul className="space-y-2 mb-4">
            {capsules.length === 0 && (
              <li className="font-pixel-body text-xl text-[#B08CA0] leading-tight">
                Belum ada botol di rak... tulis yang pertama ya ♥
              </li>
            )}
            {capsules.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 border-2 border-[#4A3B47] bg-[#FFF3EC] shadow-[3px_3px_0_#4A3B47] px-3 py-2"
              >
                <span className="flex flex-col items-center flex-none" aria-hidden>
                  <span className="block w-[6px] h-[6px] bg-[#7FB3D5] border border-[#4A3B47]" />
                  <span
                    className={`flex items-center justify-center w-4 h-6 border-2 border-[#4A3B47] ${
                      c.locked ? "bg-[#AED6F1]/85 capsule-shine" : "bg-[#FFC9DE]"
                    }`}
                  >
                    {!c.locked && <span className="font-pixel text-[#D94F7C] text-[8px] leading-none">♥</span>}
                  </span>
                </span>
                <span className="flex-1 min-w-0">
                  <span className="font-pixel-body block text-xl leading-tight text-[#4A3B47] truncate">
                    Botol dari {c.authorName ?? "dia"}
                    {c.locked ? " — masih terkunci" : " — sudah terbuka ♥"}
                  </span>
                  <span className="font-pixel-body block text-base leading-none text-[#8A6F80]">
                    {c.locked
                      ? `Terbuka ${c.daysRemaining} hari lagi... pelan-pelan aja ya`
                      : c.openedAt
                        ? "Sudah pernah dibuka ♥"
                        : "Menunggu dibuka... pelan-pelan aja ya"}
                  </span>
                  {!c.locked && c.songTitle && (
                    <span className="font-pixel-body block text-base leading-none text-[#8A63EF] mt-0.5">
                      ♪ {c.songTitle}
                      {c.songArtist ? ` — ${c.songArtist}` : ""} ikut di dalamnya ♥
                    </span>
                  )}
                </span>
                {c.locked ? (
                  <span className="font-pixel text-[8px] text-[#8A6F80] flex-none">TERKUNCI</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void openCapsule(c.id)}
                    className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed flex-none"
                  >
                    BUKA ♥
                  </button>
                )}
              </li>
            ))}
          </ul>

          <label className="font-pixel block text-[9px] text-[#8A6F80] mb-2">
            ♥ TULIS BOTOL BUAT DIA
          </label>
          <textarea
            value={capsuleContent}
            onChange={(e) => setCapsuleContent(e.target.value)}
            className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-tight resize-none"
            rows={3}
            maxLength={CAPSULE_MAX_LENGTH}
            placeholder="Pelan-pelan aja... tulis apa pun yang ingin dia baca nanti ♥"
          />
          <p className="font-pixel-body text-base leading-none text-[#B08CA0] text-right mt-1">
            {capsuleContent.length}/{CAPSULE_MAX_LENGTH}
          </p>
          <div className="mt-2">
            <p className="font-pixel block text-[8px] text-[#8A6F80] mb-1.5">
              ♪ BUNGKUS DENGAN LAGU? (OPSIONAL)
            </p>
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
                  style={{ borderColor: capsuleSongSource === s.key ? "#FF5C97" : "#4A3B47" }}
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
                  <option value="">Tanpa lagu — botolnya aja ♥</option>
                  {musicTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      ♪ {t.title}
                      {t.artist ? ` — ${t.artist}` : ""}
                    </option>
                  ))}
                </select>
                <p className="font-pixel-body text-base leading-tight text-[#B08CA0] mt-1">
                  {musicTracks.length === 0
                    ? "Belum ada lagu di database admin — botolnya tetap bisa jalan kok ♥"
                    : "Lagunya baru ikut terdengar saat botolnya dibuka nanti... pas momennya ♥"}
                </p>
              </>
            )}

            {capsuleSongSource === "file" && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="pixel-btn bg-[#FF8F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed cursor-pointer">
                    ♪ PILIH FILE LAGU
                    <input
                      ref={capsuleFileRef}
                      type="file"
                      accept="audio/*,.mp3,.m4a,.ogg,.wav,.webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        setCapsuleFileLabel(f ? f.name : "Belum ada file dipilih");
                      }}
                    />
                  </label>
                  <span className="font-pixel-body text-lg leading-none text-[#8A6F80] truncate max-w-[240px]">
                    {capsuleFileLabel}
                  </span>
                </div>
                <p className="font-pixel-body text-base leading-tight text-[#B08CA0] mt-1">
                  File lagunya ikut dibungkus ke botol (maks 15MB) dan baru terdengar
                  pas botolnya dibuka nanti ♥
                </p>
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
                    placeholder="Cari lagu di YouTube Music... mis: lagu sore"
                    className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
                    maxLength={100}
                  />
                  <button
                    type="button"
                    disabled={ytBusy || !ytQuery.trim()}
                    onClick={() => void searchYoutube()}
                    className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 flex-none disabled:opacity-60"
                  >
                    {ytBusy ? "..." : "CARI ▶"}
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
                                : "border-[#4A3B47] bg-[#FFF3EC] shadow-[2px_2px_0_#4A3B47]"
                            }`}
                          >
                            {r.thumbnail ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={r.thumbnail}
                                alt=""
                                className="w-16 h-10 object-cover border border-[#4A3B47] flex-none"
                              />
                            ) : (
                              <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                            )}
                            <span className="flex-1 min-w-0">
                              <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">
                                {r.title}
                              </span>
                              <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                                {r.channelTitle ?? "YouTube Music"}
                              </span>
                            </span>
                            {selected && <span className="font-pixel text-[#FF5C97] text-[8px] flex-none">♥ DIPILIH</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {ytSelected && (
                  <p className="font-pixel-body text-base leading-tight text-[#8A63EF] mt-1.5">
                    ♪ Terpilih: {ytSelected.title}
                    {ytSelected.channelTitle ? ` — ${ytSelected.channelTitle}` : ""} — lagunya
                    ikut dibungkus dan baru diputar pas botolnya dibuka ♥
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
                style={{ borderColor: capsuleDuration === d ? "#FF5C97" : "#4A3B47" }}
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
              {capsuleBusy ? "..." : "SIMPAN KE BOTOL ♥"}
            </button>
          </div>
          <p className="font-pixel-body text-base sm:text-lg leading-tight text-[#B08CA0] mt-2">
            Botolnya nunggu di rak ruangan sampai waktunya tiba — nggak ada notifikasi yang mendesak ♥
          </p>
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

        {/* Shortcut chat di Panggung: tombol melayang + popup kirim pesan */}
        {activePage === "panggung" && (
          <button
            type="button"
            onClick={() => setChatPopupOpen(true)}
            aria-label="Buka chat buat pasangan"
            className="fixed bottom-5 right-4 z-40 pixel-btn bg-[#FF5C97] text-white font-pixel text-[10px] px-4 py-3 leading-relaxed shadow-[4px_4px_0_#4A3B47]"
          >
            💬 CHAT ♥
          </button>
        )}
        {chatPopupOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chat buat pasangan"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B2118]/60 p-3"
            onClick={(e) => {
              if (e.target === e.currentTarget) setChatPopupOpen(false);
            }}
          >
            <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto overscroll-contain pixel-panel p-4 sm:p-5 animate-fade-in-up">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-pixel text-[11px] sm:text-xs text-[#D94F7C] leading-relaxed">
                  💬 CATATAN BUAT DIA
                </h2>
                <button
                  type="button"
                  onClick={() => setChatPopupOpen(false)}
                  aria-label="Tutup chat"
                  className="pixel-btn bg-white text-[#D94F7C] font-pixel text-[10px] px-2.5 py-1.5 leading-none flex-none"
                  style={{ borderColor: "#D94F7C" }}
                >
                  ✕ TUTUP
                </button>
              </div>
              {partnerStat && partnerWhoNow ? (
                <LoveNoteComposer
                  recipientWho={partnerWhoNow}
                  loveNote={loveNote}
                  onSendNote={sendLoveNote}
                  onSendVoice={sendVoice}
                />
              ) : (
                <p className="font-pixel-body text-lg text-[#8A6F80] leading-tight mb-3">
                  Belum ada pasangan yang gabung... ajak dia pakai kode undangan ya ♥
                </p>
              )}
              <h3 className="font-pixel text-[10px] text-[#D94F7C] leading-relaxed mb-2 mt-1">
                ✉ ARSIP CATATAN KALIAN
              </h3>
              <ChatHistory messages={chatMessages} petId={petId} onChanged={() => void load()} />
            </div>
          </div>
        )}

        {/* Floating celebration */}
        <CelebrationModal achievement={newlyUnlocked} onClose={() => setNewlyUnlocked(null)} />
      </div>
    </div>
  );
}
