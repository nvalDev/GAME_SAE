"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import CatSprite from "@/components/cats/CatSprite";
import ParentPhoto from "@/components/cats/ParentPhoto";
import ChatBubble from "@/components/cats/ChatBubble";
import {
  CAT_EXPRESSION_LABEL,
  expressionForCat,
  type CatWho,
} from "@/lib/catSprites";
import { EMOTION_META, isNoteEmotion, spriteForEmotion } from "@/lib/emotions";
import { DANIEL_TO_SAE_LINES, SAE_TO_DANIEL_LINES, pickLine } from "@/lib/loveLines";
import { playOneShot } from "@/lib/sounds";

// Nada bubble: lucu & no-pressure (untuk SAE yang avoidant) — ajakan
// lembut, tidak menuntut. SAE: malu-malu manis. Daniel: tsundere lembut.
const ACTION_BUBBLE: Record<string, (who: CatWho) => string> = {
  PET: (who) =>
    who === "sae" ? "Ehe... digelus pelan-pelan ♥" : "Purr... enak. Pelan-pelan aja ya ♥",
  FEED: () => "Nyam nyam... pelan-pelan ya ◆",
  PLAY: () => "Ayo main pelan-pelan ★",
  CLEAN: (who) => (who === "sae" ? "Segar... makasih ya ●" : "Basah... hmph. Makasih sih. ●"),
  SLEEP: () => "Ngantuk... bobok dulu ya ☾",
  WAKE: (who) => (who === "sae" ? "Selamat pagi... ehe ☀" : "Selamat pagi. Hmph... ☀"),
};

type Bubble = { kind: "note" | "action" | "mood"; text: string };

/** Jenis animasi idle sesaat yang dipicu timer acak di panggung. */
const IDLE_KINDS = ["stretch", "hop", "look", "groom"] as const;
type IdleKind = (typeof IDLE_KINDS)[number];

/** Botol pesan berjangka versi mini untuk rak di scene (isi hanya ada bila sudah terbuka). */
export interface StageCapsule {
  id: string;
  locked: boolean;
  daysRemaining: number;
  content: string | null;
  authorName: string | null;
}

/** Bubble kucing penerima micro-gesture dari pasangan. */
const GESTURE_BUBBLE: Record<string, (who: CatWho) => string> = {
  TITIP_SNACK: (who) =>
    who === "sae" ? "Nyam... titipan snack dari jauh ♥" : "Snack? Hmph... makasih ya ♥",
  SELIMUTIN: () =>
    "Hangat... makasih ya ♥",
  HEADPAT_JARAK_JAUH: (who) =>
    who === "sae" ? "Ehe... headpat jarak jauh ♥" : "Purr... pelan-pelan ya ♥",
  KIRIM_LAGU: () => "♪ lagunya nyangkut di ruangan ♥",
};

/** Balasan lucu bergilir saat kucing pasangan disentuh (tidak bisa dielus dari sini). */
const DENIED_LINES: Record<CatWho, string[]> = {
  sae: [
    "Ehe... itu kucing SAE. Elus punyamu aja ya, pelan-pelan ♥",
    "Kucing SAE lagi santai... elus punyamu dulu ya ♥",
    "Psst... dia lagi me-time. Punyamu di sebelah sana ♥",
  ],
  daniel: [
    "Hmph... itu kucing Daniel. Punyamu di sebelah sana ♥",
    "Jangan dicubit... ehe, punyamu di sana ♥",
    "Dia lagi santai. Elus punyamu dulu ya ♥",
  ],
};

/** Komentar otomatis anak-anak saat stat menyentuh batas rendah (<25) atau penuh (100). */
const STAT_BUBBLE: Record<
  string,
  { low: (who: CatWho) => string; full: (who: CatWho) => string }
> = {
  hunger: {
    low: (who) =>
      who === "sae" ? "Laper... makan yuk, pelan-pelan aja ◆" : "Laper. Makan ya... pelan-pelan. ◆",
    full: (who) => (who === "sae" ? "Kenyang banget... ehe ♥" : "Kenyang. Puas. Makasih ya. ◆"),
  },
  happiness: {
    low: (who) =>
      who === "sae" ? "Huhu... temani aku pelan-pelan ya ♥" : "Hmph... temani aku sebentar? ♥",
    full: (who) => (who === "sae" ? "Bahagiaaa! ♥♥" : "Hari terbaik! ★ ...makasih ya"),
  },
  energy: {
    low: (who) => (who === "sae" ? "Ngantuk... bobok dulu ya ☾" : "Capek... bobok dulu ya ☾"),
    full: (who) =>
      who === "sae" ? "Energi penuh! Ehe ★" : "Siap main lagi! Pelan-pelan aja ya ★",
  },
  cleanliness: {
    low: (who) =>
      who === "sae" ? "Bau... mandiin aku pelan-pelan ya ●" : "Bau. Mandiin... pelan-pelan ya. ●",
    full: (who) => (who === "sae" ? "Wangi & segar... ehe ●" : "Bersih. Akhirnya. Makasih ya. ●"),
  },
};

function playLocalSound(src: string) {
  // Lewat pintu koordinasi yang sama agar musik latar lanjut lagi
  // otomatis setelah bunyi ini selesai (termasuk pesan suara di bubble).
  playOneShot(src, 0.55);
}

/** Waktu relatif ringkas untuk pill status di foto profil ("3 mnt lalu"). */
function formatLastSeen(iso: string | Date | null | undefined): string {
  if (!iso) return "belum terlihat";
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "baru saja";
  const sec = Math.floor(diffMs / 1000);
  if (sec < 45) return "baru saja";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} mnt lalu`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} jam lalu`;
  const day = Math.floor(hour / 24);
  if (day === 1) return "kemarin";
  return `${day} hari lalu`;
}

interface HeartParticle {
  id: number;
  x: number;
  y: number;
  glyph: string;
  color: string;
}

