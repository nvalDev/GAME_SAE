"use client";

import { useEffect, useRef, type PointerEvent } from "react";

export interface PetCanvasProps {
  furColor: string;
  stageIndex: number;
  mood: string;
  sleeping: boolean;
  action: string;
  heartCollar: boolean;
  crown: boolean;
  halo: boolean;
  /** Kustomisasi: warna kalung (preset hex), pola bulu, tema latar */
  collarColor?: string;
  pattern?: string;
  bgTheme?: string;
  /** Jika true, latar internal canvas tidak digambar (untuk scene di atas gambar background). */
  transparentBg?: boolean;
  onAction?: (action: string) => void;
}

type Mode = "idle" | "purr" | "feed" | "play" | "sleep" | "clean";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  type: "heart" | "sparkle" | "zzz";
  rot: number;
  vr: number;
}

const MODE_DURATION: Record<string, number> = {
  purr: 1.6,
  feed: 1.4,
  play: 1.8,
  clean: 2.0,
  sleep: 60,
};

const CAT_X = 180;
const CAT_Y = 212;
const PIXEL_RES = 96; // resolusi piksel untuk render style "pixel art" retro

const STAGE_CONFIG = [
  { bodyRx: 62, bodyRy: 50, headR: 50, earH: 34, tailLen: 42, eyeY: 124, eyeSize: 6 },
  { bodyRx: 72, bodyRy: 56, headR: 55, earH: 38, tailLen: 48, eyeY: 124, eyeSize: 6.5 },
  { bodyRx: 80, bodyRy: 62, headR: 58, earH: 40, tailLen: 56, eyeY: 124, eyeSize: 7 },
  { bodyRx: 82, bodyRy: 66, headR: 59, earH: 42, tailLen: 58, eyeY: 125, eyeSize: 7, royal: true },
  { bodyRx: 86, bodyRy: 68, headR: 60, earH: 44, tailLen: 62, eyeY: 126, eyeSize: 7.5, legendary: true },
];

interface Fur {
  base: string;
  dark: string;
  light: string;
  stripe?: string;
}

function getFur(furColor?: string): Fur {
  switch (furColor) {
    case "gray":
      return { base: "#9AA5B1", dark: "#7C8794", light: "#C6CED9", stripe: "#6E7885" };
    case "black":
      return { base: "#4B4B5C", dark: "#383845", light: "#5F5F72", stripe: "#2E2E3C" };
    case "white":
      return { base: "#F8F5EF", dark: "#E0DACE", light: "#FFFFFF", stripe: "#D8D2C4" };
    case "cream":
      return { base: "#EFD9B8", dark: "#D9BE93", light: "#F8EBD9", stripe: "#C9A878" };
    case "tabby":
      return { base: "#E8B06B", dark: "#C98F45", light: "#F5D9A8", stripe: "#B57A35" };
    case "orange":
    default:
      return { base: "#F6A85C", dark: "#E08A3C", light: "#FBD3A0", stripe: "#D98A35" };
  }
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-8, -2, -4, -8, 0, -3);
  ctx.bezierCurveTo(4, -8, 8, -2, 0, 5);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((Math.random() - 0.5) * 0.5);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function eyeOpenFactor(t: number, mode: Mode): number {
  if (mode !== "idle") return 1;
  const phase = (t % 4.5) / 4.5;
  if (phase < 0.09) return Math.max(0, (0.09 - phase) / 0.09);
  if (phase > 0.12) return Math.max(0, (phase - 0.12) / 0.05);
  return 1;
}

