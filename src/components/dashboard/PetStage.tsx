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
import { expressionForCat } from "@/lib/catSprites";
import { playOneShot } from "@/lib/sounds";

// Bubble singkat: satu perasaan + satu glif, tanpa kalimat panjang.
const ACTION_BUBBLE: Record<string, string> = {
  PET: "Purr~ ♥",
  FEED: "Nyam~ ◆",
  PLAY: "Ayo! ★",
  CLEAN: "Segar~ ●",
  SLEEP: "Zzz... ☾",
  WAKE: "Pagi~ ☀",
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

/** Komentar otomatis saat stat menyentuh batas rendah (<25) atau penuh (100). */
const STAT_BUBBLE: Record<string, { low: string; full: string }> = {
  hunger: { low: "Laper ◆", full: "Kenyang ♥" },
  happiness: { low: "Temani aku ♥", full: "Senang! ♥" },
  energy: { low: "Ngantuk ☾", full: "Penuh! ★" },
  cleanliness: { low: "Mandi dulu ●", full: "Segar ●" },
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
  themeOverride,
  ambientOn,
  cozyMode,
  onCycleTheme,
  onToggleAmbient,
  catName,
  catPurpose,
  meTimeActive,
  meTimeNote,
  capsules,
  burst,
  onCapsuleClick,
  onInteraction,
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
  themeOverride?: "day" | "sunset" | "night" | null;
  ambientOn?: boolean;
  cozyMode?: boolean;
  onCycleTheme?: () => void;
  onToggleAmbient?: () => void;
  catName: string | null;
  catPurpose: string | null;
  meTimeActive: boolean;
  meTimeNote?: string | null;
  capsules: StageCapsule[];
  /** Sinyal sesaat dari tombol aksi di luar panggung (partikel + reaksi). */
  burst?: { action: string; seq: number } | null;
  onCapsuleClick?: (capsuleId: string) => void;
  onInteraction?: (kind: "boop" | "zoomies" | "yarn" | "call") => void;
  onCanvasAction: (action: string, opts?: { silent?: boolean }) => void;
  children?: ReactNode;
}) {
  const catRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const yarnRef = useRef<HTMLDivElement | null>(null);
  const yarnLastRef = useRef(0);
  const [yarn, setYarn] = useState<{ x: number; y: number; dragging: boolean }>({
    x: 28,
    y: 84,
    dragging: false,
  });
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
        return { kind: "mood", text: "Kangen... ♥" };
      }
      if (mood === "overfull") {
        return { kind: "mood", text: "Kenyang~ ◆" };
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
          text: meTimeNote ? `☾ ${meTimeNote}` : "☾ Me-time ♥",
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

  // Partikel langsung saat tombol aksi ditekan: kucing terasa merespons
  // seketika, tanpa menunggu respons server.
  useEffect(() => {
    if (!burst) return;
    const glyphs: Record<string, string[]> = {
      PET: ["♥", "♥", "★"],
      FEED: ["◆", "♥"],
      PLAY: ["★", "★", "♥"],
      CLEAN: ["●", "✦", "●"],
      SLEEP: ["☾", "z"],
      WAKE: ["☀", "♥"],
    };
    const list = glyphs[burst.action] ?? ["♥"];
    const el = catRef.current;
    const rect = el?.getBoundingClientRect();
    if (!el || !rect?.width || !rect.height) return;
    const particles: HeartParticle[] = list.map((glyph, i) => ({
      id: Date.now() + Math.random() + i,
      x: 28 + Math.random() * 44,
      y: 22 + Math.random() * 36,
      glyph,
      color: ["#FF5C97", "#FF8F5E", "#A183F5"][i % 3],
    }));
    setHearts((prev) => [...prev.slice(-11), ...particles]);
    const ids = new Set(particles.map((p) => p.id));
    const t = window.setTimeout(() => {
      setHearts((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 950);
    return () => window.clearTimeout(t);
  }, [burst]);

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
        onInteraction?.("zoomies");
        showLocalBubble("Zoomies! ★", 1400);
        spawnHeart(e.currentTarget, e.clientX, e.clientY);
        spawnHeart(e.currentTarget, e.clientX + 8, e.clientY - 6);
      } else {
        lastBoopRef.current = now;
        onInteraction?.("boop");
        showLocalBubble("Boop! ♥");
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
    onInteraction?.("call");
    showLocalBubble("Ehe~ ♥");
    playLocalSound("/assets/cat-meow.mp3");
    setIdleAnim({ kind: "hop", until: Date.now() + 1000 });
  };

  // Mainan benang: geser di panggung, kucing mengikuti dengan hop/look + hati.
  // Lepas = benang kembali ke sudut dengan transisi lembut.
  const handleYarnDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // abaikan
    }
    setYarn((cur) => ({ ...cur, dragging: true }));
  };
  const handleYarnMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!yarn.dragging) return;
    const rect = sceneRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(88, Math.max(16, ((e.clientY - rect.top) / rect.height) * 100));
    setYarn({ x, y, dragging: true });
    const now = Date.now();
    if (now - yarnLastRef.current > 420) {
      yarnLastRef.current = now;
      onInteraction?.("yarn");
      setIdleAnim({ kind: Math.random() > 0.5 ? "hop" : "look", until: now + 1000 });
      const cat = catRef.current;
      const cr = cat?.getBoundingClientRect();
      if (cat && cr?.width) {
        spawnHeart(cat, cr.left + cr.width * 0.5, cr.top + cr.height * 0.35);
      }
      if (Math.random() < 0.35) playLocalSound("/assets/cat-meow.mp3");
    }
  };
  const handleYarnUp = () => setYarn({ x: 28, y: 84, dragging: false });

  const theme = themeOverride ?? bgTheme ?? "day";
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
      <div
        ref={sceneRef}
        className={`room-window-glass relative w-full h-[330px] sm:h-[430px] lg:h-[480px] ${
          cozyMode ? "cozy-scene" : ""
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/background.jpg"
          alt="Padang rumput pixel"
          draggable={false}
          className="pixel-img absolute inset-0 w-full h-full object-cover select-none transition-[filter] duration-700"
          style={{ objectPosition: "50% 62%", filter: themeFilter }}
        />
        {themeOverlay && (
          <div
            aria-hidden
            className={`absolute inset-0 pointer-events-none transition-colors duration-700 ${themeOverlay}`}
          />
        )}

        {/* Suasana & hujan lembut — ikon saja, tanpa teks */}
        <div className="absolute top-2.5 right-2.5 z-30 flex gap-1.5">
          <button
            type="button"
            onClick={onCycleTheme}
            title="Ganti suasana"
            aria-label="Ganti suasana"
            className="pixel-btn w-8 h-8 flex items-center justify-center bg-white/90 text-[#8C5834] font-pixel text-xs leading-none"
          >
            {theme === "day" ? "☀" : theme === "sunset" ? "◐" : "☾"}
          </button>
          <button
            type="button"
            onClick={onToggleAmbient}
            aria-pressed={ambientOn}
            title={ambientOn ? "Matikan hujan" : "Suara hujan"}
            aria-label={ambientOn ? "Matikan hujan" : "Suara hujan"}
            className={`pixel-btn w-8 h-8 flex items-center justify-center font-pixel text-xs leading-none ${
              ambientOn ? "bg-[#5B82C9] text-white" : "bg-white/90 text-[#5B82C9]"
            }`}
          >
            ♧
          </button>
        </div>

        {/* Lampu hangat & kunang-kunang saat malam */}
        {theme === "night" && (
          <>
            <div aria-hidden className="cozy-lamp absolute left-3 bottom-3 z-20" />
            {[
              { left: "24%", top: "26%", delay: "0s" },
              { left: "68%", top: "20%", delay: "1.4s" },
              { left: "80%", top: "52%", delay: "2.1s" },
            ].map((f, i) => (
              <span
                key={i}
                aria-hidden
                className="idle-float font-pixel absolute z-10 text-xs text-[#F6C667] pointer-events-none"
                style={{ left: f.left, top: f.top, animationDelay: f.delay }}
              >
                ✦
              </span>
            ))}
          </>
        )}

        {/* Mainan benang: geser untuk mengajak kucing bermain */}
        <div
          ref={yarnRef}
          role="button"
          tabIndex={0}
          aria-label="Main benang"
          title="Main benang"
          onPointerDown={handleYarnDown}
          onPointerMove={handleYarnMove}
          onPointerUp={handleYarnUp}
          onPointerCancel={handleYarnUp}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              const until = Date.now() + 1200;
              setZoomies({ until });
              showLocalBubble("Zoomies! ★", 1400);
              playLocalSound("/assets/cat-meow.mp3");
            }
          }}
          className={`absolute z-30 w-7 h-7 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing font-pixel text-sm text-[#FF5C97] bg-[#FFF8EC] border-2 border-[#33263A] shadow-[2px_2px_0_#33263A] ${
            yarn.dragging ? "" : "transition-[left,top] duration-500 ease-out"
          }`}
          style={{ left: `${yarn.x}%`, top: `${yarn.y}%` }}
        >
          ●
        </div>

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

        {/* Partikel ambien melayang pelan di panggung */}
        {[
          { glyph: "♥", left: "20%", top: "44%", color: "#FF5C97", delay: "0s", dur: "4.2s" },
          { glyph: "★", left: "72%", top: "28%", color: "#F6A85C", delay: "1.1s", dur: "5s" },
          { glyph: "♥", left: "78%", top: "62%", color: "#A183F5", delay: "0.6s", dur: "4.6s" },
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
            ref={catRef}
            role="button"
            tabIndex={0}
            title={`Elus ${displayCatName}${catPurpose ? ` · ${catPurpose}` : ""}`}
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
            title={`Panggil ${displayCatName}${nickname ? ` · “${nickname}”` : ""} ♥`}
            aria-label={`Panggil kucing ${displayCatName}`}
            className="font-pixel text-center text-[9px] sm:text-[10px] leading-relaxed bg-white/90 border-2 border-[#33263A] shadow-[3px_3px_0_#33263A] px-3 py-1 mt-1 max-w-[190px] sm:max-w-[220px] truncate mx-auto block cursor-pointer active:translate-y-0.5"
          >
            {displayCatName} ♥
          </button>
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
            {capsules.some((c) => c.locked) && nextCapsuleDays !== null && (
              <p className="font-pixel-body text-center text-sm leading-none text-white bg-[#2B2118]/60 border border-[#2B2118]/40 px-2 py-0.5 mt-1 w-fit mx-auto">
                ◈ {nextCapsuleDays}h
              </p>
            )}
          </div>
        )}
      </div>

      {/* Ambang jendela & papan nama ringkas */}
      <div aria-hidden className="room-sill" />
      <div className="px-2 pb-0.5 pt-1.5 text-center">
        <div className="room-tag inline-flex items-center gap-2 px-3 py-1 bg-[#FFF8EC]">
          <span className="font-pixel text-[9px] leading-none text-[#B83E69]">LV {level}</span>
          <span className="font-pixel-body text-base sm:text-lg leading-none text-[#7D677C]">
            {daysTogether.toLocaleString("id-ID")}h · {stageLabel.toUpperCase()}
          </span>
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