interface Gesture {
  pointerId: number;
  lastX: number;
  lastY: number;
  dist: number;
  rubbed: boolean;
  /** Sentuhan di area kepala (boop) — mainan lokal, tidak tercatat PET. */
  booped: boolean;
}

/**
 * Panggung utama — konsep "2 anak kita":
 * kucing SAE (di-mirror menghadap tengah) & kucing Daniel duduk
 * berdampingan di padang rumput pixel, foto kedua orang tuanya
 * dipajang di chip frame pixel di kedua pojok atas scene.
 *
 * INTERAKSI PNG (hanya kucing milik pengguna yang sedang login):
 *  - Elus: tekan & geser mouse/jari di atas kucingmu -> hati beterbangan
 *    mengikuti pointer + suara purr; dilepas = tercatat sebagai PET.
 *  - Pencet/tap: kucing "gepeng" sesaat + suara sentuh; dilepas = PET.
 *  - Kucing pasangan TIDAK bisa diinteraksi (hanya bubble penjelas).
 *  - Aksi rawat (tidur/makan/dll): efeknya hanya untuk kucing pelakunya.
 *
 * Bubble chat di atas kepala tiap anak, prioritas:
 *  1. Love-note dari pengirimnya (bisa ditutup ✕)
 *  2. Penolakan klik kucing pasangan
 *  3. Aksi terakhir oleh orang itu (hanya yang masih segar)
 *  4. Stat menyentuh batas (rendah <25 / penuh 100)
 */
