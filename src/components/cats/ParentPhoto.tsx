"use client";

import { catPhotoSrc, type CatWho } from "@/lib/catSprites";
import { useAssetVersion } from "@/components/cats/CatSprite";

/**
 * Foto profil orang tua kucing dengan dukungan pembaruan langsung
 * setelah kustomisasi (tanpa refresh halaman, via ?v=<versi>).
 */
export default function ParentPhoto({
  who,
  className = "",
}: {
  who: CatWho;
  className?: string;
}) {
  const version = useAssetVersion(`photo-${who}`);
  const base = catPhotoSrc(who);
  const src = version ? `${base}?v=${version}` : base;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`Foto ${who === "sae" ? "SAE" : "Daniel"}`}
      draggable={false}
      className={className}
    />
  );
}
