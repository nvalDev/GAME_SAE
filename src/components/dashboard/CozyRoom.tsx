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
 * lantai kayu di bawah. Layout ini sengaja asimetris — bukan header tengah
 * + nav tombol pipih + tumpukan kartu yang seragam.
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
      <header className="room-sign px-3 sm:px-5 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden
            className="room-tag bg-[#FFF8EC] w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center flex-none"
          >
            <span className="font-pixel text-[#EE6B98] text-sm sm:text-base leading-none">
              ⌂
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="font-pixel pixel-title-shadow text-[#FFF8EC] text-[13px] sm:text-[20px] leading-[1.5]">
              EMENG CAT CARE
            </h1>
            <p className="font-pixel-body text-lg sm:text-xl leading-none text-[#FFF3E2]">
              Rawat kucingmu, pelan-pelan aja ya ♥
            </p>
          </div>
        </div>
        {headerActions && (
          <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
        )}
      </header>

      {/* Dinding + pintu navigasi + isi ruangan */}
      <div className="room-wall grid lg:grid-cols-[196px_minmax(0,1fr)]">
        <aside className="border-b-4 lg:border-b-0 lg:border-r-4 border-[#33263A] p-3 sm:p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="pixel-micro text-[#8C5834]">PINTU RUANGAN</p>
            <span className="font-pixel-body text-base leading-none text-[#8C5834]">
              {String(pages.findIndex((p) => p.key === activePage) + 1).padStart(2, "0")}/
              {String(pages.length).padStart(2, "0")}
            </span>
          </div>

          <nav aria-label="Halaman-halaman" className="overflow-x-auto overscroll-contain pb-1">
            <div className="flex lg:flex-col gap-2 min-w-max lg:min-w-0">
              {pages.map((p, i) => {
                const active = activePage === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onNavigate(p.key)}
                    aria-current={active ? "page" : undefined}
                    data-active={active}
                    className="room-door flex items-center gap-2.5 px-3 py-2.5 text-left w-full lg:w-auto"
                  >
                    <span
                      aria-hidden
                      className="font-pixel text-[11px] w-6 flex-none text-center leading-none"
                    >
                      {p.glyph}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="font-pixel block text-[8px] leading-relaxed whitespace-nowrap">
                        {p.label.toUpperCase()}
                      </span>
                      <span className="font-pixel-body block text-[13px] leading-none opacity-80 whitespace-nowrap">
                        {active ? "★ sedang dibuka" : `pintu ${String(i + 1).padStart(2, "0")}`}
                      </span>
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

          {/* Catatan kecil & tanaman pot di sudut ruangan (desktop saja) */}
          <div className="hidden lg:block mt-auto pt-4 space-y-4">
            <div className="room-note px-3 py-3 text-center">
              <p className="font-pixel text-[8px] text-[#B83E69] leading-relaxed">
                NO PRESSURE YA ♥
              </p>
              <p className="font-pixel-body text-base leading-tight text-[#7D677C] mt-1">
                pelan-pelan aja... kucingmu di sini aja, nggak ada yang dikejar ♥
              </p>
            </div>
            <div className="room-plant mx-auto" aria-hidden>
              <span className="room-plant-leaf" style={{ left: 20, top: 2, width: 12, height: 24 }} />
              <span className="room-plant-leaf" style={{ left: 4, top: 14, width: 20, height: 12 }} />
              <span className="room-plant-leaf" style={{ left: 28, top: 12, width: 20, height: 12 }} />
              <span className="room-plant-pot" />
            </div>
          </div>
        </aside>

        <main className="p-3 sm:p-5 lg:p-6 min-w-0">{children}</main>
      </div>

      {/* Papan lantai kayu */}
      <div aria-hidden className="room-floor h-5 sm:h-6" />
    </div>
  );
}
