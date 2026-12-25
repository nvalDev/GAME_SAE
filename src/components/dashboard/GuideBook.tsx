"use client";

import { useState } from "react";
import CatSprite from "@/components/cats/CatSprite";
import { CAPSULE_DURATIONS } from "@/lib/constants";
import { STAMPS, type StampKey, type StampMap } from "@/lib/guide";
import type { ActionType } from "./ActionButtons";

type Chapter = "rawat" | "botol" | "suasana" | "rahasia";

const CHAPTERS: { key: Chapter; glyph: string; label: string }[] = [
  { key: "rawat", glyph: "♥", label: "RAWAT" },
  { key: "botol", glyph: "◈", label: "BOTOL" },
  { key: "suasana", glyph: "☀", label: "SUASANA" },
  { key: "rahasia", glyph: "?", label: "CAP" },
];

const CARE: { type: ActionType; glyph: string; label: string }[] = [
  { type: "PET", glyph: "♥", label: "ELUS" },
  { type: "FEED", glyph: "◆", label: "MAKAN" },
  { type: "PLAY", glyph: "★", label: "MAIN" },
  { type: "CLEAN", glyph: "●", label: "MANDI" },
  { type: "SLEEP", glyph: "☾", label: "TIDUR" },
];

function Stamp({ on }: { on?: boolean }) {
  return (
    <span
      aria-hidden
      className={`font-pixel text-[8px] leading-none ${
        on ? "text-[#2F9A70]" : "text-[#D8C6B4]"
      }`}
    >
      {on ? "✓" : "○"}
    </span>
  );
}

/**
 * Buku catatan interaktif: bukan teks panduan, melainkan buku cap yang
 * terbuka saat pemain benar-benar mencoba tiap fitur di game.
 */
