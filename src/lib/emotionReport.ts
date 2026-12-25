import { prisma } from "@/lib/prisma";
import {
  EMOTION_META,
  emptyEmotionCounts,
  getJakartaMonthRange,
  isNoteEmotion,
  summarizeEmotions,
  type EmotionSummary,
  type NoteEmotion,
} from "@/lib/emotions";

export const ADMIN_EMAILS = ["sae@gmail.com"] as const;

const SAE_EMAIL = "sae@gmail.com";

export function isAdminEmail(email?: string | null): boolean {
  return !!email && (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}

export interface DayEmotionPoint {
  day: number;
  total: number;
  avgScore: number | null;
}

export interface EmotionReport {
  monthKey: string;
  monthLabel: string;
  daysInMonth: number;
  summary: EmotionSummary;
  daily: DayEmotionPoint[];
}

function fmtSigned(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

/**
 * Agregasi love-note beremosi milik SAE per bulan (zona Jakarta).
 * Dipakai halaman /admin (chart) dan endpoint PDF.
 */
export async function getEmotionReport(
  monthParam?: string | null
): Promise<EmotionReport> {
  const range = getJakartaMonthRange(monthParam);

  const notes = await prisma.interactionLog.findMany({
    where: {
      action: "LOVE_NOTE",
      emotion: { not: null },
      createdAt: { gte: range.start, lt: range.end },
      user: { email: SAE_EMAIL },
    },
    select: { emotion: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  const counts: Record<NoteEmotion, number> = emptyEmotionCounts();
  const daily: DayEmotionPoint[] = Array.from(
    { length: range.daysInMonth },
    (_, i) => ({ day: i + 1, total: 0, avgScore: null })
  );
  const dailyScoreSum = Array<number>(range.daysInMonth).fill(0);

  for (const note of notes) {
    if (!isNoteEmotion(note.emotion)) continue;
    const emotion: NoteEmotion = note.emotion;
    counts[emotion] += 1;

    const jakartaDate = new Date(note.createdAt.getTime() + 7 * 60 * 60 * 1000);
    const dayIdx = jakartaDate.getUTCDate() - 1;
    if (dayIdx < 0 || dayIdx >= range.daysInMonth) continue;
    daily[dayIdx].total += 1;
    dailyScoreSum[dayIdx] += EMOTION_META[emotion].score;
  }

  for (let i = 0; i < range.daysInMonth; i++) {
    daily[i].avgScore =
      daily[i].total > 0 ? dailyScoreSum[i] / daily[i].total : null;
  }

  return {
    monthKey: range.key,
    monthLabel: range.label,
    daysInMonth: range.daysInMonth,
    summary: summarizeEmotions(counts),
    daily,
  };
}

export interface SaeMonthReflection {
  headline: string;
  /** Kata-kata lembut bulanan untuk SAE (teks polos, aman untuk PDF & halaman admin). */
  paragraphs: string[];
}

function emotionWord(e: NoteEmotion | null): string {
  return e ? EMOTION_META[e].label.toLowerCase() : "belum tercatat";
}

/**
 * Catatan lembut bulanan khusus SAE: merangkum ritme emosi sendiri
 * (berapa catatan, berapa hari aktif, emosi dominan) tanpa membandingkan
 * dengan siapa pun. Data kosong pun tetap disapa dengan lembut.
 */
export function evaluateSaeMonth(
  report: Pick<EmotionReport, "monthLabel" | "summary" | "daily">
): SaeMonthReflection {
  const { summary } = report;
  const total = summary.total;
  const activeDays = report.daily.filter((d) => d.total > 0).length;
  const dominant = summary.dominant;

  if (total === 0) {
    return {
      headline: "Bulan yang Tenang: Belum Ada Catatan Emosi",
      paragraphs: [
        `Bulan ${report.monthLabel} belum ada catatan beremosi dari SAE. Tidak apa-apa - kadang hati butuh waktu sendiri dulu.`,
        "Bulan depan coba tulis satu catatan kecil, walau cuma satu kalimat. Pelan-pelan saja tidak apa-apa.",
      ],
    };
  }

  const headline =
    dominant === "senang"
      ? "Bulan yang Hangat: Banyak Senyum di Catatan SAE"
      : dominant === "malu"
        ? "Bulan yang Manis: Sedikit Malu, Banyak Tawa"
        : dominant === "sedih"
          ? "Bulan yang Lembut: Ada Sedih, dan Itu Baik-baik Saja"
          : dominant === "capek"
            ? "Bulan yang Penuh Perjuangan: Waktunya Rehat Sebentar"
            : "Bulan yang Terjaga: Cerita Kecil yang Tetap Berharga";

  const moodPhrase =
    summary.avgScore >= 0.5
      ? "hangat dan cukup cerah"
      : summary.avgScore <= -0.5
        ? "sedikit berat, tapi tetap terawat"
        : "naik-turun wajar, seperti cuaca";

  const paragraphs: string[] = [];
  paragraphs.push(
    `Bulan ${report.monthLabel} ada ${total} catatan beremosi dari SAE di ${activeDays} hari. Rata-rata skor emosinya ${fmtSigned(summary.avgScore)} - ${moodPhrase}.`
  );

  if (dominant) {
    const dominantNote =
      dominant === "senang"
        ? "Simpan energi baik ini, ya."
        : dominant === "malu"
          ? "Manis sekali - kucing SAE ikut tersipu melihatnya."
          : dominant === "sedih"
            ? "Tidak apa-apa, perasaan sedih juga pantas didengar."
            : "Capek itu nyata - rehat sebentar juga bagian dari merawat diri.";
    paragraphs.push(
      `Emosi yang paling sering mampir: ${emotionWord(dominant)} (${summary.counts[dominant]} kali). ${dominantNote}`
    );
  }

  paragraphs.push(
    dominant === "capek" || dominant === "sedih"
      ? "Bulan depan tidak perlu buru-buru pulih. Satu catatan kecil, satu tarikan napas, sudah cukup."
      : "Bulan depan pertahankan kebiasaan kecil ini: catat rasanya, rawat hatinya. Kamu sudah melakukan yang terbaik untuk SAE."
  );

  return { headline, paragraphs };
}
