/**
 * Sprite kucing milik Daniel & SAE dengan berbagai ekspresi.
 *
 * File asli di folder `assets/` proyek:
 *   kucing_daniel(senang|blush|lapar|tidur).png
 *   kucing_sae(senang|blush|lapar|tidur).png
 * sudah dinormalisasi ke `public/assets/cats/{siapa}-{ekspresi}.png`
 * (kanvas 512x512, transparan, URL aman tanpa tanda kurung).
 */

export type CatWho = "daniel" | "sae";
export type CatExpression = "senang" | "blush" | "lapar" | "tidur" | "sedih" | "malu";

export const CAT_EXPRESSION_LABEL: Record<CatExpression, string> = {
  senang: "SENANG ♥",
  blush: "BLUSH...",
  lapar: "LAPAR!",
  tidur: "TIDUR Zzz",
  sedih: "SEDIH... ☂",
  malu: "MALU ✿",
};

export function catSpriteSrc(who: CatWho, expression: CatExpression): string {
  // Route penyaji: aset kustom dari DB (BYTEA) bila ada, fallback sprite bawaan.
  return `/api/cat-asset/${who}/${expression}`;
}

/** Foto orang tua kucing (crop kotak fokus wajah, dari assets/*.jpeg). */
export function catPhotoSrc(who: CatWho): string {
  return `/api/cat-asset/${who}/photo`;
}

/**
 * Tentukan siapa pemilik sprite dari data user (nama/email).
 * Akun seed: Daniel (daniel@gmail.com) & SAE (sae@gmail.com).
 */
export function catWhoFromUser(
  user: { name?: string | null; email?: string | null } | null | undefined
): CatWho | null {
  if (!user) return null;
  const haystack = `${user.name ?? ""} ${user.email ?? ""}`.toLowerCase();
  if (haystack.includes("daniel")) return "daniel";
  if (haystack.includes("sae")) return "sae";
  return null;
}

export interface CatCondition {
  /** Pet sedang tidur? */
  sleeping?: boolean;
  /** Mood pet: happy | calm | sad | lonely | overfull | hungry | dirty | tired | sleeping | loading */
  mood?: string;
  /** Nilai hunger 0-100 (untuk deteksi lapar tanpa mood string). */
  hunger?: number;
  /** Aksi terakhir yang sedang berlangsung: PET | FEED | PLAY | CLEAN | SLEEP | WAKE */
  action?: string;
  /** Pemilik sprite sedang offline (dipakai untuk avatar pasangan). */
  offline?: boolean;
}

/**
 * Petakan kondisi game -> ekspresi sprite kucing.
 *
 * Urutan prioritas:
 * 1. Offline / tidur / aksi SLEEP        -> tidur
 * 2. Baru saja diberi makan / main / bangun -> senang
 * 3. Dielus (PET): versi SAE blush (malu-malu), versi Daniel senang
 * 4. Sehabis dimandikan (CLEAN)           -> blush
 * 5. Lapar (mood hungry / hunger < 25)    -> lapar
 * 6. Sedih / lelah / kotor                -> blush
 *    (sprite "blush" SAE memang malu/sedih; versi Daniel grumpy/marah —
 *     keduanya cocok untuk kondisi tidak nyaman)
 * 7. Default                              -> senang
 */
export function expressionForCat(who: CatWho, cond: CatCondition): CatExpression {
  const action = cond.action?.toUpperCase();
  if (cond.offline || cond.sleeping || action === "SLEEP") return "tidur";
  if (action === "FEED" || action === "PLAY" || action === "WAKE") return "senang";
  if (action === "PET") return who === "sae" ? "blush" : "senang";
  if (action === "CLEAN") return "blush";
  // Kesepian (ditinggal berjam-jam) memakai ekspresi sedih yang sesungguhnya,
  // didahulukan dari fallback lapar di bawah.
  if (cond.mood === "lonely") {
    return "sedih";
  }
  if (cond.mood === "hungry" || (cond.hunger !== undefined && cond.hunger < 25)) {
    return "lapar";
  }
  if (cond.mood === "overfull") {
    return "blush";
  }
  if (cond.mood === "sad" || cond.mood === "tired" || cond.mood === "dirty") {
    return "blush";
  }
  return "senang";
}