export default function PetStage({
  nickname,
  stageLabel,
  level,
  daysTogether,
  mood,
  sleeping,
  hunger,
  status,
  action,
  actionBubbleText,
  actionReaction,
  bgTheme,
  currentWho,
  sleeperWho,
  lastLogWho,
  lastLogAction,
  lastLogAt,
  loveNoteText,
  loveNoteSenderWho,
  loveNoteAt,
  noteEmotion,
  noteAudioUrl,
  saeCatName,
  danielCatName,
  saeCatPurpose,
  danielCatPurpose,
  saeOnline,
  danielOnline,
  partnerWho,
  partnerOnline,
  partnerLastSeenAt,
  selfLastSeenAt,
  partnerJustOnline,
  parallelPlay,
  meTimeByWho,
  capsules,
  onCapsuleClick,
  gestureWho,
  gestureAction,
  onCanvasAction,
  children,
}: {
  nickname?: string | null;
  stageLabel: string;
  level: number;
  daysTogether: number;
  mood: string;
  sleeping: boolean;
  hunger: number;
  status?: { hunger: number; happiness: number; energy: number; cleanliness: number };
  action: string;
  /** Bubble khusus saat aksi terakhir berlebihan (sebal/kesal dari server). */
  actionBubbleText?: string | null;
  /** Level reaksi aksi terakhir: nyaman | bosan | sebal | kesal. */
  actionReaction?: string | null;
  bgTheme?: string;
  currentWho: CatWho | null;
  sleeperWho?: CatWho | null;
  lastLogWho: CatWho | null;
  lastLogAction?: string | null;
  lastLogAt?: string | Date | null;
  loveNoteText?: string | null;
  loveNoteSenderWho?: CatWho | null;
  loveNoteAt?: string | Date | null;
  noteEmotion?: string | null;
  noteAudioUrl?: string | null;
  saeCatName?: string | null;
  danielCatName?: string | null;
  saeCatPurpose?: string | null;
  danielCatPurpose?: string | null;
  saeOnline?: boolean;
  danielOnline?: boolean;
  /** Identitas pasangan yang sedang login di device lain (+ statusnya
   *  untuk pill di foto profil & peringatan "baru online" di atas). */
  partnerWho?: CatWho | null;
  partnerOnline?: boolean;
  partnerLastSeenAt?: string | null;
  /** Terakhir terlihat diri sendiri (untuk pill status foto sendiri). */
  selfLastSeenAt?: string | null;
  /** Pasangan baru saja bertransisi offline → online (banner sesaat). */
  partnerJustOnline?: boolean;
  /** Kedua pemain aktif <10 menit terakhir (silent presence). */
  parallelPlay?: boolean;
  /** Mode me-time per kucing (cat box). */
  meTimeByWho?: Partial<Record<CatWho, { active: boolean; note: string | null }>>;
  /** Botol pesan untuk rak di scene. */
  capsules?: StageCapsule[];
  onCapsuleClick?: (capsuleId: string) => void;
  /** Micro-gesture terakhir: kucing penerima & jenisnya. */
  gestureWho?: CatWho | null;
  gestureAction?: string | null;
  onCanvasAction: (action: string, opts?: { silent?: boolean }) => void;
  children?: ReactNode;
}) {
  const [dismissedNoteKey, setDismissedNoteKey] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const noteKey = loveNoteAt ? `${loveNoteAt}:${loveNoteText}` : (loveNoteText ?? "");

  const [pressed, setPressed] = useState(false);
  const [rubbing, setRubbing] = useState(false);
  const [hearts, setHearts] = useState<HeartParticle[]>([]);
  const [denied, setDenied] = useState<{ who: CatWho; text: string; until: number } | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  // Animasi idle sesaat (stretch/hop/look/groom), sapa-sapaan idle antar-kucing,
  // bubble lokal (boop/zoomies/panggilan nama), dan zoomies double-tap.
  const [idleAnim, setIdleAnim] = useState<{ who: CatWho; kind: IdleKind; until: number } | null>(null);
  const [idleChat, setIdleChat] = useState<{ who: CatWho; text: string; until: number } | null>(null);
  const [localBubble, setLocalBubble] = useState<{ who: CatWho; text: string; until: number } | null>(null);
  const [zoomies, setZoomies] = useState<{ who: CatWho; until: number } | null>(null);
  const deniedCountRef = useRef(0);
  const lastBoopRef = useRef(0);

  // Aksi dari log hanya dipakai bila masih segar (< 20 detik),
  // supaya ekspresi/bubble tidak "basi" berjam-jam.
  const lastLogRecent = lastLogAt
    ? Date.now() - new Date(lastLogAt).getTime() < 20_000
    : false;

  const transientFor = (who: CatWho) =>
    currentWho === who && action && action !== "IDLE" ? action : undefined;
  const loggedFor = (who: CatWho) => {
    if (!lastLogRecent || lastLogWho !== who) return undefined;
    // LOVE_NOTE bukan aksi rawat — emosinyalah yang mengatur ekspresi (di bawah).
    if (!lastLogAction || lastLogAction === "LOVE_NOTE") return undefined;
    return lastLogAction;
  };

  // Tidur hanya berlaku untuk kucing yang ditidurkan pemiliknya.
  const sleepingFor = (who: CatWho) =>
    sleeping && (sleeperWho ? sleeperWho === who : who === currentWho);

  const offlineFor = (who: CatWho) =>
    who === "sae" ? saeOnline === false : danielOnline === false;

  const awakeCats = (): CatWho[] =>
    (["sae", "daniel"] as CatWho[]).filter((w) => !sleepingFor(w) && !offlineFor(w));

  // Animasi idle sesaat acak tiap beberapa detik (stretch/hop/look/groom)
  // supaya panggung terasa hidup walau tidak disentuh.
  useEffect(() => {
    const pick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const candidates = awakeCats();
      if (candidates.length === 0) return;
      const who = candidates[Math.floor(Math.random() * candidates.length)];
      const kind = IDLE_KINDS[Math.floor(Math.random() * IDLE_KINDS.length)];
      setIdleAnim({ who, kind, until: Date.now() + 1200 });
    };
    const first = window.setTimeout(pick, 2500);
    const t = window.setInterval(pick, 4500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleeping, sleeperWho, currentWho, saeOnline, danielOnline]);

  // Sapa-sapaan idle antar-kucing: kebanyakan Daniel yang titip kata manis
  // buat SAE (no-pressure), kadang SAE membalas malu-malu. Hanya muncul
  // bila tidak ada bubble yang lebih penting (prioritas di bubbleFor).
  useEffect(() => {
    const speak = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (awakeCats().length < 2) return;
      const danielSays = Math.random() < 0.65;
      const who: CatWho = danielSays ? "daniel" : "sae";
      const bank = danielSays ? DANIEL_TO_SAE_LINES : SAE_TO_DANIEL_LINES;
      setIdleChat((prev) => ({
        who,
        text: pickLine(bank, prev?.text ?? null),
        until: Date.now() + 6500,
      }));
      // Sting momen (kadang-kadang saja supaya tidak berisik):
      // Daniel gombal -> cihuy, SAE malu-malu -> mwehehe.
      if (Math.random() < 0.35) {
        playLocalSound(danielSays ? "/assets/cihuy.mp3" : "/assets/mwehehe.mp3");
      }
    };
    const first = window.setTimeout(speak, 7000);
    const t = window.setInterval(speak, 11000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleeping, sleeperWho, currentWho, saeOnline, danielOnline]);

  /** Bubble lokal sesaat (boop / zoomies / panggilan nama) dengan auto-expire. */
  const showLocalBubble = (who: CatWho, text: string, ms = 1800) => {
    const until = Date.now() + ms;
    setLocalBubble({ who, text, until });
    window.setTimeout(() => {
      setLocalBubble((cur) => (cur && cur.until <= Date.now() ? null : cur));
    }, ms + 100);
  };

  /** Sentuh kucing pasangan / papan namanya: bubble bergilir + kucingnya hop kecil. */
  const deniedTap = (who: CatWho) => {
    const lines = DENIED_LINES[who];
    const text = lines[deniedCountRef.current % lines.length];
    deniedCountRef.current += 1;
    const until = Date.now() + 2200;
    setDenied({ who, text, until });
    setIdleAnim({ who, kind: "hop", until: Date.now() + 1000 });
    window.setTimeout(() => {
      setDenied((cur) => (cur && cur.until <= Date.now() ? null : cur));
    }, 2300);
  };

  const expressionFor = (who: CatWho) => {
    if (sleepingFor(who)) return "tidur";
    // Default saat pemilik OFFLINE: kucingnya tidur.
    if (offlineFor(who)) return "tidur";
    // Penerima micro-gesture: reaksi lembut sesuai jenis gesturnya.
    if (gestureWho === who && gestureAction) {
      if (gestureAction === "SELIMUTIN") return "tidur";
      if (gestureAction === "HEADPAT_JARAK_JAUH")
        return who === "sae" ? "blush" : "senang";
      if (gestureAction === "TITIP_SNACK" || gestureAction === "KIRIM_LAGU") return "senang";
    }
    const act =
      (who === currentWho && rubbing ? "PET" : undefined) ??
      transientFor(who) ??
      loggedFor(who);
    if (act) {
      // Aksi berlebihan: ekspresi ikut sebal/kesal, bukan tetap senang.
      if (who === currentWho && actionReaction === "kesal") return "sedih";
      if (who === currentWho && actionReaction === "sebal") return "blush";
      return expressionForCat(who, { mood, sleeping: false, hunger, action: act });
    }
    // Emosi dari love-note terakhir pengirim SELALU menentukan ekspresi
    // kucingnya (sedih -> sedih, capek -> tidur, malu -> blush/malu, senang -> senang),
    // kecuali saat sedang tidur atau ada aksi rawat yang sedang berlangsung.
    if (who === loveNoteSenderWho && isNoteEmotion(noteEmotion)) {
      return spriteForEmotion(who, noteEmotion);
    }
    return expressionForCat(who, { mood, sleeping: false, hunger });
  };

  const bubbleFor = (who: CatWho): Bubble | null => {
    if (
      loveNoteText &&
      loveNoteSenderWho === who &&
      dismissedNoteKey !== noteKey
    ) {
      const glyph = isNoteEmotion(noteEmotion) ? EMOTION_META[noteEmotion].glyph : "♥";
      return { kind: "note", text: `${glyph} ${loveNoteText}` };
    }
    // Di layar kecil hanya SATU bubble yang tampil agar tidak saling menutup:
    // bila ada love-note dari kucing lain, bubble kucing ini disembunyikan.
    if (isMobile && loveNoteText && loveNoteSenderWho && loveNoteSenderWho !== who) {
      return null;
    }
    if (denied && denied.who === who && Date.now() < denied.until) {
      return { kind: "mood", text: denied.text };
    }
    // Bubble lokal: boop hidung, zoomies double-tap, panggilan nama.
    if (localBubble && localBubble.who === who && Date.now() < localBubble.until) {
      return { kind: "mood", text: localBubble.text };
    }
    // Micro-gesture dari pasangan: tampil di kucing penerima walau di mobile
    // (pengirim sedang menonton reaksinya — hanya sesaat).
    if (
      gestureWho === who &&
      gestureAction &&
      GESTURE_BUBBLE[gestureAction]
    ) {
      return { kind: "action", text: GESTURE_BUBBLE[gestureAction](who) };
    }
    if (who === currentWho && rubbing) {
      return { kind: "action", text: ACTION_BUBBLE.PET(who) };
    }
    // Mobile: bubble aksi/stat hanya dari kucing pengguna sendiri.
    if (isMobile && who !== currentWho) return null;
    const act = transientFor(who) ?? loggedFor(who);
    if (act && ACTION_BUBBLE[act]) {
      // Aksi berlebihan (sebal/kesal) memakai kalimat reaksi kucing dari server.
      if (
        who === currentWho &&
        actionBubbleText &&
        (actionReaction === "sebal" || actionReaction === "kesal")
      ) {
        return { kind: "action", text: actionBubbleText };
      }
      return { kind: "action", text: ACTION_BUBBLE[act](who) };
    }
    // Bubble mood otomatis: kesepian ditinggal & kekenyangan didahulukan —
    // kucing juga sedih kalau dibiarkan terus, bukan cuma saat stat rendah.
    if (!sleepingFor(who) && !offlineFor(who)) {
      if (mood === "lonely") {
        return {
          kind: "mood",
          text:
            who === "sae"
              ? "Kangen... temani aku pelan-pelan ya ♥"
              : "Kangen sih... tapi nggak marah kok. Temani sebentar ya ♥",
        };
      }
      if (mood === "overfull") {
        return { kind: "mood", text: "Kenyang banget... istirahat dulu ya ◆" };
      }
    }
    // Bubble stat otomatis: rendah (<25) paling mendesak dulu, lalu penuh (100).
    // Kucing yang sedang tidur tidak diajak komentar.
    if (!sleepingFor(who) && !offlineFor(who) && status) {
      const entries = (
        ["hunger", "happiness", "energy", "cleanliness"] as const
      ).map((key) => ({ key, value: status[key] }));
      const low = entries
        .filter((e) => e.value < 25)
        .sort((a, b) => a.value - b.value)[0];
      const full = entries.find((e) => e.value >= 100);
      const pick = low ?? full;
      if (pick) {
        return {
          kind: "mood",
          text: STAT_BUBBLE[pick.key][low ? "low" : "full"](who),
        };
      }
    }
    // Me-time: kucing lagi santai di kardus — tampilkan status ringannya.
    if (meTimeByWho?.[who]?.active && !sleepingFor(who) && !offlineFor(who)) {
      const note = meTimeByWho[who]?.note;
      return {
        kind: "mood",
        text: note ? `Me-time... ${note} ♥` : "Me-time... santai dulu ya ♥",
      };
    }
    // Sapaan idle antar-kucing: prioritas paling rendah, hanya bila panggung
    // sedang tidak ada bubble lain untuk kucing ini.
    if (
      idleChat &&
      idleChat.who === who &&
      Date.now() < idleChat.until &&
      !sleepingFor(who) &&
      !offlineFor(who)
    ) {
      return { kind: "mood", text: idleChat.text };
    }
    return null;
  };

  const spawnHeart = (el: HTMLDivElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const id = Date.now() + Math.random();
    const particle: HeartParticle = {
      id,
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
      glyph: Math.random() > 0.35 ? "♥" : "★",
      color: Math.random() > 0.5 ? "#FF5C97" : "#FF8F5E",
    };
    setHearts((prev) => [...prev.slice(-11), particle]);
    setTimeout(() => {
      setHearts((prev) => prev.filter((p) => p.id !== id));
    }, 950);
  };

  const handleCatPointerDown = (
    who: CatWho
  ) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (who !== currentWho) {
      // Kucing pasangan: tidak bisa dielus dari sini — beri tahu baik-baik
      // (kalimat bergilir + kucingnya hop kecil).
      deniedTap(who);
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // abaikan
    }
    // Boop: sentuhan di sepertiga atas sprite (area kepala/hidung).
    const rect = e.currentTarget.getBoundingClientRect();
    const ratioY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 1;
    const booped = ratioY < 0.38;
    gestureRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      dist: 0,
      rubbed: false,
      booped,
    };
    setPressed(true);
    if (booped) {
      playLocalSound("/assets/cat-meow.mp3");
      const now = Date.now();
      if (now - lastBoopRef.current < 450) {
        // Double-tap hidung: zoomies! lari-lari kecil penuh semangat.
        lastBoopRef.current = 0;
        const until = now + 1200;
        setZoomies({ who, until });
        window.setTimeout(() => {
          setZoomies((cur) => (cur && cur.until <= Date.now() ? null : cur));
        }, 1300);
        showLocalBubble(
          who,
          who === "sae" ? "Ehehe... zoomies! ★" : "Zoomies!! Hmph... seru juga ★",
          1400
        );
        spawnHeart(e.currentTarget, e.clientX, e.clientY);
        spawnHeart(e.currentTarget, e.clientX + 8, e.clientY - 6);
      } else {
        lastBoopRef.current = now;
        showLocalBubble(who, who === "sae" ? "Ehe... boop! ♥" : "Boop! Hmph... ♥");
      }
    } else {
      playLocalSound("/assets/cat-touch.mp3");
    }
    spawnHeart(e.currentTarget, e.clientX, e.clientY);
  };

  const handleCatPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || e.pointerId !== g.pointerId) return;
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    g.dist += Math.hypot(dx, dy);
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    if (g.dist > 36 && !g.rubbed) {
      g.rubbed = true;
      setRubbing(true);
      playLocalSound("/assets/cat-purr.mp3");
    }
    if (g.dist > 24 && Math.random() < 0.65) {
      spawnHeart(e.currentTarget, e.clientX, e.clientY);
    }
  };

  const endGesture = (commitPet: boolean) => {
    const wasActive = gestureRef.current !== null;
    // Boop hidung adalah mainan lokal — tidak tercatat sebagai PET ke server.
    const wasBooped = gestureRef.current?.booped ?? false;
    gestureRef.current = null;
    setPressed(false);
    setRubbing(false);
    if (commitPet && wasActive && !wasBooped) {
      // Suara sudah dimainkan lokal (sentuh/purr) — minta server tanpa suara ganda.
      onCanvasAction("PET", { silent: true });
    }
  };

  const handleCatPointerUp = () => endGesture(true);
  const handleCatPointerCancel = () => endGesture(false);

  const theme = bgTheme ?? "day";
  const themeFilter =
    theme === "night"
      ? "brightness(0.62) saturate(1.1)"
      : theme === "sunset"
        ? "sepia(0.22) saturate(1.25) brightness(1.02)"
        : undefined;
  const themeOverlay =
    theme === "night" ? "bg-[#17122B]/35" : theme === "sunset" ? "bg-[#FF8F5E]/15" : "";

  // Foto orang tua sengaja di layer bawah (z-[5]): bubble chat di atas
  // kepala kucing berada di layer kucing (z-20) sehingga tidak tertutup foto.
  const renderPhotoChip = (who: CatWho, side: "left" | "right") => {
    const name = who === "sae" ? "SAE" : "DANIEL";
    const mine = who === currentWho;
    // Pill status hanya di foto pasangan: ONLINE sekarang / terakhir aktif.
    const isPartner = partnerWho ? who === partnerWho : !mine;
    const online =
      isPartner && typeof partnerOnline === "boolean"
        ? partnerOnline
        : who === "sae"
          ? saeOnline !== false
          : danielOnline !== false;
    const justArrived = isPartner && !!partnerJustOnline && online;
    return (
      <div
        key={`photo-${who}`}
        className={`absolute top-3 z-[5] w-14 sm:w-24 lg:w-28 ${
          side === "left" ? "left-3" : "right-3"
        }`}
      >
        <div
          role={mine ? "button" : undefined}
          tabIndex={mine ? 0 : undefined}
          title={
            mine
              ? `Elus ${name} lewat foto`
              : online
                ? `Foto ${name} — lagi online ♥`
                : `Foto ${name} — terakhir aktif ${formatLastSeen(partnerLastSeenAt)}`
          }
          aria-label={mine ? `Elus kucing ${name} lewat foto` : `Foto ${name}`}
          onClick={mine ? () => onCanvasAction("PET") : undefined}
          onKeyDown={
            mine
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onCanvasAction("PET");
                  }
                }
              : undefined
          }
          className={`relative border-[3px] bg-white ${
            justArrived
              ? "border-[#FF5C97] shadow-[4px_4px_0_#FF5C97]"
              : online
                ? "border-[#2BB87E] shadow-[4px_4px_0_#2BB87E]"
                : "border-[#4A3B47] shadow-[3px_3px_0_#B8AFA9]"
          } ${
            mine
              ? "cursor-pointer transition-transform duration-100 hover:-translate-y-1 active:translate-y-0.5"
              : "cursor-default"
          }`}
        >
          <ParentPhoto
            who={who}
            className="pixel-img block w-full aspect-square object-cover select-none"
          />
          {/* Dot kehadiran langsung di foto: hijau berdenyut = online */}
          <span
            aria-hidden
            title={online ? "Online" : "Offline"}
            className={`absolute top-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-2 border-[#4A3B47] ${
              online ? "bg-[#2BB87E] animate-pulse" : "bg-[#B8AFA9]"
            }`}
          />
          <p className="font-pixel text-center text-[7px] sm:text-[10px] leading-relaxed py-1 sm:py-1.5 text-[#4A3B47]">
            ★ {name} ★
          </p>
          <p
              role="status"
              className={`flex items-center justify-center gap-1 sm:gap-1.5 border-t-2 border-[#4A3B47] px-1 py-0.5 sm:py-1 font-pixel-body text-[11px] sm:text-sm leading-none ${
                online ? "bg-[#E2F8EE] text-[#14532d]" : "bg-[#F3EDE8] text-[#8A6F80]"
              }`}
            >
              <span
                aria-hidden
                className={`inline-block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full flex-none ${
                  online ? "bg-[#2BB87E] animate-pulse" : "bg-[#B8AFA9]"
                }`}
              />
              {online
                ? justArrived
                  ? "BARU ONLINE ♥"
                  : mine
                    ? "KAMU • ONLINE"
                    : "ONLINE"
                : formatLastSeen(mine ? selfLastSeenAt : partnerLastSeenAt)}
          </p>
        </div>
      </div>
    );
  };

  const renderCat = (who: CatWho, side: "left" | "right") => {
    const expr = expressionFor(who);
    const bub = bubbleFor(who);
    const name = who === "sae" ? "SAE" : "DANIEL";
    const mine = who === currentWho;
    const customName = who === "sae" ? saeCatName : danielCatName;
    const purpose = who === "sae" ? saeCatPurpose : danielCatPurpose;
    const plateName = (customName && customName.trim()) || `KUCING ${name}`;
    const spriteTitle =
      (mine
        ? `Elus & pencet ${plateName} — geser untuk mengelus ♥`
        : `${plateName} (punya pasanganmu)`) + (purpose ? ` — ${purpose}` : "");
    const playable =
      bub?.kind === "note" && !!noteAudioUrl && loveNoteSenderWho === who;
    // Animasi idle: zoomies (double-tap) > idle sesaat (timer) > bob/breathe loop.
    const zoomActive = zoomies && zoomies.who === who && Date.now() < zoomies.until;
    const idleActive =
      idleAnim && idleAnim.who === who && Date.now() < idleAnim.until ? idleAnim : null;
    const idleClass = zoomActive
      ? "anim-zoomies"
      : idleActive
        ? `anim-${idleActive.kind}`
        : sleepingFor(who) || offlineFor(who)
          ? "anim-breathe"
          : "anim-bob";
    const idleKey = zoomActive
      ? `zoom-${zoomies?.until ?? 0}`
      : idleActive
        ? `idle-${idleActive.kind}-${idleActive.until}`
        : "base";
    const callCat = () => {
      if (!mine) {
        deniedTap(who);
        return;
      }
      showLocalBubble(
        who,
        who === "sae" ? "Ehe... dipanggil ♥" : "Hmph... dipanggil? ...iya, halo ♥"
      );
      playLocalSound("/assets/cat-meow.mp3");
      setIdleAnim({ who, kind: "hop", until: Date.now() + 1000 });
    };
    return (
      <div
        key={who}
        className={`absolute bottom-[7%] z-20 w-[38%] sm:w-[28%] min-w-[104px] max-w-[300px] transition-transform duration-700 ease-in-out ${
          side === "left" ? "left-[3%] sm:left-[15%]" : "right-[3%] sm:right-[15%]"
        } ${parallelPlay ? (side === "left" ? "sm:translate-x-5" : "sm:-translate-x-5") : ""}`}
      >
        {bub && (
          <div
            // Mobile: bubble lebih kecil & digeser ke tengah (menjauhi foto
            // orang tua di pojok) supaya tidak tertutup/terpotong tepi scene.
            className={`absolute bottom-full mb-2 sm:mb-3 z-30 w-[min(168px,46vw)] sm:w-[min(235px,62vw)] ${
              side === "left" ? "left-[16%] sm:left-[4%]" : "right-[16%] sm:right-[4%]"
            } ${playable ? "cursor-pointer" : ""}`}
            title={playable ? "Putar pesan suara ♪" : undefined}
            onClick={playable ? () => playLocalSound(noteAudioUrl as string) : undefined}
          >
            <ChatBubble
              text={bub.text}
              variant={bub.kind}
              align={side}
              emotion={
                bub.kind === "note" && isNoteEmotion(noteEmotion)
                  ? noteEmotion
                  : undefined
              }
              onClose={
                bub.kind === "note" ? () => setDismissedNoteKey(noteKey) : undefined
              }
            />
          </div>
        )}
        <div
          role="button"
          tabIndex={0}
          title={spriteTitle}
          aria-label={
            mine
              ? `Elus dan pencet kucing ${name}`
              : `Kucing ${name}, milik pasanganmu`
          }
          onPointerDown={handleCatPointerDown(who)}
          onPointerMove={mine ? handleCatPointerMove : undefined}
          onPointerUp={mine ? handleCatPointerUp : undefined}
          onPointerCancel={mine ? handleCatPointerCancel : undefined}
          onKeyDown={(e) => {
            if (!mine) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onCanvasAction("PET");
            }
          }}
          className={`relative transition-transform duration-100 ${
            mine
              ? "cursor-grab active:cursor-grabbing touch-none select-none"
              : "cursor-default select-none"
          } ${
            mine && pressed
              ? "scale-x-105 scale-y-95"
              : mine
                ? "hover:-translate-y-1"
                : ""
          }`}
        >
          {/* Wrapper animasi idle terpisah dari div interaksi, supaya tidak
              bentrok dengan transform pencet/hover di div luar. */}
          <div key={idleKey} className={idleClass}>
            <CatSprite
              frameless
              flip={who === "sae"}
              who={who}
              expression={expr}
            />
          </div>
          {(sleepingFor(who) || offlineFor(who)) && (
            <span
              aria-hidden
              className="idle-zzz font-pixel absolute z-30 right-4 -top-2 text-[10px] text-[#8A63EF] pointer-events-none select-none"
            >
              Zzz
            </span>
          )}
          {/* Cat Box: kardus me-time — panel depan menutupi badan bawah sprite */}
          {meTimeByWho?.[who]?.active && (
            <>
              <span
                aria-hidden
                className="absolute z-20 left-[1%] top-[32%] w-[44%] h-[9%] bg-[#B97A4B] border-2 border-[#4A3B47] origin-left -rotate-[16deg] pointer-events-none"
              />
              <span
                aria-hidden
                className="absolute z-20 right-[1%] top-[32%] w-[44%] h-[9%] bg-[#B97A4B] border-2 border-[#4A3B47] origin-right rotate-[16deg] pointer-events-none"
              />
              <div
                aria-hidden
                className="absolute z-20 bottom-[3%] left-[3%] right-[3%] h-[32%] bg-[#C98A5A] border-[3px] border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] pointer-events-none flex flex-col items-center justify-center gap-1"
              >
                <span className="block w-[78%] h-[3px] bg-[#A96F43]" />
                <span className="font-pixel text-[#7C4A26] text-sm leading-none select-none">♥</span>
                <span className="block w-[78%] h-[3px] bg-[#A96F43]" />
              </div>
            </>
          )}
          {/* Overlay micro-gesture dari pasangan */}
          {gestureWho === who && gestureAction === "SELIMUTIN" && (
            <div
              aria-hidden
              className="anim-gesture-pop absolute z-30 bottom-[5%] left-[3%] right-[3%] h-[36%] bg-[#A183F5] border-[3px] border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] pointer-events-none flex flex-col items-center justify-center gap-1"
            >
              <span className="block w-[80%] h-[3px] bg-[#FFC9DE]" />
              <span className="font-pixel text-white text-sm leading-none select-none">♥</span>
              <span className="block w-[80%] h-[3px] bg-[#FFC9DE]" />
            </div>
          )}
          {gestureWho === who && gestureAction === "TITIP_SNACK" && (
            <span
              aria-hidden
              className="anim-gesture-pop font-pixel absolute z-30 top-[6%] bg-white border-2 border-[#FF8F5E] text-[#FF7043] text-sm px-1.5 py-0.5 shadow-[2px_2px_0_#4A3B47] pointer-events-none select-none"
              style={{ left: "calc(50% - 14px)" }}
            >
              ◆
            </span>
          )}
          {gestureWho === who && gestureAction === "HEADPAT_JARAK_JAUH" && (
            <span
              aria-hidden
              className="anim-gesture-pop font-pixel absolute z-30 top-[1%] text-[#FF5C97] text-xl pointer-events-none select-none"
              style={{ left: "calc(50% - 9px)" }}
            >
              ♥
            </span>
          )}
          {gestureWho === who && gestureAction === "KIRIM_LAGU" && (
            <>
              <span
                aria-hidden
                className="anim-gesture-pop font-pixel absolute z-30 top-[4%] left-[30%] text-[#8A63EF] text-base pointer-events-none select-none"
              >
                ♪
              </span>
              <span
                aria-hidden
                className="anim-gesture-pop font-pixel absolute z-30 top-[10%] left-[64%] text-[#FF5C97] text-xs pointer-events-none select-none"
                style={{ animationDelay: "0.35s" }}
              >
                ♪
              </span>
            </>
          )}
          {mine &&
            hearts.map((p) => (
              <span
                key={p.id}
                aria-hidden
                className="font-pixel float-heart absolute z-30 text-base pointer-events-none"
                style={{ left: `${p.x}%`, top: `${p.y}%`, color: p.color }}
              >
                {p.glyph}
              </span>
            ))}
        </div>
        <button
          type="button"
          onClick={callCat}
          title={mine ? `Panggil ${plateName} ♥` : `Pencet papan nama ${plateName}`}
          aria-label={mine ? `Panggil kucing ${name}` : `Kucing ${name}, milik pasanganmu`}
          className="font-pixel text-center text-[8px] sm:text-[9px] leading-relaxed bg-white/90 border-2 border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] px-2 py-1.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-2 break-words mx-auto block cursor-pointer active:translate-y-0.5"
        >
          {plateName.toUpperCase()} · {CAT_EXPRESSION_LABEL[expr]}
          {mine ? " · PUNYAMU ♥" : ""}
        </button>
        {meTimeByWho?.[who]?.active && (
          <p
            className="font-pixel-body text-center text-sm leading-tight text-[#8A63EF] bg-[#EDE9FF]/90 border-2 border-[#8A63EF] px-2 py-0.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-1 mx-auto"
            title={meTimeByWho[who]?.note ?? undefined}
          >
            ☾ {meTimeByWho[who]?.note ?? "Lagi me-time"} ♥
          </p>
        )}
        {purpose && (
          <p className="font-pixel-body text-center text-base leading-none bg-white/80 border-2 border-[#4A3B47] px-2 py-0.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-1 mx-auto">
            “{purpose}”
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="pixel-panel p-3 sm:p-5 animate-fade-in-up" aria-label="Panggung dua anak kucing">
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ★ PANGGUNG EMENG — 2 ANAK KITA ★
        </h2>
        <span className="font-pixel-body text-lg text-[#B08CA0] leading-none hidden sm:block">
          elus kucingmu pelan-pelan aja ya — kucing pasangan lagi santai menonton ♥
        </span>
      </div>

      {/* Scene: background padang rumput + foto orang tua + dua anak */}
      <div className="relative w-full overflow-hidden border-[3px] border-[#4A3B47] shadow-[inset_4px_4px_0_rgba(255,255,255,0.35)] h-[400px] sm:h-[500px] lg:h-[560px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/background.jpg"
          alt="Padang rumput pixel dengan langit biru dan awan"
          draggable={false}
          className="pixel-img absolute inset-0 w-full h-full object-cover select-none"
          style={{ objectPosition: "50% 62%", filter: themeFilter }}
        />
        {themeOverlay && (
          <div aria-hidden className={`absolute inset-0 pointer-events-none ${themeOverlay}`} />
        )}

        {/* Foto kedua orang tua di pojok atas */}
        {renderPhotoChip("sae", "left")}
        {renderPhotoChip("daniel", "right")}

        {/* Hati di antara kedua anak */}
        <span
          aria-hidden
          className={`font-pixel pixel-drift absolute z-10 left-1/2 top-[30%] -translate-x-1/2 text-xl pointer-events-none ${
            mood === "happy" && !sleeping ? "text-[#FF5C97]" : "text-[#A183F5]/70"
          }`}
        >
          ♥
        </span>
        <span
          aria-hidden
          className="font-pixel pixel-drift absolute z-10 left-[44%] top-[22%] text-[#FF8F5E] text-xs pointer-events-none"
          style={{ animationDelay: "0.9s" }}
        >
          ★
        </span>

        {/* Partikel ambien melayang pelan di seluruh panggung */}
        {[
          { glyph: "♥", left: "20%", top: "42%", color: "#FF5C97", delay: "0s", dur: "4.2s" },
          { glyph: "★", left: "36%", top: "20%", color: "#F6A85C", delay: "1.1s", dur: "5s" },
          { glyph: "♥", left: "57%", top: "30%", color: "#A183F5", delay: "0.6s", dur: "4.6s" },
          { glyph: "●", left: "70%", top: "46%", color: "#54D199", delay: "1.8s", dur: "5.4s" },
          { glyph: "★", left: "47%", top: "52%", color: "#FF8F5E", delay: "2.4s", dur: "4.8s" },
        ].map((p, i) => (
          <span
            key={i}
            aria-hidden
            className="idle-float font-pixel absolute z-10 text-[10px] sm:text-xs pointer-events-none select-none"
            style={{
              left: p.left,
              top: p.top,
              color: p.color,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          >
            {p.glyph}
          </span>
        ))}

        {/* Dua anak: SAE (mirror, menghadap Daniel) & Daniel */}
        {renderCat("sae", "left")}
        {renderCat("daniel", "right")}

        {/* Peringatan pasangan BARU ONLINE — tepat di atas panggung,
            di antara kedua foto profil. Menggantikan pill parallel play
            sesaat, lalu pill itu muncul lagi setelahnya. */}
        {partnerJustOnline && partnerOnline && (
          <p
            role="status"
            aria-live="polite"
            className="font-pixel-body absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#E2F8EE] border-2 border-[#2BB87E] shadow-[3px_3px_0_#2BB87E] px-2.5 py-1.5 text-sm sm:text-base text-[#14532d] leading-tight text-center pointer-events-none animate-fade-in-up max-w-[78vw]"
          >
            ♥{" "}
            {partnerWho === "sae"
              ? "SAE baru saja online... ehe, dia datang menemani pelan-pelan aja ♥"
              : "DANIEL baru saja online... Hmph... dia datang juga. Makasih sih ♥"}
          </p>
        )}

        {/* Silent presence: keduanya lagi parallel play */}
        {parallelPlay && !partnerJustOnline && (
          <p
            role="status"
            className="font-pixel-body absolute top-3 left-1/2 -translate-x-1/2 z-10 bg-white/85 border-2 border-[#4A3B47] shadow-[2px_2px_0_#4A3B47] px-2 py-1 text-sm sm:text-base text-[#D94F7C] leading-none whitespace-nowrap pointer-events-none"
          >
            ♥ menemani dari jauh... pelan-pelan aja ♥
          </p>
        )}

        {/* Rak botol pesan berjangka di depan panggung */}
        {capsules && capsules.length > 0 && (
          <div className="absolute bottom-[3%] left-1/2 -translate-x-1/2 z-30 w-[44%] sm:w-[38%] max-w-[300px]">
            <div className="flex items-end justify-center gap-2 px-2">
              {capsules.slice(0, 5).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onCapsuleClick?.(c.id)}
                  title={
                    c.locked
                      ? `Botol terkunci — terbuka ${c.daysRemaining} hari lagi ♥`
                      : "Botol pesan sudah terbuka — klik buat membaca ♥"
                  }
                  aria-label={
                    c.locked
                      ? `Botol pesan terkunci, ${c.daysRemaining} hari lagi`
                      : "Buka botol pesan"
                  }
                  className="flex flex-col items-center cursor-pointer active:translate-y-0.5"
                >
                  <span
                    aria-hidden
                    className="block w-[6px] h-[6px] bg-[#7FB3D5] border border-[#4A3B47]"
                  />
                  <span
                    aria-hidden
                    className={`flex items-center justify-center w-4 h-6 sm:w-5 sm:h-7 border-2 border-[#4A3B47] ${
                      c.locked
                        ? "bg-[#AED6F1]/85 capsule-shine"
                        : "bg-[#FFC9DE] shadow-[2px_2px_0_#FF5C97]"
                    }`}
                  >
                    {!c.locked && (
                      <span className="font-pixel text-[#D94F7C] text-[8px] leading-none">♥</span>
                    )}
                  </span>
                </button>
              ))}
              {capsules.length > 5 && (
                <span className="font-pixel-body text-sm leading-none bg-white/85 border border-[#4A3B47] px-1">
                  +{capsules.length - 5}
                </span>
              )}
            </div>
            <div
              aria-hidden
              className="h-2.5 bg-[#8A5A3B] border-2 border-[#4A3B47] shadow-[2px_2px_0_#4A3B47]"
            />
            {capsules.some((c) => c.locked) && (
              <p className="font-pixel-body text-center text-sm leading-none text-white bg-[#2B2118]/60 border border-[#2B2118]/40 px-2 py-1 mt-1.5 w-fit mx-auto">
                botol berikutnya: {Math.min(...capsules.filter((c) => c.locked).map((c) => c.daysRemaining))} hari lagi ♥
              </p>
            )}
          </div>
        )}
      </div>

      {/* Papan nama */}
      <div className="text-center mt-4">
        <p className="font-pixel-body text-2xl sm:text-4xl leading-none text-[#4A3B47]">
          Kucing SAE <span className="text-[#D94F7C]">♥</span> Kucing Daniel
        </p>
        <p className="font-pixel-body text-lg sm:text-xl leading-tight text-[#8A6F80] mt-1.5">
          Dua kucing kita
          {nickname ? <> — “{nickname}”</> : null} ★ {stageLabel} ★ Level {level} ★{" "}
          {daysTogether.toLocaleString()} hari bersama
        </p>
      </div>

      {children && (
        <div className="mt-5 pt-5 border-t-[3px] border-dashed border-[#FFC9DE] space-y-4">
          {children}
        </div>
      )}
    </section>
  );
}
