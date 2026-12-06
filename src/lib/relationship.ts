/**
 * Affinity dua kucing (kucing Daniel & kucing SAE) dan level hubungannya.
 *
 * Konsep: dua kucing dirawat bersama oleh dua orang tuanya. Affinity
 * MEREKAM kedekatan kedua kucing dari waktu ke waktu — dan sengaja
 * dibuat LAMA naiknya (proyek jangka panjang): poin hanya datang dari
 * respons KEDUA pemain (hari dua-duanya aktif, parallel play bareng,
 * gestur timbal-balik, aksi sinkron dalam 5 menit, botol dibuka
 * penerimanya), dengan batas harian supaya tidak bisa dikejar spam
 * dalam sehari. Satu orang saja yang rajin tidak bisa menaikkan level
 * sendirian.
 */

export interface RelationshipLevel {
  key: string;
  label: string;
  glyph: string;
  /** Skor affinity minimum untuk mencapai level ini. */
  min: number;
  description: string;
}

export const RELATIONSHIP_LEVELS: RelationshipLevel[] = [
  {
    key: "kenalan",
    label: "Baru Kenal",
    glyph: "●",
    min: 0,
    description: "Dua kucing baru mulai saling lirik dari jauh... pelan-pelan aja ya ♥",
  },
  {
    key: "teman",
    label: "Teman",
    glyph: "♥",
    min: 120,
    description: "Sudah saling kenal kebiasaannya. Teman yang aman itu berharga lho ♥",
  },
  {
    key: "temen-baik",
    label: "Temen Baik",
    glyph: "♥♥",
    min: 500,
    description: "Saling cari pas yang lain lagi santai bareng. Manisnya pelan-pelan ♥",
  },
  {
    key: "jadian",
    label: "Jadian",
    glyph: "♥♥♥",
    min: 1200,
    description: "Eh... dua kucing ini sekarang resmi pacaran. Hati-hati, blushing di mana-mana ♥",
  },
  {
    key: "true-love",
    label: "True Love",
    glyph: "♥♥♥♥",
    min: 2400,
    description: "Cinta yang tenang dan dalam — tumbuh dari hari-hari kecil yang dijaga berdua ♥",
  },
  {
    key: "soulmate",
    label: "Soulmate",
    glyph: "♥♥♥♥♥",
    min: 4500,
    description: "Soulmate. Dua kucing, dua orang tua, satu ritme yang sama sekali nggak perlu dikejar ♥",
  },
];

export interface RelationshipInteraction {
  userId: string;
  action: string;
  createdAt: Date | string;
}

export interface RelationshipResult {
  score: number;
  level: RelationshipLevel;
  nextLevel: RelationshipLevel | null;
  /** Progres 0..1 di dalam level saat ini (1 bila sudah Soulmate). */
  progressInLevel: number;
  pointsToNext: number | null;
  breakdown: {
    bothActiveDays: number;
    parallelSessions: number;
    gestures: number;
    syncedDays: number;
    notesBothDays: number;
    capsuleOpens: number;
  };
}

const CARE_ACTIONS = new Set(["PET", "FEED", "PLAY", "CLEAN", "SLEEP", "WAKE"]);
const GESTURE_ACTIONS = new Set(["TITIP_SNACK", "SELIMUTIN", "HEADPAT_JARAK_JAUH", "KIRIM_LAGU"]);

