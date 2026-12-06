"use client";

import { useState, type ReactNode } from "react";

/**
 * Navigasi sub-halaman Admin (satu section satu halaman, seperti
 * dashboard): Rekap Emosi · Musik · Chat · Lainnya (reset progres).
 * Semua section tetap terpasang di DOM (disembunyikan dengan `hidden`)
 * supaya state form di dalamnya tidak hilang saat berpindah section.
 * Section aktif disimpan di URL (?section=...) dan parameter lain
 * (mis. ?month= dari MonthPicker) selalu dipertahankan.
 */
type SectionKey = "rekap" | "musik" | "chat" | "lainnya";

const SECTIONS: Array<{ key: SectionKey; label: string; glyph: string }> = [
  { key: "rekap", label: "Rekap Emosi", glyph: "♥" },
  { key: "musik", label: "Musik", glyph: "♪" },
  { key: "chat", label: "Chat", glyph: "✉" },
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
  chat,
  lainnya,
}: {
  rekap: ReactNode;
  musik: ReactNode;
  chat: ReactNode;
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
        className="sticky top-2 z-40 overflow-x-auto overscroll-contain pb-0.5"
      >
        <div className="flex gap-1.5 sm:gap-2 justify-start sm:justify-center min-w-max sm:min-w-0 px-0.5">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => go(s.key)}
              aria-current={section === s.key ? "page" : undefined}
              className={`pixel-btn font-pixel text-[9px] sm:text-[10px] px-3 sm:px-4 py-2.5 sm:py-3 leading-relaxed whitespace-nowrap ${
                section === s.key
                  ? "bg-[#FF5C97] text-white"
                  : "bg-white text-[#D94F7C]"
              }`}
            >
              {s.glyph} {s.label.toUpperCase()}
            </button>
          ))}
        </div>
      </nav>

      <div hidden={section !== "rekap"} className="space-y-6">
        {rekap}
      </div>
      <div hidden={section !== "musik"}>{musik}</div>
      <div hidden={section !== "chat"}>{chat}</div>
      <div hidden={section !== "lainnya"}>{lainnya}</div>
    </>
  );
}
