import { prisma } from "@/lib/prisma";
import { catWhoFromUser, type CatWho } from "@/lib/catSprites";
import {
  EMOTION_META,
  emptyEmotionCounts,
  getJakartaMonthRange,
  isNoteEmotion,
  summarizeEmotions,
  type EmotionSummary,
  type NoteEmotion,
} from "@/lib/emotions";

export const ADMIN_EMAILS = ["daniel@gmail.com", "sae@gmail.com"] as const;

export function isAdminEmail(email?: string | null): boolean {
  return !!email && (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}

export interface UserEmotionReport {
  who: CatWho;
  name: string;
  email: string;
  summary: EmotionSummary;
}

export interface DayEmotionPoint {
  day: number;
  daniel: { total: number; avgScore: number | null };
  sae: { total: number; avgScore: number | null };
}

export interface EmotionReport {
  monthKey: string;
  monthLabel: string;
  daysInMonth: number;
  perUser: Record<CatWho, UserEmotionReport>;
  daily: DayEmotionPoint[];
  /** Transkrip chat bulan ini (kronologis, maks 200 terakhir). */
  messages: {
    who: CatWho;
    text: string;
    emotion: NoteEmotion;
    audioUrl: string | null;
    createdAt: string;
  }[];
}

function emptyDay(day: number): DayEmotionPoint {
  return {
    day,
    daniel: { total: 0, avgScore: null },
    sae: { total: 0, avgScore: null },
  };
}

/**
 * Agregasi love-note per bulan (zona Jakarta) untuk Daniel & SAE.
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
    },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });

  const countsByWho: Record<CatWho, Record<NoteEmotion, number>> = {
    daniel: emptyEmotionCounts(),
    sae: emptyEmotionCounts(),
  };
  const namesByWho: Record<CatWho, { name: string; email: string }> = {
    daniel: { name: "Daniel", email: "daniel@gmail.com" },
    sae: { name: "SAE", email: "sae@gmail.com" },
  };

  const daily: DayEmotionPoint[] = Array.from(
    { length: range.daysInMonth },
    (_, i) => emptyDay(i + 1)
  );
  const dailyScoreSum: Record<CatWho, number[]> = {
    daniel: Array(range.daysInMonth).fill(0),
    sae: Array(range.daysInMonth).fill(0),
  };
  const messages: EmotionReport["messages"] = [];

  for (const note of notes) {
    if (!isNoteEmotion(note.emotion)) continue;
    const who = catWhoFromUser(note.user);
    if (!who) continue;
    const emotion: NoteEmotion = note.emotion;

    countsByWho[who][emotion] += 1;
    if (note.message) {
      messages.push({
        who,
        text: note.message,
        emotion,
        audioUrl: note.audioUrl ?? null,
        createdAt: note.createdAt.toISOString(),
      });
    }
    if (note.user.name || note.user.email) {
      namesByWho[who] = {
        name: note.user.name ?? namesByWho[who].name,
        email: note.user.email ?? namesByWho[who].email,
      };
    }

    const jakartaDate = new Date(note.createdAt.getTime() + 7 * 60 * 60 * 1000);
    const dayIdx = jakartaDate.getUTCDate() - 1;
    if (dayIdx < 0 || dayIdx >= range.daysInMonth) continue;
    daily[dayIdx][who].total += 1;
    dailyScoreSum[who][dayIdx] += EMOTION_META[emotion].score;
  }

  for (let i = 0; i < range.daysInMonth; i++) {
    for (const who of ["daniel", "sae"] as CatWho[]) {
      const total = daily[i][who].total;
      daily[i][who].avgScore = total > 0 ? dailyScoreSum[who][i] / total : null;
    }
  }

  const perUser = Object.fromEntries(
    (["daniel", "sae"] as CatWho[]).map((who) => [
      who,
      {
        who,
        name: namesByWho[who].name,
        email: namesByWho[who].email,
        summary: summarizeEmotions(countsByWho[who]),
      },
    ])
  ) as Record<CatWho, UserEmotionReport>;

  return {
    monthKey: range.key,
    monthLabel: range.label,
    daysInMonth: range.daysInMonth,
    perUser,
    daily,
    messages: messages.slice(-200),
  };
}

export type EmotionSyncCategory =
  | "belum-cukup-data"
  | "harmonis"
  | "hangat"
  | "naik-turun"
  | "jauh";

export interface EmotionSyncEvaluation {
  category: EmotionSyncCategory;
  /** Skor sinkronisasi 0..100; null bila data terlalu sedikit untuk dinilai. */
  syncScore: number | null;
  headline: string;
  /** Kata-kata evaluasi bulanan (teks polos, aman untuk PDF & halaman admin). */
  paragraphs: string[];
  commonDays: number;
  alignedDays: number;
  oppositeDays: number;
  totalNotes: number;
  danielAvgScore: number;
  saeAvgScore: number;
  overallDominant: NoteEmotion | null;
}

