"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import CatSprite from "@/components/cats/CatSprite";
import ParentPhoto from "@/components/cats/ParentPhoto";
import ChatBubble from "@/components/cats/ChatBubble";
import { CAT_EXPRESSION_LABEL, expressionForCat } from "@/lib/catSprites";
import { playOneShot } from "@/lib/sounds";

// Nada bubble kucing SAE: lucu & no-pressure — ajakan lembut, tidak menuntut.
const ACTION_BUBBLE: Record<string, string> = {
  PET: "Ehe... digelus pelan-pelan ♥",
  FEED: "Nyam nyam... pelan-pelan ya ◆",
  PLAY: "Ayo main pelan-pelan ★",
  CLEAN: "Segar... makasih ya ●",
  SLEEP: "Ngantuk... bobok dulu ya ☾",
  WAKE: "Selamat pagi... ehe ☀",
};

type Bubble = { kind: "action" | "mood"; text: string };

/** Jenis animasi idle sesaat yang dipicu timer acak di panggung. */
const IDLE_KINDS = ["stretch", "hop", "look", "groom"] as const;
type IdleKind = (typeof IDLE_KINDS)[number];

/** Botol pesan berjangka versi mini untuk rak di scene. */
export interface StageCapsule {
  id: string;
  locked: boolean;
  daysRemaining: number | null;
  openedAt?: string | null;
}

/** Komentar otomatis kucing SAE saat stat menyentuh batas rendah (<25) atau penuh (100). */
const STAT_BUBBLE: Record<string, { low: string; full: string }> = {
  hunger: {
    low: "Laper... makan yuk, pelan-pelan aja ◆",
    full: "Kenyang banget... ehe ♥",
  },
  happiness: {
    low: "Huhu... temani aku pelan-pelan ya ♥",
    full: "Bahagiaaa! ♥♥",
  },
  energy: {
    low: "Ngantuk... bobok dulu ya ☾",
    full: "Energi penuh! Ehe ★",
  },
  cleanliness: {
    low: "Bau... mandiin aku pelan-pelan ya ●",
    full: "Wangi & segar... ehe ●",
  },
};

