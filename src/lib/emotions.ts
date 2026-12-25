import type { CatExpression, CatWho } from "./catSprites";

/**
 * Emosi pada love-note — dipakai untuk:
 *  - ekspresi sprite kucing pengirim di panggung
 *  - level emosi hari ini per pemain
 *  - rekap grafik bulanan di halaman admin (+ PDF)
 */

export const NOTE_EMOTIONS = ["senang", "sedih", "capek", "malu"] as const;
export type NoteEmotion = (typeof NOTE_EMOTIONS)[number];

export interface EmotionMeta {
  label: string;
  glyph: string;
  color: string;
  /** Latar bubble solid (pekat, tidak transparan) */
  bg: string;
  score: number;
  sprite: CatExpression;
}

export const EMOTION_META: Record<NoteEmotion, EmotionMeta> = {
  senang: { label: "Senang", glyph: "♥", color: "#FF5C97", bg: "#FFE0EE", score: 2, sprite: "senang" },
  sedih: { label: "Sedih", glyph: "☂", color: "#4FA3E0", bg: "#DCEEFF", score: -1, sprite: "sedih" },
  capek: { label: "Capek", glyph: "☾", color: "#8A63EF", bg: "#E9E2FF", score: -2, sprite: "tidur" },
  malu: { label: "Malu", glyph: "✿", color: "#FF8F5E", bg: "#FFE8D6", score: 1, sprite: "malu" },
};

/**
 * Sprite per emosi untuk kucing SAE. Khusus malu: kucing SAE memakai file
 * "blush" bawaannya (memang sudah malu-malu). Fallback lama untuk who lain
 * tetap dipertahankan agar aset legacy tidak rusak.
 */
export function spriteForEmotion(who: CatWho, emotion: NoteEmotion): CatExpression {
  switch (emotion) {
    case "senang":
      return "senang";
    case "sedih":
      return "sedih";
    case "capek":
      return "tidur";
    case "malu":
      return who === "daniel" ? "malu" : "blush";
  }
}

/** Nama file sprite untuk emosi tertentu (dipakai upload kustomisasi). */
export function spriteFileForEmotion(who: CatWho, emotion: NoteEmotion): string {
  return `${who}-${spriteForEmotion(who, emotion)}.png`;
}

export function isNoteEmotion(v: unknown): v is NoteEmotion {
  return typeof v === "string" && (NOTE_EMOTIONS as readonly string[]).includes(v);
}

export function emptyEmotionCounts(): Record<NoteEmotion, number> {
  return { senang: 0, sedih: 0, capek: 0, malu: 0 };
}

export function emotionTotal(counts: Record<string, number>): number {
  return NOTE_EMOTIONS.reduce((acc, e) => acc + (counts[e] ?? 0), 0);
}

/** Skor rata-rata emosi: senang +2, malu +1, sedih -1, capek -2. */
export function emotionAvgScore(counts: Record<string, number>): number {
  const total = emotionTotal(counts);
  if (total === 0) return 0;
  const sum = NOTE_EMOTIONS.reduce(
    (acc, e) => acc + (counts[e] ?? 0) * EMOTION_META[e].score,
    0
  );
  return sum / total;
}

/** Emosi terbanyak; seri diprioritaskan senang > malu > sedih > capek. */
export function dominantEmotion(counts: Record<string, number>): NoteEmotion | null {
  if (emotionTotal(counts) === 0) return null;
  const priority: NoteEmotion[] = ["senang", "malu", "sedih", "capek"];
  let best: NoteEmotion = "senang";
  for (const e of priority) {
    if ((counts[e] ?? 0) > (counts[best] ?? 0)) best = e;
  }
  return best;
}

/** Level keaktifan emosi hari ini berdasarkan total catatan. */
export function emotionLevel(total: number): string {
  if (total <= 0) return "BELUM ADA";
  if (total <= 2) return "RINGAN";
  if (total <= 5) return "SEDANG";
  return "TINGGI";
}

export interface EmotionSummary {
  counts: Record<NoteEmotion, number>;
  total: number;
  dominant: NoteEmotion | null;
  level: string;
  avgScore: number;
}

export function summarizeEmotions(counts: Record<string, number>): EmotionSummary {
  const normalized = {
    senang: counts.senang ?? 0,
    sedih: counts.sedih ?? 0,
    capek: counts.capek ?? 0,
    malu: counts.malu ?? 0,
  };
  const total = emotionTotal(normalized);
  return {
    counts: normalized,
    total,
    dominant: dominantEmotion(normalized),
    level: emotionLevel(total),
    avgScore: emotionAvgScore(normalized),
  };
}

// --- Helper bulan (zona Asia/Jakarta) untuk rekap bulanan ---

const MONTH_NAMES_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export interface MonthRange {
  /** Kunci "YYYY-MM" */
  key: string;
  year: number;
  monthIndex: number; // 0-11
  label: string; // "Desember 2026"
  start: Date;
  end: Date;
  daysInMonth: number;
}

/** Parse "YYYY-MM"; fallback bulan berjalan (Jakarta) bila tidak valid. */
export function getJakartaMonthRange(monthParam?: string | null): MonthRange {
  const nowJakarta = new Date(Date.now() + 7 * 60 * 60 * 1000);
  let year = nowJakarta.getUTCFullYear();
  let monthIndex = nowJakarta.getUTCMonth();

  if (monthParam) {
    const m = monthParam.match(/^(\d{4})-(\d{2})$/);
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      if (mo >= 1 && mo <= 12 && y >= 2000 && y <= 2100) {
        year = y;
        monthIndex = mo - 1;
      }
    }
  }

  const start = new Date(Date.UTC(year, monthIndex, 1) - 7 * 60 * 60 * 1000);
  const end = new Date(Date.UTC(year, monthIndex + 1, 1) - 7 * 60 * 60 * 1000);
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mm = String(monthIndex + 1).padStart(2, "0");

  return {
    key: `${year}-${mm}`,
    year,
    monthIndex,
    label: `${MONTH_NAMES_ID[monthIndex]} ${year}`,
    start,
    end,
    daysInMonth,
  };
}