function fmtSigned(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

function emotionWord(e: NoteEmotion | null): string {
  return e ? EMOTION_META[e].label.toLowerCase() : "belum tercatat";
}

/**
 * Evaluasi bulanan: kata-kata berdasarkan sinkronisasi emosi Daniel & SAE.
 *
 * Skor sinkron (0..100) menggabungkan:
 *  - kemiripan skor harian di hari-hari keduanya aktif (65%) — sinkron
 *    itu soal hari yang sama, jadi komponen ini yang paling dominan
 *  - kedekatan skor rata-rata sebulan (15%)
 *  - keseimbangan volume catatan berdua (20%)
 * Hasil akhirnya dibaca sebagai kategori + beberapa paragraf narasi yang
 * menyebut emosi dominan masing-masing, hari seirama vs berlawanan, dan
 * saran lembut untuk bulan berikutnya. Data terlalu sedikit -> jujur
 * dinyatakan "belum cukup data", bukan dipaksakan angka.
 */
export function evaluateEmotionSync(
  report: Pick<EmotionReport, "perUser" | "daily" | "monthLabel">
): EmotionSyncEvaluation {
  const daniel = report.perUser.daniel;
  const sae = report.perUser.sae;
  const totalNotes = daniel.summary.total + sae.summary.total;

  const common = report.daily.filter(
    (d) => d.daniel.avgScore !== null && d.sae.avgScore !== null
  );
  const commonDays = common.length;
  let alignedDays = 0;
  let oppositeDays = 0;
  let similaritySum = 0;
  for (const d of common) {
    const a = d.daniel.avgScore as number;
    const b = d.sae.avgScore as number;
    similaritySum += 1 - Math.abs(a - b) / 4;
    if (Math.abs(a - b) <= 1) alignedDays += 1;
    if ((a >= 0.5 && b <= -0.5) || (b >= 0.5 && a <= -0.5)) oppositeDays += 1;
  }

  const combinedCounts = emptyEmotionCounts();
  for (const e of Object.keys(combinedCounts) as NoteEmotion[]) {
    combinedCounts[e] = daniel.summary.counts[e] + sae.summary.counts[e];
  }
  const overallDominant = summarizeEmotions(combinedCounts).dominant;

  const danielAvgScore = daniel.summary.avgScore;
  const saeAvgScore = sae.summary.avgScore;

  const insufficient = totalNotes < 6 || commonDays < 3;
  let syncScore: number | null = null;
  let category: EmotionSyncCategory;
  if (insufficient) {
    category = "belum-cukup-data";
  } else {
    const dailySimilarity = similaritySum / commonDays;
    const avgCloseness = 1 - Math.abs(danielAvgScore - saeAvgScore) / 4;
    const balance =
      totalNotes > 0
        ? 1 - Math.abs(daniel.summary.total - sae.summary.total) / totalNotes
        : 0;
    syncScore = Math.round(
      100 * (0.65 * dailySimilarity + 0.15 * avgCloseness + 0.2 * balance)
    );
    category =
      syncScore >= 80
        ? "harmonis"
        : syncScore >= 65
          ? "hangat"
          : syncScore >= 45
            ? "naik-turun"
            : "jauh";
  }

  const headline =
    category === "harmonis"
      ? "Sinkron Penuh: Hati Kalian Seirama Bulan Ini"
      : category === "hangat"
        ? "Hangat dan Seirama: Bulan yang Manis untuk Kalian Berdua"
        : category === "naik-turun"
          ? "Naik-Turun yang Wajar: Tetap Berusaha Seirama"
          : category === "jauh"
            ? "Sedikit Berjarak Bulan Ini: Waktunya Saling Mendengar Lagi"
            : "Masih Sepi Bulan Ini: Ceritanya Baru Mulai";

  const paragraphs: string[] = [];

  // Pembuka per kategori.
  if (category === "belum-cukup-data") {
    paragraphs.push(
      `Bulan ${report.monthLabel} masih terlalu sepi untuk dinilai sinkronisasinya: baru ${totalNotes} catatan beremosi, dan hanya ${commonDays} hari kalian sama-sama berkirim di hari yang sama. Belum bisa dibilang jauh atau dekat - ceritanya memang baru mulai.`
    );
  } else if (category === "harmonis") {
    paragraphs.push(
      `Bulan ${report.monthLabel} adalah bulan yang sangat seirama. Skor sinkronisasi kalian mencapai ${syncScore}/100 - di hari-hari yang sama, emosi kalian cenderung bergerak ke arah yang sama, dan itu terasa dari catatan ke catatan.`
    );
  } else if (category === "hangat") {
    paragraphs.push(
      `Bulan ${report.monthLabel} berjalan hangat dengan skor sinkronisasi ${syncScore}/100. Kebanyakan hari terasa searah, kalaupun ada hari yang meleset itu hanya sesaat sebelum kalian menemukan ritmenya lagi.`
    );
  } else if (category === "naik-turun") {
    paragraphs.push(
      alignedDays > 0
        ? `Bulan ${report.monthLabel} naik-turun dengan skor sinkronisasi ${syncScore}/100. Ada hari-hari yang sangat seirama, ada juga hari yang terasa berlawanan - dan itu wajar untuk dua hati yang sama-sama manusia.`
        : `Bulan ${report.monthLabel} naik-turun dengan skor sinkronisasi ${syncScore}/100. Bulan ini hari-hari kalian lebih sering berlawanan arah daripada seirama - dan itu wajar untuk dua hati yang sama-sama manusia.`
    );
  } else {
    paragraphs.push(
      `Bulan ${report.monthLabel} skor sinkronisasinya ${syncScore}/100 - bulan yang cukup berjarak. Bukan berarti ada masalah besar; lebih sering artinya kalian sedang sibuk dengan urusan masing-masing dan pesan pun jarang bertemu di hari yang sama.`
    );
  }

  // Dinamika harian.
  if (commonDays === 0) {
    paragraphs.push(
      "Belum ada satu hari pun bulan ini di mana kalian sama-sama berkirim catatan. Sinkronisasi paling terasa justru dari hal kecil seperti itu - membalas di hari yang sama."
    );
  } else {
    paragraphs.push(
      `Dari ${commonDays} hari kalian sama-sama aktif, ${alignedDays} hari terasa seirama dan ${oppositeDays} hari berlawanan arah. Hari-hari seirama seperti itulah yang biasanya paling diingat kucing kalian.`
    );
  }

  // Per orang + emosi dominan.
  const perPerson = (u: UserEmotionReport) =>
    u.summary.total === 0
      ? `${u.name} belum mengirim catatan beremosi bulan ini.`
      : `${u.name} paling sering merasa ${emotionWord(u.summary.dominant)} (${u.summary.total} catatan, skor rata-rata ${fmtSigned(u.summary.avgScore)}).`;
  paragraphs.push(`${perPerson(sae)} ${perPerson(daniel)}`);

  // Keseimbangan volume.
  if (totalNotes >= 6) {
    const quieter = daniel.summary.total < sae.summary.total ? daniel : sae;
    const louder = quieter === daniel ? sae : daniel;
    if (louder.summary.total >= quieter.summary.total * 2 && louder.summary.total - quieter.summary.total >= 4) {
      paragraphs.push(
        `Volume catatan bulan ini agak timpang: ${louder.name} jauh lebih sering bercerita daripada ${quieter.name}. Bukan soal siapa lebih peduli - cukup bergantian menyapa lebih dulu bulan depan.`
      );
    }
  }

  // Emosi keseluruhan + saran penutup. Dominan keseluruhan baru disimpulkan
  // bila catatan bulan ini sudah cukup banyak (>=6), supaya bulan sepi
  // tidak terbaca "didominasi senang" hanya dari 1-2 pesan.
  if (totalNotes < 6) {
    // lewati paragraf dominan keseluruhan
  } else if (overallDominant === "capek") {
    paragraphs.push(
      "Secara keseluruhan bulan ini didominasi rasa capek. Istirahat berdua bukan kemewahan - tidur yang cukup membuat hati jauh lebih mudah sinkron."
    );
  } else if (overallDominant === "sedih") {
    paragraphs.push(
      "Secara keseluruhan bulan ini didominasi rasa sedih. Tidak apa-apa; yang penting kalian tetap saling mengirim kabar, karena pesan kecil di hari yang berat justru paling berarti."
    );
  } else if (overallDominant === "senang") {
    paragraphs.push(
      "Secara keseluruhan bulan ini didominasi rasa senang - indah sekali. Pertahankan kebiasaan kecil ini: saling berkirim kabar baik di hari yang sama."
    );
  } else if (overallDominant === "malu") {
    paragraphs.push(
      "Secara keseluruhan bulan ini didominasi rasa malu yang manis. Hati-hati, kucing kalian bisa ikut blushing melihatnya."
    );
  }
  paragraphs.push(
    category === "belum-cukup-data"
      ? "Bulan depan coba sama-sama berkirim catatan di hari yang sama beberapa kali - dari situlah pola sinkronisasi kalian mulai terlihat."
      : category === "harmonis" || category === "hangat"
        ? "Pertahankan ritmenya bulan depan: tidak perlu pesan panjang, cukup hadir di hari yang sama."
        : "Bulan depan coba satu hal kecil: ketika satu sedang sedih atau capek, yang lain membalas dengan perhatian di hari yang sama. Sinkronisasi lahir dari situ."
  );

  return {
    category,
    syncScore,
    headline,
    paragraphs,
    commonDays,
    alignedDays,
    oppositeDays,
    totalNotes,
    danielAvgScore,
    saeAvgScore,
    overallDominant,
  };
}