function playLocalSound(src: string) {
  // Lewat pintu koordinasi yang sama agar musik latar lanjut lagi
  // otomatis setelah bunyi ini selesai.
  playOneShot(src, 0.55);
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
 * Panggung utama — solo untuk SAE: satu kucing SAE di tengah padang rumput
 * pixel, fotonya dipajang di chip frame pixel di pojok kiri atas scene.
 *
 * INTERAKSI:
 *  - Elus: tekan & geser mouse/jari di atas kucing -> hati beterbangan
 *    mengikuti pointer + suara purr; dilepas = tercatat sebagai PET.
 *  - Pencet/tap: kucing "gepeng" sesaat + suara sentuh; dilepas = PET.
 *  - Boop hidung (sepertiga atas): mainan lokal, tidak tercatat PET.
 *  - Double-tap hidung: zoomies! lari-lari kecil penuh semangat.
 *
 * Bubble chat di atas kepala kucing, prioritas:
 *  1. Bubble lokal sesaat (boop / zoomies / panggilan nama)
 *  2. Sedang dielus (PET)
 *  3. Aksi terakhir yang masih segar (termasuk reaksi sebal/kesal)
 *  4. Mood otomatis (kesepian / kekenyangan)
 *  5. Stat menyentuh batas (rendah <25 / penuh 100)
 *  6. Me-time di kardus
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
  catName,
  catPurpose,
  meTimeActive,
  meTimeNote,
  capsules,
  onCapsuleClick,
  onCanvasAction,
  children,
}: {
  nickname: string | null;
  stageLabel: string;
  level: number;
  daysTogether: number;
  mood: string;
  sleeping: boolean;
  hunger: number;
  status: {
    hunger: number;
    happiness: number;
    energy: number;
    cleanliness: number;
  };
  action: string | null;
  actionBubbleText: string | null;
  actionReaction: string | null;
  bgTheme?: string | null;
  catName: string | null;
  catPurpose: string | null;
  meTimeActive: boolean;
  meTimeNote?: string | null;
  capsules: StageCapsule[];
  onCapsuleClick?: (capsuleId: string) => void;
  onCanvasAction: (action: string, opts?: { silent?: boolean }) => void;
  children?: ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  const [rubbing, setRubbing] = useState(false);
  const [hearts, setHearts] = useState<HeartParticle[]>([]);
  const gestureRef = useRef<Gesture | null>(null);
  // Animasi idle sesaat (stretch/hop/look/groom), bubble lokal
  // (boop/zoomies/panggilan nama), dan zoomies double-tap.
  const [idleAnim, setIdleAnim] = useState<{
    kind: IdleKind;
    until: number;
  } | null>(null);
  const [localBubble, setLocalBubble] = useState<{
    text: string;
    until: number;
  } | null>(null);
  const [zoomies, setZoomies] = useState<{ until: number } | null>(null);
  const lastBoopRef = useRef(0);

  const displayCatName = catName?.trim() || "Kucing SAE";
  const plateName = displayCatName.toUpperCase();

  // Aksi dari server hanya dipakai bila sedang berlangsung (bukan IDLE).
  const transientAction =
    action && action !== "IDLE" ? action : undefined;

  // Animasi idle sesaat acak tiap beberapa detik (stretch/hop/look/groom)
  // supaya panggung terasa hidup walau tidak disentuh.
  useEffect(() => {
    const pick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (sleeping) return;
      const kind = IDLE_KINDS[Math.floor(Math.random() * IDLE_KINDS.length)];
      setIdleAnim({ kind, until: Date.now() + 1200 });
    };
    const first = window.setTimeout(pick, 2500);
    const t = window.setInterval(pick, 4500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, [sleeping]);

  /** Bubble lokal sesaat (boop / zoomies / panggilan nama) dengan auto-expire. */
  const showLocalBubble = (text: string, ms = 1800) => {
    const until = Date.now() + ms;
    setLocalBubble({ text, until });
    window.setTimeout(() => {
      setLocalBubble((cur) => (cur && cur.until <= Date.now() ? null : cur));
    }, ms + 100);
  };

  const expression = (() => {
    if (sleeping) return "tidur";
    const act = rubbing ? "PET" : transientAction;
    if (act) {
      // Aksi berlebihan: ekspresi ikut sebal/kesal, bukan tetap senang.
      if (actionReaction === "kesal") return "sedih";
      if (actionReaction === "sebal") return "blush";
      return expressionForCat("sae", {
        mood,
        sleeping: false,
        hunger,
        action: act,
      });
    }
    return expressionForCat("sae", { mood, sleeping: false, hunger });
  })();

  const bubble: Bubble | null = (() => {
    // Bubble lokal: boop hidung, zoomies double-tap, panggilan nama.
    if (localBubble && Date.now() < localBubble.until) {
      return { kind: "mood", text: localBubble.text };
    }
    if (rubbing) {
      return { kind: "action", text: ACTION_BUBBLE.PET };
    }
    if (transientAction && ACTION_BUBBLE[transientAction]) {
      // Aksi berlebihan (sebal/kesal) memakai kalimat reaksi dari server.
      if (
        actionBubbleText &&
        (actionReaction === "sebal" || actionReaction === "kesal")
      ) {
        return { kind: "action", text: actionBubbleText };
      }
      return { kind: "action", text: ACTION_BUBBLE[transientAction] };
    }
    // Bubble mood & stat otomatis tidak muncul saat kucing tidur.
    if (!sleeping) {
      // Kesepian ditinggal & kekenyangan didahulukan — kucing juga sedih
      // kalau dibiarkan terus, bukan cuma saat stat rendah.
      if (mood === "lonely") {
        return { kind: "mood", text: "Kangen... temani aku pelan-pelan ya ♥" };
      }
      if (mood === "overfull") {
        return { kind: "mood", text: "Kenyang banget... istirahat dulu ya ◆" };
      }
      // Bubble stat otomatis: rendah (<25) paling mendesak dulu, lalu penuh (100).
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
          text: STAT_BUBBLE[pick.key][low ? "low" : "full"],
        };
      }
      // Me-time: kucing lagi santai di kardus — tampilkan status ringannya.
      if (meTimeActive) {
        return {
          kind: "mood",
          text: meTimeNote
            ? `Me-time... ${meTimeNote} ♥`
            : "Me-time... santai dulu ya ♥",
        };
      }
    }
    return null;
  })();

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

  const handleCatPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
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
        setZoomies({ until });
        window.setTimeout(() => {
          setZoomies((cur) => (cur && cur.until <= Date.now() ? null : cur));
        }, 1300);
        showLocalBubble("Ehehe... zoomies! ★", 1400);
        spawnHeart(e.currentTarget, e.clientX, e.clientY);
        spawnHeart(e.currentTarget, e.clientX + 8, e.clientY - 6);
      } else {
        lastBoopRef.current = now;
        showLocalBubble("Ehe... boop! ♥");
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

  const callCat = () => {
    showLocalBubble("Ehe... dipanggil ♥");
    playLocalSound("/assets/cat-meow.mp3");
    setIdleAnim({ kind: "hop", until: Date.now() + 1000 });
  };

  const theme = bgTheme ?? "day";
  const themeFilter =
    theme === "night"
      ? "brightness(0.62) saturate(1.1)"
      : theme === "sunset"
        ? "sepia(0.22) saturate(1.25) brightness(1.02)"
        : undefined;
  const themeOverlay =
    theme === "night"
      ? "bg-[#17122B]/35"
      : theme === "sunset"
        ? "bg-[#FF8F5E]/15"
        : "";

  // Animasi idle: zoomies (double-tap) > idle sesaat (timer) > bob/breathe loop.
  const zoomActive = zoomies && Date.now() < zoomies.until;
  const idleActive =
    idleAnim && Date.now() < idleAnim.until ? idleAnim : null;
  const idleClass = zoomActive
    ? "anim-zoomies"
    : idleActive
      ? `anim-${idleActive.kind}`
      : sleeping
        ? "anim-breathe"
        : "anim-bob";
  const idleKey = zoomActive
    ? `zoom-${zoomies?.until ?? 0}`
    : idleActive
      ? `idle-${idleActive.kind}-${idleActive.until}`
      : "base";

  const nextCapsuleDays = (() => {
    const days = capsules
      .filter((c) => c.locked && typeof c.daysRemaining === "number")
      .map((c) => c.daysRemaining as number);
    return days.length > 0 ? Math.min(...days) : null;
  })();

  return (
    <section
      className="room-window animate-fade-in-up"
      aria-label="Jendela panggung kucing SAE"
    >
      {/* Tirai atas jendela */}
      <div aria-hidden className="room-valance" />

      {/* Scene: jendela ke padang rumput + foto SAE + kucing SAE */}
      <div className="room-window-glass relative w-full h-[350px] sm:h-[460px] lg:h-[520px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/background.jpg"
          alt="Padang rumput pixel dengan langit biru dan awan"
          draggable={false}
          className="pixel-img absolute inset-0 w-full h-full object-cover select-none"
          style={{ objectPosition: "50% 62%", filter: themeFilter }}
        />
        {themeOverlay && (
          <div
            aria-hidden
            className={`absolute inset-0 pointer-events-none ${themeOverlay}`}
          />
        )}

        {/* Foto SAE di pojok kiri atas — bisa diklik untuk mengelus lewat foto */}
        <div className="absolute top-3 left-3 z-[5] w-14 sm:w-24 lg:w-28">
          <div
            role="button"
            tabIndex={0}
            title="Elus SAE lewat foto"
            aria-label="Elus kucing SAE lewat foto"
            onClick={() => onCanvasAction("PET")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onCanvasAction("PET");
              }
            }}
            className="relative border-[3px] bg-white border-[#33263A] shadow-[4px_4px_0_#33263A] cursor-pointer transition-transform duration-100 hover:-translate-y-1 active:translate-y-0.5"
          >
            <ParentPhoto
              who="sae"
              className="pixel-img block w-full aspect-square object-cover select-none"
            />
            <p className="font-pixel text-center text-[7px] sm:text-[10px] leading-relaxed py-1 sm:py-1.5 text-[#33263A]">
              ★ SAE ★
            </p>
          </div>
        </div>

        {/* Hiasan hati & bintang melayang pelan */}
        <span
          aria-hidden
          className={`font-pixel pixel-drift absolute z-10 left-[26%] top-[34%] text-xl pointer-events-none ${
            mood === "happy" && !sleeping ? "text-[#FF5C97]" : "text-[#A183F5]/70"
          }`}
        >
          ♥
        </span>
        <span
          aria-hidden
          className="font-pixel pixel-drift absolute z-10 right-[24%] top-[26%] text-[#FF8F5E] text-xs pointer-events-none"
          style={{ animationDelay: "0.9s" }}
        >
          ★
        </span>

        {/* Partikel ambien melayang pelan di seluruh panggung */}
        {[
          { glyph: "♥", left: "16%", top: "46%", color: "#FF5C97", delay: "0s", dur: "4.2s" },
          { glyph: "★", left: "32%", top: "22%", color: "#F6A85C", delay: "1.1s", dur: "5s" },
          { glyph: "♥", left: "70%", top: "40%", color: "#A183F5", delay: "0.6s", dur: "4.6s" },
          { glyph: "●", left: "82%", top: "58%", color: "#54D199", delay: "1.8s", dur: "5.4s" },
          { glyph: "★", left: "64%", top: "66%", color: "#FF8F5E", delay: "2.4s", dur: "4.8s" },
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

        {/* Kucing SAE — satu-satunya bintang panggung */}
        <div className="absolute bottom-[15%] sm:bottom-[9%] left-1/2 -translate-x-1/2 z-20 w-[46%] sm:w-[34%] min-w-[128px] max-w-[300px]">
          {bubble && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 sm:mb-3 z-30 w-[min(200px,58vw)] sm:w-[min(280px,50vw)]">
              <ChatBubble
                text={bubble.text}
                variant={bubble.kind}
                align="left"
              />
            </div>
          )}
          <div
            role="button"
            tabIndex={0}
            title={`Elus & pencet ${displayCatName} — geser untuk mengelus ♥${
              catPurpose ? ` — ${catPurpose}` : ""
            }`}
            aria-label={`Elus dan pencet ${displayCatName}`}
            onPointerDown={handleCatPointerDown}
            onPointerMove={handleCatPointerMove}
            onPointerUp={handleCatPointerUp}
            onPointerCancel={handleCatPointerCancel}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onCanvasAction("PET");
              }
            }}
            className={`relative transition-transform duration-100 touch-none select-none cursor-grab active:cursor-grabbing ${
              pressed ? "scale-x-105 scale-y-95" : "hover:-translate-y-1"
            }`}
          >
            {/* Wrapper animasi idle terpisah dari div interaksi, supaya tidak
                bentrok dengan transform pencet/hover di div luar. */}
            <div key={idleKey} className={idleClass}>
              <CatSprite frameless who="sae" expression={expression} />
            </div>
            {sleeping && (
              <span
                aria-hidden
                className="idle-zzz font-pixel absolute z-30 right-4 -top-2 text-[10px] text-[#8A63EF] pointer-events-none select-none"
              >
                Zzz
              </span>
            )}
            {/* Cat Box: kardus me-time — panel depan menutupi badan bawah sprite */}
            {meTimeActive && (
              <>
                <span
                  aria-hidden
                  className="absolute z-20 left-[1%] top-[32%] w-[44%] h-[9%] bg-[#B97A4B] border-2 border-[#33263A] origin-left -rotate-[16deg] pointer-events-none"
                />
                <span
                  aria-hidden
                  className="absolute z-20 right-[1%] top-[32%] w-[44%] h-[9%] bg-[#B97A4B] border-2 border-[#33263A] origin-right rotate-[16deg] pointer-events-none"
                />
                <div
                  aria-hidden
                  className="absolute z-20 bottom-[3%] left-[3%] right-[3%] h-[32%] bg-[#C98A5A] border-[3px] border-[#33263A] shadow-[3px_3px_0_#33263A] pointer-events-none flex flex-col items-center justify-center gap-1"
                >
                  <span className="block w-[78%] h-[3px] bg-[#A96F43]" />
                  <span className="font-pixel text-[#7C4A26] text-sm leading-none select-none">
                    ♥
                  </span>
                  <span className="block w-[78%] h-[3px] bg-[#A96F43]" />
                </div>
              </>
            )}
            {hearts.map((p) => (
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
            title={`Panggil ${displayCatName} ♥`}
            aria-label={`Panggil kucing ${displayCatName}`}
            className="font-pixel text-center text-[8px] sm:text-[9px] leading-relaxed bg-white/90 border-2 border-[#33263A] shadow-[3px_3px_0_#33263A] px-2 py-1.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-2 break-words mx-auto block cursor-pointer active:translate-y-0.5"
          >
            {plateName} · {CAT_EXPRESSION_LABEL[expression]} · PUNYAMU ♥
          </button>
          {meTimeActive && (
            <p
              className="font-pixel-body text-center text-sm leading-tight text-[#8A63EF] bg-[#EDE9FF]/90 border-2 border-[#8A63EF] px-2 py-0.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-1 mx-auto"
              title={meTimeNote ?? undefined}
            >
              ☾ {meTimeNote ?? "Lagi me-time"} ♥
            </p>
          )}
          {catPurpose && (
            <p className="font-pixel-body text-center text-base leading-none bg-white/80 border-2 border-[#33263A] px-2 py-0.5 mt-1 w-fit max-w-[190px] sm:max-w-[220px] line-clamp-1 mx-auto">
              “{catPurpose}”
            </p>
          )}
        </div>

        {/* Rak botol pesan berjangka di pojok kanan bawah panggung */}
        {capsules.length > 0 && (
          <div className="absolute bottom-[2%] sm:bottom-[3%] right-1.5 sm:right-4 z-30 w-[40%] sm:w-[30%] max-w-[260px]">
            <div className="flex items-end justify-center gap-1.5 sm:gap-2 px-1 sm:px-2">
              {capsules.slice(0, 5).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onCapsuleClick?.(c.id)}
                  title={
                    c.locked
                      ? typeof c.daysRemaining === "number"
                        ? `Botol terkunci — terbuka ${c.daysRemaining} hari lagi ♥`
                        : "Botol terkunci — sebentar lagi terbuka ♥"
                      : "Botol pesan sudah terbuka — klik buat membaca ♥"
                  }
                  aria-label={
                    c.locked
                      ? typeof c.daysRemaining === "number"
                        ? `Botol pesan terkunci, ${c.daysRemaining} hari lagi`
                        : "Botol pesan terkunci"
                      : "Buka botol pesan"
                  }
                  className="flex flex-col items-center cursor-pointer active:translate-y-0.5"
                >
                  <span
                    aria-hidden
                    className="block w-[6px] h-[6px] bg-[#7FB3D5] border border-[#33263A]"
                  />
                  <span
                    aria-hidden
                    className={`flex items-center justify-center w-4 h-6 sm:w-5 sm:h-7 border-2 border-[#33263A] ${
                      c.locked
                        ? "bg-[#AED6F1]/85 capsule-shine"
                        : "bg-[#FFC9DE] shadow-[2px_2px_0_#FF5C97]"
                    }`}
                  >
                    {!c.locked && (
                      <span className="font-pixel text-[#D94F7C] text-[8px] leading-none">
                        ♥
                      </span>
                    )}
                  </span>
                </button>
              ))}
              {capsules.length > 5 && (
                <span className="font-pixel-body text-sm leading-none bg-white/85 border border-[#33263A] px-1">
                  +{capsules.length - 5}
                </span>
              )}
            </div>
            <div aria-hidden className="room-shelf-plank" />
            {capsules.some((c) => c.locked) && (
              <p className="font-pixel-body text-center text-[11px] sm:text-sm leading-none text-white bg-[#2B2118]/60 border border-[#2B2118]/40 px-2 py-1 mt-1.5 w-fit mx-auto">
                {nextCapsuleDays !== null
                  ? `botol berikutnya: ${nextCapsuleDays} hari lagi ♥`
                  : "botol berikutnya: sebentar lagi ♥"}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Ambang jendela & papan nama yang digantung */}
      <div aria-hidden className="room-sill" />
      <div className="px-2 pb-1 pt-2 text-center">
        <div className="room-tag inline-block px-3 sm:px-5 py-1.5 sm:py-2 bg-[#FFF8EC]">
          <p className="font-pixel text-[9px] sm:text-[11px] leading-relaxed text-[#33263A]">
            {plateName} <span className="text-[#EE6B98]">♥</span> {stageLabel.toUpperCase()}
          </p>
          <p className="font-pixel-body text-base sm:text-lg leading-none text-[#7D677C] mt-0.5">
            Level {level} ★ {daysTogether.toLocaleString("id-ID")} hari bersama
            {nickname ? ` ★ “${nickname}”` : ""}
          </p>
        </div>
      </div>

      {children && (
        <div className="mt-5 pt-5 border-t-[3px] border-dashed border-[#D69D6D] space-y-4">
          {children}
        </div>
      )}
    </section>
  );
}