function drawCat(ctx: CanvasRenderingContext2D, o: {
  stageIndex: number;
  fur: Fur;
  mood: string;
  sleeping: boolean;
  t: number;
  mode: Mode;
  modeT: number;
  heartCollar: boolean;
  crown: boolean;
  halo: boolean;
  legendary: boolean;
  collarColor?: string;
  pattern?: string;
}) {
  const cfg = STAGE_CONFIG[o.stageIndex] ?? STAGE_CONFIG[2];
  const fur = o.fur;
  const mood = o.mood;
  const purring = o.mode === "purr";
  const playing = o.mode === "play";
  const feeding = o.mode === "feed";
  const cleaning = o.mode === "clean";
  const sleepingPose = o.sleeping || o.mode === "sleep";
  const tailW = o.stageIndex <= 1 ? 12 : 15;

  let jumpY = 0;
  if (playing) {
    const u = Math.min(1, o.modeT / MODE_DURATION.play);
    jumpY = -Math.sin(Math.PI * Math.min(1, u)) * 135;
  }

  let shakeX = 0;
  let shakeY = 0;
  if (cleaning) {
    shakeX = Math.sin(o.modeT * 13) * 0.8 + Math.sin(o.modeT * 29) * 0.8;
    shakeY = Math.sin(o.modeT * 17) * 0.8;
  }

  ctx.save();
  // Kucing SELALU digambar di tengah kanvas (180, 212).
  // Bug lama: translate hanya saat "play", sehingga saat idle/feed/sleep
  // kucing muncul terpotong di pojok kiri-atas kanvas.
  ctx.translate(180, 212);
  if (playing) ctx.translate(0, jumpY); // jumpY negatif = meloncat ke atas
  if (cleaning) {
    ctx.translate(shakeX * 20, shakeY * 20);
  }
  if (purring) {
    ctx.translate(Math.sin(o.t * 43) * 1.2, Math.sin(o.t * 37) * 1.2);
  }

  const breathe = 1 + Math.sin(o.t * 2.2) * 0.012;

  // aura legendary
  if (o.legendary) {
    const glowR = 150 + Math.sin(o.t * 3) * 14;
    const glow = ctx.createRadialGradient(0, -20, 10, 0, -20, glowR);
    glow.addColorStop(0, "rgba(255, 92, 151, 0.35)");
    glow.addColorStop(0.55, "rgba(255, 183, 77, 0.22)");
    glow.addColorStop(1, "rgba(255, 92, 151, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -20, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  // bayangan
  ctx.fillStyle = "rgba(214, 130, 170, 0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 78, 55, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // ekor
  ctx.save();
  if (sleepingPose) {
    ctx.translate(58, 48);
    ctx.rotate(-0.5);
    ctx.strokeStyle = fur.base;
    ctx.lineWidth = tailW;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const wag = Math.sin(o.t * 5.5) * 0.22;
    ctx.translate(56, -6);
    ctx.rotate(wag);
    ctx.strokeStyle = fur.base;
    ctx.lineWidth = tailW;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(22, -16, 42, -6);
    ctx.quadraticCurveTo(50, 2, 44, 10);
    ctx.stroke();
    if (fur.stripe) {
      ctx.strokeStyle = fur.stripe;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.quadraticCurveTo(22, -14, 40, -6);
      ctx.stroke();
    }
  }
  ctx.restore();

  // badan
  ctx.save();
  ctx.translate(0, 0);
  ctx.scale(breathe, 2 - breathe);
  ctx.beginPath();
  ctx.ellipse(0, 0, cfg.bodyRx, cfg.bodyRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = fur.base;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, cfg.bodyRy * 0.45, cfg.bodyRx * 0.55, cfg.bodyRy * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = fur.light;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.ellipse(0, -cfg.bodyRy * 0.7, cfg.bodyRx * 0.4, cfg.bodyRy * 0.45, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = fur.light;
  ctx.globalAlpha = 0.8;
  ctx.fill();
  ctx.globalAlpha = 1;
  if (fur.stripe) {
    ctx.strokeStyle = fur.stripe;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -4, cfg.bodyRx * 0.8, cfg.bodyRy * 0.85, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  // pola bulu kustomisasi: garis / bercak (di atas badan)
  if (o.pattern === "stripes" && fur.stripe) {
    ctx.strokeStyle = fur.stripe;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (const sx of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      ctx.moveTo(sx * cfg.bodyRx, -cfg.bodyRy * 0.72);
      ctx.quadraticCurveTo(
        sx * cfg.bodyRx + 8,
        -cfg.bodyRy * 0.3,
        sx * cfg.bodyRx,
        cfg.bodyRy * 0.08
      );
      ctx.stroke();
    }
  } else if (o.pattern === "spot") {
    ctx.fillStyle = fur.dark;
    ctx.globalAlpha = 0.32;
    const spots: [number, number, number, number][] = [
      [-0.45, -0.18, 13, 9],
      [0.35, -0.48, 10, 7],
      [0.52, 0.18, 13, 9],
      [-0.2, 0.38, 9, 6],
    ];
    for (const [sx, sy, rx, ry] of spots) {
      ctx.beginPath();
      ctx.ellipse(sx * cfg.bodyRx, sy * cfg.bodyRy, rx, ry, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // collar / ikat leher
  if (o.heartCollar) {
    ctx.beginPath();
    ctx.ellipse(0, -10, 24, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = o.collarColor ?? "#FF5C97";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -12, 26, 12, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#E0437A";
    ctx.lineWidth = 2;
    ctx.stroke();
    drawHeart(
      ctx,
      0,
      -14,
      11,
      o.collarColor && o.collarColor !== "#FF5C97" ? o.collarColor : "#FF2E63"
    );
  } else if (cfg.royal) {
    ctx.beginPath();
    ctx.ellipse(0, -10, 24, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#E8B34B";
    ctx.fill();
  }
  ctx.restore();

  // kaki & telapak
  if (!sleepingPose) {
    const legY = cfg.bodyRy + 12;
    ctx.fillStyle = fur.base;
    ctx.strokeStyle = fur.dark;
    for (const lx of [-36, 36]) {
      ctx.save();
      ctx.translate(lx, legY);
      ctx.rotate(lx < 0 ? 0.08 : -0.08);
      ctx.beginPath();
      ctx.ellipse(0, -14, 16, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -2, 19, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = fur.light;
      ctx.fill();
      ctx.fillStyle = fur.base;
      ctx.restore();
    }
  }

  // kepala
  const headY = sleepingPose ? 58 : -90;
  const headR = cfg.headR;
  const earPerk = purring || mood === "happy" ? -0.32 : mood === "sad" ? 0.18 : 0;
  ctx.save();
  ctx.translate(0, headY);
  if (feeding) {
    const dip = Math.sin(Math.PI * Math.min(1, o.modeT / MODE_DURATION.feed)) * 16;
    ctx.translate(0, dip);
  }
  for (const side of [-1, 1]) {
    const ex = side * headR * 0.62;
    ctx.save();
    ctx.translate(ex, -4);
    ctx.rotate(side * earPerk);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * cfg.earH, -cfg.earH * 0.95);
    ctx.lineTo(side * cfg.earH * 0.55, -cfg.earH * 0.25);
    ctx.closePath();
    ctx.fillStyle = fur.base;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(side * cfg.earH * 0.62, -cfg.earH * 0.8);
    ctx.lineTo(side * cfg.earH * 0.3, -cfg.earH * 0.42);
    ctx.closePath();
    ctx.fillStyle = "#F7A8C4";
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fillStyle = fur.base;
  ctx.fill();
  if (fur.stripe) {
    ctx.strokeStyle = fur.stripe;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -6, headR * 0.8, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  if (o.pattern === "spot") {
    ctx.fillStyle = fur.dark;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(-headR * 0.42, -headR * 0.38, headR * 0.2, headR * 0.13, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(headR * 0.48, -headR * 0.22, headR * 0.15, headR * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (o.crown) {
    const crownY = -headR - 8;
    ctx.beginPath();
    ctx.moveTo(-16, crownY + 10);
    ctx.lineTo(-16, crownY + 2);
    ctx.lineTo(-6, crownY + 7);
    ctx.lineTo(0, crownY - 4);
    ctx.lineTo(6, crownY + 7);
    ctx.lineTo(16, crownY + 2);
    ctx.lineTo(16, crownY + 10);
    ctx.closePath();
    ctx.fillStyle = "#E8B34B";
    ctx.fill();
    ctx.strokeStyle = "#C8902F";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (o.halo) {
    ctx.beginPath();
    ctx.arc(0, -headR - 16, 18, 0, Math.PI * 2);
    ctx.strokeStyle = "#E8B34B";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  // wajah
  const eyeY = sleepingPose ? headY - 34 : headY + 6;
  const happy = mood === "happy" || purring;
  const eyeOpenFactorVal = sleepingPose ? 0 : eyeOpenFactor(o.t, o.mode);
  const lid =
    happy || sleepingPose
      ? 1
      : mood === "sad"
        ? 0.5
        : mood === "hungry"
          ? 0.35
          : mood === "dirty"
            ? 0.45
            : mood === "tired"
              ? 0.6
              : 1;
  const eyeSize = cfg.eyeSize * (sleepingPose ? 0.75 : lid) * eyeOpenFactorVal;
  const cxL = -cfg.headR * 0.45;
  const cxR = cfg.headR * 0.45;

  const drawEye = (cx: number) => {
    if (sleepingPose) {
      ctx.save();
      ctx.strokeStyle = "#3B2F3A";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, eyeY, eyeSize * 0.9, 0.35 * Math.PI, 0.65 * Math.PI);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (happy) {
      ctx.save();
      ctx.strokeStyle = "#3B2F3A";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, eyeY, eyeSize, 0.3 * Math.PI, 0.7 * Math.PI);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (mood === "sad") {
      ctx.save();
      ctx.strokeStyle = "#3B2F3A";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, eyeY, eyeSize, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (mood === "hungry") {
      ctx.save();
      ctx.strokeStyle = "#3B2F3A";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, eyeY, eyeSize, -0.2 * Math.PI, -0.8 * Math.PI);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(cx, eyeY, eyeSize, eyeSize * 2.1 * lid, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6FBF5A";
    ctx.beginPath();
    ctx.arc(cx, eyeY, eyeSize * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2E4A2A";
    ctx.beginPath();
    ctx.arc(cx, eyeY, eyeSize * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(cx + (mood === "sad" ? -0.8 : 0.6), eyeY - eyeSize * 0.5, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawEye(cxL);
  drawEye(cxR);

  // hidung & mulut
  ctx.fillStyle = "#F08BA0";
  ctx.beginPath();
  ctx.moveTo(-4.5, 23);
  ctx.lineTo(4.5, 23);
  ctx.lineTo(0, 28);
  ctx.closePath();
  ctx.fill();

  if (feeding) {
    // lidah keluar saat makan
    ctx.fillStyle = "#FF8FB3";
    ctx.beginPath();
    ctx.moveTo(-3, 40);
    ctx.quadraticCurveTo(0, 52, 3, 40);
    ctx.lineTo(3, 46);
    ctx.quadraticCurveTo(0, 54, -3, 46);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = "#3B2F3A";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (happy) {
    ctx.moveTo(-5, 40);
    ctx.quadraticCurveTo(0, 47, 5, 40);
  } else if (mood === "sad") {
    ctx.moveTo(-5, 42);
    ctx.quadraticCurveTo(0, 34, 5, 42);
  } else {
    ctx.moveTo(-5, 40);
    ctx.lineTo(5, 40);
  }
  ctx.stroke();

  // kumis
  if (!sleepingPose) {
    ctx.strokeStyle = "rgba(59, 47, 58, 0.35)";
    ctx.lineWidth = 1.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * (cfg.headR * 0.85), 16);
      ctx.lineTo(side * (cfg.headR * 1.6), 22);
      ctx.moveTo(side * (cfg.headR * 0.85), 30);
      ctx.lineTo(side * (cfg.headR * 1.6), 36);
      ctx.stroke();
    }
  }

  // blush
  const blushAlpha = mood === "sad" ? 0.15 : 0.35 + (mood === "happy" ? 0.25 : 0);
  ctx.fillStyle = `rgba(255, 158, 187, ${blushAlpha})`;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * (cfg.headR * 0.55), 34, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // --- aksesori ekstra (matahari terbit saat ultimate) ---
  ctx.restore();
}

function updateParticles(s: { particles: Particle[] }, dt: number) {
  const ps = s.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 40 * dt;
    p.rot += p.vr * dt;
    if (p.life > p.maxLife) ps.splice(i, 1);
  }
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  s: { mode: Mode; modeT: number; particles: Particle[] },
  props: PetCanvasProps,
  t: number
) {
  // Render style: PIXEL ART - gambar dim render di resolusi kecil lalu di-upscale
  // dengan imageSmoothingEnabled = false (pixelated / retro chunky pixels).
  const off = document.createElement("canvas");
  off.width = PIXEL_RES;
  off.height = PIXEL_RES;
  const octx = off.getContext("2d");
  if (octx) {
    const scale = PIXEL_RES / 360;
    octx.setTransform(
      scale,
      0,
      0,
      scale,
      PIXEL_RES / 2 - CAT_X * scale,
      PIXEL_RES / 2 - CAT_Y * scale
    );
    octx.imageSmoothingEnabled = false;
    if (!props.transparentBg) {
      const bgStops: Record<string, [string, string]> = {
        day: ["#FFF0F5", "#F6ECFF"],
        sunset: ["#FFE8D6", "#FFD9E3"],
        night: ["#3A315C", "#17122B"],
      };
      const [bgFrom, bgTo] = bgStops[props.bgTheme ?? "day"] ?? bgStops.day;
      const bg = octx.createRadialGradient(0, -20, 10, 0, -20, 200);
      bg.addColorStop(0, bgFrom);
      bg.addColorStop(1, bgTo);
      octx.fillStyle = bg;
      octx.fillRect(-220, -240, 440, 480);
      // background detail pixel (bintang kecil)
      octx.fillStyle = "#E8A0C4";
      for (let i = 0; i < 8; i++) {
        drawSparkle(octx, ((i * 53) % 90) - 12, ((i * 97) % 80) - 12, 2, "#E8A0C4");
      }
    }
    drawCat(octx, {
      stageIndex: props.stageIndex,
      fur: getFur(props.furColor),
      mood: props.mood,
      sleeping: props.sleeping,
      t,
      mode: s.mode,
      modeT: s.modeT,
      heartCollar: props.heartCollar,
      crown: props.crown,
      halo: props.halo,
      legendary: props.stageIndex >= 4 || props.halo,
      collarColor: props.collarColor,
      pattern: props.pattern,
    });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, PIXEL_RES, PIXEL_RES, 0, 0, width, height);
  }

  for (const p of s.particles) {
    const alpha = 1 - p.life / p.maxLife;
    if (p.type === "heart") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, alpha);
      drawHeart(ctx, 0, 0, p.size, p.color);
      ctx.restore();
    } else if (p.type === "sparkle") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, alpha);
      drawSparkle(ctx, 0, 0, p.size, p.color);
      ctx.restore();
    } else {
      ctx.save();
      ctx.font = `bold ${p.size * 2}px sans-serif`;
      ctx.fillStyle = "#8A63EF";
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillText("z", p.x, p.y);
      ctx.restore();
    }
  }
}

export default function PetCanvas(props: PetCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<{
    mode: Mode;
    modeT: number;
    particles: Particle[];
    raf: number;
    lastTs: number;
  }>({ mode: "idle", modeT: 0, particles: [], raf: -1, lastTs: 0 });

  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const s = stateRef.current;
    const p = propsRef.current;
    if (p.sleeping) {
      s.mode = "sleep";
      s.modeT = 0;
    } else if (p.action) {
      const map: Record<string, Mode> = {
        PET: "purr",
        FEED: "feed",
        PLAY: "play",
        CLEAN: "clean",
        SLEEP: "sleep",
        WAKE: "idle",
      };
      const m = map[p.action];
      if (m) {
        s.mode = m;
        s.modeT = 0;
      }
    }
  }, [props.action, props.sleeping]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 360;
    let height = 360;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(50, rect.width);
      height = Math.max(50, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const s = stateRef.current;
    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - s.lastTs) / 1000);
      s.lastTs = ts;
      s.modeT += dt;
      const dur = MODE_DURATION[s.mode];
      if (s.mode !== "sleep" && s.mode !== "idle" && s.modeT > dur) {
        s.mode = "idle";
        s.modeT = 0;
      }
      updateParticles(s, dt);
      drawFrame(ctx, width, height, s, propsRef.current, ts / 1000);
      s.raf = requestAnimationFrame(loop);
    };
    s.lastTs = performance.now();
    s.raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(s.raf);
      ro.disconnect();
    };
  }, []);

  const handlePointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = propsRef.current;
    if (p.sleeping) return;
    const s = stateRef.current;
    s.mode = "purr";
    s.modeT = 0;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 360;
    const y = ((e.clientY - rect.top) / rect.height) * 360;
    s.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 60,
      vy: -60 - Math.random() * 60,
      life: 0,
      maxLife: 1.4,
      size: 6 + Math.random() * 4,
      color: "#FF5C97",
      type: "heart",
      rot: 0,
      vr: (Math.random() - 0.5) * 8,
    });
    p.onAction?.("PET");
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointer}
      className="w-full h-full cursor-pointer touch-none select-none"
      style={{ aspectRatio: "1 / 1" }}
    />
  );
}
