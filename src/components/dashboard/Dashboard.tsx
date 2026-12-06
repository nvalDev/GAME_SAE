"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import StatusBar from "./StatusBar";
import ActionButtons, { type ActionType } from "./ActionButtons";
import type { ActivityLog, PartnerInfo } from "./PartnerPanel";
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
import CustomizePanel, { type CustomDraft } from "./CustomizePanel";
import CatSprite from "@/components/cats/CatSprite";
import { playCatSound, playCatSoundForAction } from "@/lib/sounds";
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
  error?: string;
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
    applySharedMusicState,
    musicOn,
    musicVolume,
    changeVolume,
    toggleMusic,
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

  const unlockedKeysRef = useRef<Set<string>>(new Set());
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
    try {
      const res = await fetch(`/api/pets/${petId}`);
      const data: PetApiResponse = await res.json();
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
      setError(null);
    } catch {
      setError("Koneksi gagal. Coba lagi.");
    }
  }, [petId]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 4000);
    return () => clearInterval(interval);
  }, [load]);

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
          try {
            const audio = new Audio("/assets/cat-mad.mp3");
            audio.volume = 0.55;
            void audio.play().catch(() => undefined);
          } catch {
            // abaikan
          }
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
        try {
          const audio = new Audio(sound);
          audio.volume = 0.5;
          void audio.play().catch(() => undefined);
        } catch {
          // abaikan
        }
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
      try {
        const audio = new Audio("/assets/cat-mad.mp3");
        audio.volume = 0.55;
        audio.play().catch(() => undefined);
      } catch {
        // abaikan
      }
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
  const meTimeByWho: Partial<Record<CatWho, { active: boolean; note: string | null }>> = {
    sae: { active: saeStat?.isMeTimeMode ?? false, note: saeStat?.meTimeNote ?? null },
    daniel: {
      active: danielStat?.isMeTimeMode ?? false,
      note: danielStat?.meTimeNote ?? null,
    },
  };
  const myMeTime = currentStat?.isMeTimeMode ?? false;
  const myMeTimeNote = currentStat?.meTimeNote ?? METIME_NOTES[0];
  const isOnlineStat = (s: PlayerStat | null) =>
    s ? Date.now() - new Date(s.lastSeenAt).getTime() < 45_000 : true;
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

        {/* Panggung utama — semua tampilan kucing ada di atas sini */}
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
          parallelPlay={parallelPlay}
          meTimeByWho={meTimeByWho}
          capsules={capsules}
          onCapsuleClick={(id) => void openCapsule(id)}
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
                  onChange={(e) => setMeTimeCustom(e.target.value)}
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
          {error && (
            <div role="alert" className="pixel-error font-pixel-body px-4 py-2.5 text-xl leading-tight">
              ⚠ {error}
            </div>
          )}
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
        </PetStage>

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

        {/* Affinity dua kucing: Teman -> Temen Baik -> Jadian -> True Love -> Soulmate */}
        <RelationshipPanel relationship={relationship} />

        {/* Progress masing-masing: SAE vs Daniel */}
        <PlayerProgress
          playerStats={playerStats}
          mood={mood}
          sleeping={pet.sleeping}
          loveNote={loveNote}
          onSendNote={sendLoveNote}
          onSendVoice={sendVoice}
          quotaResetAt={quotaResetAt}
        />

        {/* Arsip chat berdua untuk kedua pengguna */}
        <ChatHistory messages={chatMessages} petId={petId} onChanged={() => void load()} />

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
                    <audio controls preload="metadata" src={openedCapsule.songUrl} className="block w-64 max-w-full mt-1.5" />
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

        {/* Progress bersama + achievement + log aktivitas */}
        <div className="grid lg:grid-cols-2 gap-6 items-stretch">
          <div className="space-y-5">
            <ProgressTracker daysTogether={daysTogether} />
            <AchievementGallery achievements={achievements} />
          </div>
          <ActivityLogComponent logs={logs} />
        </div>

        {/* Floating celebration */}
        <CelebrationModal achievement={newlyUnlocked} onClose={() => setNewlyUnlocked(null)} />
      </div>
    </div>
  );
}
