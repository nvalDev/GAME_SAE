"use client";

import { notifyExternalAudio } from "./sounds";

/**
 * Suara hujan lembut yang disintesis di browser (tanpa file audio):
 * noise merah muda melewati lowpass + hembusan pelan. Dipakai untuk
 * mode santai/cozy dan memberi sinyal ducking ke MusicProvider.
 */
let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let gain: GainNode | null = null;
let active = false;

export function isAmbientOn(): boolean {
  return active;
}

export function startAmbient(): boolean {
  if (active) {
    if (ctx?.state === "suspended") void ctx.resume();
    return true;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    ctx ??= new AudioCtx();
    if (ctx.state === "suspended") void ctx.resume();

    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.055;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 850;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start();
    g.gain.setTargetAtTime(0.16, ctx.currentTime, 0.8);

    source = src;
    gain = g;
    active = true;
    notifyExternalAudio(true);
    return true;
  } catch {
    return false;
  }
}

export function stopAmbient(): void {
  if (!active) return;
  active = false;
  notifyExternalAudio(false);
  try {
    if (gain && ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    const old = source;
    window.setTimeout(() => {
      try {
        old?.stop();
        old?.disconnect();
      } catch {
        // abaikan
      }
    }, 600);
  } catch {
    // abaikan
  }
  source = null;
  gain = null;
}
