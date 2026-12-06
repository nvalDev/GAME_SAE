"use client";

import { useSyncExternalStore } from "react";
import {
  catSpriteSrc,
  CAT_EXPRESSION_LABEL,
  type CatExpression,
  type CatWho,
} from "@/lib/catSprites";

/**
 * Store versi aset — saat foto/sprite diganti lewat kustomisasi,
 * komponen terkait memperbarui tampilannya TANPA refresh halaman
 * (cukup tambahkan ?v=<versi> pada URL gambarnya).
 */
const assetVersions = new Map<string, number>();
const assetListeners = new Set<() => void>();

export function bumpAssetVersion(key: string) {
  assetVersions.set(key, Date.now());
  assetListeners.forEach((listener) => listener());
}

function subscribeAssets(callback: () => void) {
  assetListeners.add(callback);
  return () => {
    assetListeners.delete(callback);
  };
}

export function useAssetVersion(key: string): number {
  return useSyncExternalStore(
    subscribeAssets,
    () => assetVersions.get(key) ?? 0,
    () => 0
  );
}

/**
 * Preview sprite kucing dalam frame pixel.
 * - Latar checkerboard pastel agar transparansi sprite menyatu dengan UI
 * - `image-rendering: pixelated` via kelas .pixel-img (tetap tajam saat diperbesar)
 * - Animasi bobbing pelan hanya untuk ekspresi senang
 */
export default function CatSprite({
  who,
  expression,
  label,
  showExpressionLabel = false,
  className = "",
  frameless = false,
  flip = false,
}: {
  who: CatWho;
  expression: CatExpression;
  /** Nama yang ditampilkan di bawah frame, mis. "KUCING SAE" */
  label?: string;
  showExpressionLabel?: boolean;
  className?: string;
  /** Tanpa frame pixel — sprite transparan langsung di atas scene/background. */
  frameless?: boolean;
  /** Mirror horizontal (dipakai kucing SAE agar menghadap ke tengah/Daniel). */
  flip?: boolean;
}) {
  const version = useAssetVersion(`${who}-${expression}`);
  const baseSrc = catSpriteSrc(who, expression);
  const src = version ? `${baseSrc}?v=${version}` : baseSrc;
  const alt =
    who === "sae"
      ? `Kucing SAE — ${CAT_EXPRESSION_LABEL[expression]}`
      : `Kucing Daniel — ${CAT_EXPRESSION_LABEL[expression]}`;

  return (
    <figure className={className}>
      {frameless ? (
        <div
          className="relative aspect-square w-full"
          style={flip ? { transform: "scaleX(-1)" } : undefined}
        >
          {/* bayangan lantai pixel */}
          <div
            aria-hidden
            className="absolute left-1/2 bottom-[6%] h-[7%] w-[62%] -translate-x-1/2 bg-[#4A3B47]/25"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            draggable={false}
            className={`pixel-img absolute inset-0 h-full w-full object-contain p-[4%] select-none ${
              expression === "senang" ? "pixel-drift" : ""
            }`}
          />
        </div>
      ) : (
        <div
          className="pixel-frame relative aspect-square w-full overflow-hidden"
          style={flip ? { transform: "scaleX(-1)" } : undefined}
        >
          {/* latar checkerboard pixel di belakang sprite transparan */}
          <div className="pixel-bg absolute inset-0" aria-hidden />
          {/* bayangan lantai pixel */}
          <div
            aria-hidden
            className="absolute left-1/2 bottom-[9%] h-[7%] w-[58%] -translate-x-1/2 bg-[#4A3B47]/20"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            draggable={false}
            className={`pixel-img absolute inset-0 h-full w-full object-contain p-[6%] select-none ${
              expression === "senang" ? "pixel-drift" : ""
            }`}
          />
        </div>
      )}
      {(label || showExpressionLabel) && (
        <figcaption className="mt-2 text-center leading-none">
          {label && (
            <span className="font-pixel block text-[9px] text-[#4A3B47]">{label}</span>
          )}
          {showExpressionLabel && (
            <span className="font-pixel-body block text-lg text-[#D94F7C]">
              {CAT_EXPRESSION_LABEL[expression]}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}