/** Kunci tanggal harian zona Jakarta (YYYY-MM-DD). */
function jakartaDayKey(d: Date): string {
  const j = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${j.getUTCFullYear()}-${j.getUTCMonth()}-${j.getUTCDate()}`;
}

/**
 * Hitung affinity dari seluruh riwayat interaksi kedua pemain — dibuat
 * serela mungkin untuk proyek 6 tahun:
 *  - Poin harian kecil & di-cap (hari dua-duanya aktif +2, parallel +2,
 *    gestur maks +1 khusus hari dua-duanya muncul, sinkron <5m +2,
 *    sama-sama kirim note +1, botol dibuka penerima +10).
 *  - Hasil makin KECIL di level tinggi (diminishing: ×1 → ×0,85 → ×0,7
 *    → ×0,55 → ×0,45), seperti hubungan sungguhan yang makin dalam
 *    makin pelan naiknya.
 *  - Mendingin pelan bila lama tidak kontak: jeda >4 hari mengurangi
 *    skor −2/hari (maks −40 per jeda), termasuk jeda sampai hari ini.
 * Dengan kecepatan wajar (berdua aktif ±4 hari/minggu), Soulmate
 * (4500) adalah perjalanan bertahun-tahun — bukan hitungan minggu.
 */
export function computeRelationship(
  interactions: RelationshipInteraction[],
  capsuleOpenedAts: (Date | string)[] = [],
  now: Date = new Date()
): RelationshipResult {
  const byDay = new Map<string, RelationshipInteraction[]>();
  for (const i of interactions) {
    const d = new Date(i.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = jakartaDayKey(d);
    const arr = byDay.get(key) ?? [];
    arr.push({ ...i, createdAt: d });
    byDay.set(key, arr);
  }

  const capsuleByDay = new Map<string, number>();
  for (const openedAt of capsuleOpenedAts) {
    const d = new Date(openedAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = jakartaDayKey(d);
    capsuleByDay.set(key, (capsuleByDay.get(key) ?? 0) + 1);
  }

  const dayMs = (key: string) => {
    const [y, m, dd] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  const timeline = [...new Set([...byDay.keys(), ...capsuleByDay.keys()])].sort(
    (a, b) => dayMs(a) - dayMs(b)
  );

  let scoreFloat = 0;
  let lastDayMs: number | null = null;
  const applyDecay = (gapDays: number) => {
    if (gapDays > 4) {
      scoreFloat = Math.max(0, scoreFloat - Math.min(40, (gapDays - 3) * 2));
    }
  };
  const multiplier = () =>
    scoreFloat < 120 ? 1 : scoreFloat < 500 ? 0.85 : scoreFloat < 1200 ? 0.7 : scoreFloat < 2400 ? 0.55 : 0.45;

  const breakdown = {
    bothActiveDays: 0,
    parallelSessions: 0,
    gestures: 0,
    syncedDays: 0,
    notesBothDays: 0,
    capsuleOpens: 0,
  };

  for (const key of timeline) {
    const thisDayMs = dayMs(key);
    if (lastDayMs !== null) applyDecay((thisDayMs - lastDayMs) / 86400000);
    let raw = 0;
    const dayLogs = byDay.get(key) ?? [];
    const careUsers = new Set(
      dayLogs.filter((i) => CARE_ACTIONS.has(i.action)).map((i) => i.userId)
    );
    if (careUsers.size >= 2) {
      raw += 2;
      breakdown.bothActiveDays += 1;
    }

    const parallelToday = dayLogs.filter((i) => i.action === "PARALLEL_PLAY").length;
    if (parallelToday > 0) {
      raw += 2;
      breakdown.parallelSessions += 1;
    }

    // Gestur hanya berharga sebagai VERSI BALASAN: hanya dihitung di hari
    // kedua pemain sama-sama muncul — satu orang tidak menaikkan level sendirian.
    const dayUsers = new Set(dayLogs.map((i) => i.userId));
    const gestureCount = dayLogs.filter((i) => GESTURE_ACTIONS.has(i.action)).length;
    const gesturePoints = dayUsers.size >= 2 ? Math.min(gestureCount, 1) : 0;
    raw += gesturePoints;
    breakdown.gestures += gesturePoints;

    const noteUsers = new Set(
      dayLogs.filter((i) => i.action === "LOVE_NOTE").map((i) => i.userId)
    );
    if (noteUsers.size >= 2) {
      raw += 1;
      breakdown.notesBothDays += 1;
    }

    // Aksi sinkron: dua pemain berbeda beraksi dalam jendela 5 menit.
    const sorted = [...dayLogs]
      .filter((i) => i.action !== "PARALLEL_PLAY")
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    let synced = false;
    for (let a = 0; a < sorted.length && !synced; a++) {
      for (let b = a + 1; b < sorted.length; b++) {
        const diff =
          new Date(sorted[b].createdAt).getTime() -
          new Date(sorted[a].createdAt).getTime();
        if (diff > 5 * 60 * 1000) break;
        if (sorted[a].userId !== sorted[b].userId) {
          synced = true;
          break;
        }
      }
    }
    if (synced) {
      raw += 2;
      breakdown.syncedDays += 1;
    }

    const capsulesToday = capsuleByDay.get(key) ?? 0;
    if (capsulesToday > 0) {
      raw += capsulesToday * 10;
      breakdown.capsuleOpens += capsulesToday;
    }

    scoreFloat += raw * multiplier();
    lastDayMs = thisDayMs;
  }

  // Pendinginan sampai hari ini bila sudah lama tidak ada aktivitas.
  if (lastDayMs !== null) {
    applyDecay((dayMs(jakartaDayKey(now)) - lastDayMs) / 86400000);
  }

  const score = Math.round(scoreFloat);

  let levelIdx = 0;
  for (let i = 0; i < RELATIONSHIP_LEVELS.length; i++) {
    if (score >= RELATIONSHIP_LEVELS[i].min) levelIdx = i;
  }
  const level = RELATIONSHIP_LEVELS[levelIdx];
  const nextLevel = RELATIONSHIP_LEVELS[levelIdx + 1] ?? null;
  const progressInLevel = nextLevel
    ? Math.min(1, Math.max(0, (score - level.min) / (nextLevel.min - level.min)))
    : 1;

  return {
    score,
    level,
    nextLevel,
    progressInLevel,
    pointsToNext: nextLevel ? Math.max(0, nextLevel.min - score) : null,
    breakdown,
  };
}
