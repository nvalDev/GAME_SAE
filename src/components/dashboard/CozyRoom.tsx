"use client";

import type { ReactNode } from "react";

export interface RoomPage<T extends string> {
  key: T;
  label: string;
  glyph: string;
}

/**
 * Bingkai "Cozy Pixel Room": papan nama kayu di atas, pintu-pintu ruangan
 * di sisi kiri (horizontal di HP), dinding wallpaper di tengah, dan papan
 * lantai kayu di bawah. Navigasi sengaja hanya ikon + satu kata agar
 * panggung tetap jadi fokus utama.
 */
export default function CozyRoom<T extends string>({
  pages,
  activePage,
  onNavigate,
  musicOn,
  headerActions,
  children,
}: {
  pages: RoomPage<T>[];
  activePage: T;
  onNavigate: (page: T) => void;
  musicOn: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="room-shell mx-auto w-full max-w-[1440px]">
      {/* Papan nama ruangan */}
      <header className="room-sign px-3 sm:px-5 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            aria-hidden
            className="room-tag bg-[#FFF8EC] w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center flex-none"
          >
            <span className="font-pixel text-[#EE6B98] text-sm leading-none">
              ⌂
            </span>
          </div>
          <h1 className="font-pixel pixel-title-shadow text-[#FFF8EC] text-[12px] sm:text-[18px] leading-[1.5] truncate">
            EMENG CAT CARE
          </h1>
        </div>
        {headerActions && (
          <div className="flex flex-wrap items-center gap-1.5">{headerActions}</div>
        )}
      </header>

      {/* Dinding + pintu navigasi + isi ruangan */}
      <div className="room-wall grid lg:grid-cols-[140px_minmax(0,1fr)]">
        <aside className="border-b-4 lg:border-b-0 lg:border-r-4 border-[#33263A] p-2.5 sm:p-3 flex flex-col min-w-0">
          <nav aria-label="Halaman-halaman" className="room-nav overflow-x-auto overscroll-contain pb-1">
            <div className="flex lg:flex-col gap-1.5 min-w-max lg:min-w-0">
              {pages.map((p) => {
                const active = activePage === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onNavigate(p.key)}
                    aria-current={active ? "page" : undefined}
                    data-active={active}
                    title={p.label}
                    className="room-door flex items-center justify-center lg:justify-start gap-2 px-3 py-2 text-left"
                  >
                    <span
                      aria-hidden
                      className="font-pixel text-[11px] w-5 flex-none text-center leading-none"
                    >
                      {p.glyph}
                    </span>
                    <span className="font-pixel block text-[8px] leading-relaxed whitespace-nowrap">
                      {p.label.toUpperCase()}
                    </span>
                    {p.key === "musik" && musicOn && (
                      <span
                        aria-label="musik sedang jalan"
                        className="room-led flex-none"
                        data-on="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Tanaman pot pixel di sudut ruangan (desktop saja) */}
          <div className="hidden lg:flex mt-auto pt-6 justify-center">
            <div className="room-plant" aria-hidden>
              <span className="room-plant-leaf" style={{ left: 20, top: 2, width: 12, height: 24 }} />
              <span className="room-plant-leaf" style={{ left: 4, top: 14, width: 20, height: 12 }} />
              <span className="room-plant-leaf" style={{ left: 28, top: 12, width: 20, height: 12 }} />
              <span className="room-plant-pot" />
            </div>
          </div>
        </aside>

        <main className="p-2.5 sm:p-4 lg:p-5 min-w-0">{children}</main>
      </div>

      {/* Papan lantai kayu */}
      <div aria-hidden className="room-floor h-4 sm:h-5" />
    </div>
  );
}
