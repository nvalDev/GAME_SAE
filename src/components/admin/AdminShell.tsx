"use client";

import { useState, type ReactNode } from "react";

/**
 * Navigasi sub-halaman Admin (satu section satu halaman, seperti
 * dashboard): Rekap Emosi · Musik · Lainnya (reset progres).
 * Semua section tetap terpasang di DOM (disembunyikan dengan `hidden`)
 * supaya state form di dalamnya tidak hilang saat berpindah section.
 * Section aktif disimpan di URL (?section=...) dan parameter lain
 * (mis. ?month= dari MonthPicker) selalu dipertahankan.
 */
type SectionKey = "rekap" | "musik" | "lainnya";

const SECTIONS: Array<{ key: SectionKey; label: string; glyph: string }> = [
  { key: "rekap", label: "Rekap Emosi", glyph: "♥" },
  { key: "musik", label: "Musik", glyph: "♪" },
  { key: "lainnya", label: "Lainnya", glyph: "⚠" },
];

function sectionFromUrl(): SectionKey {
  try {
    const t = new URLSearchParams(window.location.search).get("section");
    return SECTIONS.some((s) => s.key === t) ? (t as SectionKey) : "rekap";
  } catch {
    return "rekap";
  }
}

export default function AdminShell({
  rekap,
  musik,
  lainnya,
}: {
  rekap: ReactNode;
  musik: ReactNode;
  lainnya: ReactNode;
}) {
  const [section, setSection] = useState<SectionKey>(() =>
    typeof window === "undefined" ? "rekap" : sectionFromUrl()
  );

  const go = (k: SectionKey) => {
    setSection(k);
    try {
      const params = new URLSearchParams(window.location.search);
      params.set("section", k);
      window.history.replaceState(null, "", `?${params.toString()}`);
    } catch {
      // abaikan — navigasi section tetap jalan tanpa URL
    }
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <nav
        aria-label="Bagian admin"
        className="room-shelf p-2.5 animate-fade-in-up"
      >
        <div className="flex gap-2 overflow-x-auto overscroll-contain pb-0.5">
          {SECTIONS.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => go(s.key)}
              aria-current={section === s.key ? "page" : undefined}
              data-active={section === s.key}
              className="room-door font-pixel text-[8px] sm:text-[9px] px-3 sm:px-4 py-2.5 leading-relaxed whitespace-nowrap"
            >
              <span className="opacity-60 mr-1.5">0{i + 1}</span>
              {s.glyph} {s.label.toUpperCase()}
            </button>
          ))}
        </div>
      </nav>

      <div hidden={section !== "rekap"} className="space-y-6">
        {rekap}
      </div>
      <div hidden={section !== "musik"}>{musik}</div>
      <div hidden={section !== "lainnya"}>{lainnya}</div>
    </>
  );
}