export default function GuideBook({
  stamps,
  onStamp,
  onTryAction,
  onComposeBottle,
  onToggleMeTime,
  meTimeActive,
  theme,
  onSetTheme,
  ambientOn,
  onToggleAmbient,
  cozyMode,
  onToggleCozy,
  musicOn,
  onToggleMusic,
  onOpenAchievements,
}: {
  stamps: StampMap;
  onStamp: (key: StampKey) => void;
  onTryAction: (a: ActionType) => void;
  onComposeBottle: (days: number) => void;
  onToggleMeTime: () => void;
  meTimeActive: boolean;
  theme: "day" | "sunset" | "night";
  onSetTheme: (t: "day" | "sunset" | "night") => void;
  ambientOn: boolean;
  onToggleAmbient: () => void;
  cozyMode: boolean;
  onToggleCozy: () => void;
  musicOn: boolean;
  onToggleMusic: () => void;
  onOpenAchievements: () => void;
}) {
  const [chapter, setChapter] = useState<Chapter>("rawat");
  const [peek, setPeek] = useState(false);
  const done = STAMPS.filter((s) => stamps[s.key]).length;
  const pct = Math.round((done / STAMPS.length) * 100);

  return (
    <div className="guide-book animate-fade-in-up">
      {/* Judul & progres cap */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span aria-hidden className="font-pixel text-[#B83E69] text-xs">▤</span>
          <h2 className="font-pixel text-[10px] sm:text-xs text-[#8C5834] leading-relaxed">
            BUKU CATATAN
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-20 h-3 border-2 border-[#33263A] bg-[#FFF8EC] overflow-hidden" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={STAMPS.length} aria-label="Cap terkumpul">
            <div className="h-full bg-[#FF5C97] transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-pixel text-[9px] text-[#B83E69] leading-none">{done}/{STAMPS.length}</span>
        </div>
      </div>

      {/* Tab kertas yang menjorok */}
      <nav aria-label="Bab panduan" className="flex gap-1.5 px-3 sm:px-4 overflow-x-auto pb-0">
        {CHAPTERS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setChapter(c.key)}
            aria-current={chapter === c.key ? "page" : undefined}
            data-active={chapter === c.key}
            className="guide-tab font-pixel text-[8px] px-3 py-2 leading-none whitespace-nowrap"
          >
            {c.glyph} {c.label}
          </button>
        ))}
      </nav>

      <div className="guide-page px-3 sm:px-4 py-3 sm:py-4">
        {/* BAB 1 — RAWAT */}
        {chapter === "rawat" && (
          <div className="guide-spread">
            <div className="guide-diagram p-3 flex flex-col items-center justify-between">
              <div className="relative w-36 sm:w-44">
                <CatSprite who="sae" expression="senang" frameless />
                <button
                  type="button"
                  onClick={() => onStamp("boop")}
                  title="Boop hidung"
                  aria-label="Coba boop hidung"
                  className="guide-hotspot absolute top-[18%] left-1/2 -translate-x-1/2"
                >
                  ◔
                </button>
                <button
                  type="button"
                  onClick={() => onStamp("pet")}
                  title="Elus badan"
                  aria-label="Coba elus badan"
                  className="guide-hotspot absolute top-[56%] left-[54%]"
                >
                  ♥
                </button>
                <button
                  type="button"
                  onClick={() => onStamp("zoomies")}
                  title="Double-tap = zoomies"
                  aria-label="Coba zoomies"
                  className="guide-hotspot absolute top-[82%] right-[18%]"
                >
                  ✦
                </button>
              </div>
              <div className="flex gap-1.5 mt-2">
                <button type="button" onClick={() => onStamp("call")} className="guide-chip">
                  ♪ Panggil <Stamp on={stamps.call} />
                </button>
                <button type="button" onClick={() => onStamp("yarn")} className="guide-chip">
                  ◉ Benang <Stamp on={stamps.yarn} />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <p className="pixel-micro text-[#B83E69]">♥ LIMA TOMBOL RAWAT</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CARE.map((c) => (
                  <button
                    key={c.type}
                    type="button"
                    onClick={() => onTryAction(c.type)}
                    className="guide-sticker"
                    title={`Coba ${c.label.toLowerCase()} di panggung`}
                  >
                    <span aria-hidden className="font-pixel text-lg leading-none">{c.glyph}</span>
                    <span className="font-pixel text-[8px] leading-none">{c.label}</span>
                    <Stamp on={stamps[c.type.toLowerCase() as StampKey]} />
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {["1", "2", "3", "4", "5"].map((k) => (
                  <kbd key={k} className="guide-key">{k}</kbd>
                ))}
                <span className="font-pixel-body text-base text-[#8A6F80] ml-1">· 2× hidung = ✦</span>
              </div>
            </div>
          </div>
        )}

        {/* BAB 2 — BOTOL & KARDUS */}
        {chapter === "botol" && (
          <div className="guide-spread">
            <div className="guide-diagram p-3 flex flex-col items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setPeek((v) => !v)}
                title="Intip botol"
                aria-label="Intip botol"
                className={`guide-bottle ${peek ? "guide-bottle--open" : "capsule-shine"}`}
              >
                <span className="font-pixel text-xs">{peek ? "♥" : "◈"}</span>
              </button>
              <div className="flex gap-1.5">
                {CAPSULE_DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onComposeBottle(d)}
                    className="guide-chip"
                    title={`Tulis botol ${d} hari`}
                  >
                    {d}h <Stamp on={stamps.bottle} />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <p className="pixel-micro text-[#7B68C9]">☾ KARDUS ME-TIME</p>
              <div className="guide-box" aria-hidden>
                <div className="w-20 -mb-1"><CatSprite who="sae" expression="senang" frameless /></div>
                <div className="w-full h-12 bg-[#C98A5A] border-[3px] border-[#33263A] flex items-center justify-center">
                  <span className="font-pixel text-[#7C4A26] text-sm">♥</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { onToggleMeTime(); onStamp("metime"); }}
                aria-pressed={meTimeActive}
                className={`pixel-btn font-pixel text-[8px] px-3 py-2 leading-none w-full ${
                  meTimeActive ? "bg-[#8C7BE3] text-white" : "bg-white text-[#7B68C9]"
                }`}
              >
                ☾ {meTimeActive ? "SELESAI" : "ME-TIME"} <Stamp on={stamps.metime} />
              </button>
            </div>
          </div>
        )}

        {/* BAB 3 — SUASANA */}
        {chapter === "suasana" && (
          <div className="space-y-3">
            <p className="pixel-micro text-[#8A63EF]">☀ SUASANA RUANGAN</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "day", glyph: "☀" },
                  { key: "sunset", glyph: "◐" },
                  { key: "night", glyph: "☾" },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => { onSetTheme(t.key); onStamp("theme"); }}
                  aria-pressed={theme === t.key}
                  data-active={theme === t.key}
                  className={`guide-swatch ${t.key}`}
                >
                  <span aria-hidden className="font-pixel text-xl leading-none">{t.glyph}</span>
                  <span className="font-pixel text-[7px] leading-none uppercase">{t.key}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => { onToggleAmbient(); onStamp("rain"); }}
                aria-pressed={ambientOn}
                className={`guide-sticker ${ambientOn ? "guide-sticker--on" : ""}`}
              >
                <span aria-hidden className="font-pixel text-lg">♧</span>
                <span className="font-pixel text-[7px]">HUJAN</span>
                <Stamp on={stamps.rain} />
              </button>
              <button
                type="button"
                onClick={() => { onToggleCozy(); onStamp("cozy"); }}
                aria-pressed={cozyMode}
                className={`guide-sticker ${cozyMode ? "guide-sticker--on" : ""}`}
              >
                <span aria-hidden className="font-pixel text-lg">☽</span>
                <span className="font-pixel text-[7px]">COZY</span>
                <Stamp on={stamps.cozy} />
              </button>
              <button
                type="button"
                onClick={() => { if (!musicOn) { onToggleMusic(); onStamp("music"); } }}
                aria-pressed={musicOn}
                className={`guide-sticker ${musicOn ? "guide-sticker--on" : ""}`}
              >
                <span aria-hidden className="font-pixel text-lg">♫</span>
                <span className="font-pixel text-[7px]">MUSIK</span>
                <Stamp on={stamps.music} />
              </button>
            </div>
          </div>
        )}

        {/* BAB 4 — KOLEKSI CAP */}
        {chapter === "rahasia" && (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {STAMPS.map((s) => (
                <div
                  key={s.key}
                  title={stamps[s.key] ? s.title : "?"}
                  className={`guide-stamp ${stamps[s.key] ? "guide-stamp--on" : ""}`}
                >
                  <span aria-hidden className="font-pixel text-base leading-none">
                    {stamps[s.key] ? s.glyph : "?"}
                  </span>
                  <span className="font-pixel-body text-sm leading-none truncate">
                    {stamps[s.key] ? s.title : "—"}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {["1", "2", "3", "4", "5", "ESC"].map((k) => (
                  <kbd key={k} className="guide-key">{k}</kbd>
                ))}
              </div>
              <button type="button" onClick={onOpenAchievements} className="guide-chip">
                ★ Pencapaian
              </button>
            </div>
            {done === STAMPS.length && (
              <div className="text-center pt-1">
                <span className="font-pixel text-[10px] text-[#B83E69] border-[3px] border-[#FF5C97] bg-[#FFF0F6] px-3 py-2 inline-block shadow-[3px_3px_0_#FF5C97]">
                  ♥ SEMUA CAP TERKUMPUL ♥
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
