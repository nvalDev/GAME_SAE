import { DAY_MS } from "./constants";

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  isSecret: boolean;
  secretMessage?: string;
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    key: "FIRST_PURR",
    title: "First Purr Together",
    description:
      "Kedua pasangan sama-sama berinteraksi dengan kucing untuk pertama kalinya.",
    icon: "🐾",
    isSecret: false,
  },
  {
    key: "DAYS_100",
    title: "100 Days of Care",
    description: "Merawat kucing bersama hingga hari ke-100.",
    icon: "🎂",
    isSecret: false,
  },
  {
    key: "YEAR_1",
    title: "1 Year Anniversary",
    description: "Merawat kucing melewati 365 hari bersama.",
    icon: "💗",
    isSecret: true,
    secretMessage:
      "Selamat ulang tahun kekasih! 365 hari penuh cinta, mengelus, dan tidur bersama. Kucing ini menyimpan hati-hati kamu selama ini...",
  },
  {
    key: "YEAR_3",
    title: "3 Years Milestone",
    description: "Merawat kucing melewati 1.095 hari bersama.",
    icon: "👑",
    isSecret: true,
    secretMessage:
      "3 tahun kebersamaan! Pasangan ini sudah tidak murni lagi - kucingnya pun ikut merasa dirinya adalah raja dan ratunya.",
  },
  {
    key: "YEAR_6",
    title: "The 6-Year Promise / Forever Together",
    description: "Mencapai 6 tahun (2.190 hari) merawat kucing bersama.",
    icon: "🌟",
    isSecret: true,
    secretMessage:
      "6 tahun - selamanya. Kucing ini menyatu dengan jiwa kedua pasangan... Welcome to the legend.",
  },
  {
    key: "MIDNIGHT_FEEDER",
    title: "Midnight Feeder",
    description:
      "Salah satu pasangan memberi makan kucing antara pukul 00.00 – 03.00 dini hari.",
    icon: "🌙",
    isSecret: true,
    secretMessage:
      "Jam masih hitam tapi hati mereka berwarna emas - makan malam itu sungguh romantis.",
  },
  {
    key: "SYNCED_LOVE",
    title: "Synchronized Love",
    description:
      "Kedua pasangan sama-sama melakukan interaksi ke kucing dalam rentang waktu 5 menit yang sama.",
    icon: "💞",
    isSecret: true,
    secretMessage:
      "Detik-detik mereka berirama... dan saling menyayangi kucing dalam harmoni 5 menit penuh.",
  },
  {
    key: "PARALLEL_PLAY",
    title: "Parallel Play",
    description:
      "Kedua pemain online bersamaan sebanyak 10 sesi — menemani dari jauh, tanpa perlu saling mengirim chat.",
    icon: "🎶",
    isSecret: true,
    secretMessage:
      "Sepuluh kali mereka duduk berdampingan dalam diam... dan itu sudah lebih dari cukup. Kehadiran yang tenang pun adalah cinta.",
  },
  {
    key: "QUIET_CARE_180",
    title: "6 Months of Quiet Care",
    description: "Merawat anabul bersama secara konsisten selama 180 hari.",
    icon: "🌿",
    isSecret: true,
    secretMessage:
      "Setengah tahun dari hari-hari kecil yang tenang. Tidak selalu heboh — tapi selalu ada. Kucing ini tahu.",
  },
  {
    key: "RESPECTING_BOUNDARIES",
    title: "Respecting Boundaries",
    description:
      "Kamu menitipkan snack atau selimut untuk pasangan saat mereka sedang me-time.",
    icon: "🧸",
    isSecret: true,
    secretMessage:
      "Cinta yang paling lembut adalah yang mengetuk pelan, lalu pergi tanpa menuntut pintu dibuka. Kamu melakukannya dengan benar.",
  },
  {
    key: "UNSPOKEN_TRUST",
    title: "Unspoken Trust",
    description:
      "Membuka 3 Time Capsule pertama bersama pasangan setelah waktunya tiba.",
    icon: "🍾",
    isSecret: true,
    secretMessage:
      "Tiga botol dibuka, tiga janji kecil yang menunggu tanpa mendesak. Kepercayaan yang tidak perlu diucapkan keras-keras.",
  },
];

export const MILESTONE_DAYS: number[] = [365, 1095, 2190];

export interface AchievementView {
  key: string;
  title: string;
  description: string;
  icon: string;
  isSecret: boolean;
  unlocked: boolean;
  unlockedAt?: Date | null;
  progress?: number;
  secretMessage?: string;
}

export type UnlockedAchievementRecord = {
  key: string;
  isSecret: boolean;
  unlockedAt: Date | null;
  progress: number;
};

/**
 * Bangun daftar achievement (terbuka + secret) untuk ditampilkan UI.
 */
export function getAchievementViews(
  unlockedRecords: UnlockedAchievementRecord[],
  daysTogether: number,
  counts?: Record<string, number>
): AchievementView[] {
  const unlockedMap = new Map(
    unlockedRecords.map((r) => [
      r.key,
      { unlocked: !!r.unlockedAt, unlockedAt: r.unlockedAt, progress: r.progress },
    ])
  );

  const progressFor = (key: string): number => {
    switch (key) {
      case "FIRST_PURR":
        return 2; // butuh 2 interaksi (satu dari tiap pasangan)
      case "DAYS_100":
        return Math.min(daysTogether, 100);
      case "YEAR_1":
        return Math.min(daysTogether, 365);
      case "YEAR_3":
        return Math.min(daysTogether, 1095);
      case "YEAR_6":
        return Math.min(daysTogether, 2190);
      case "PARALLEL_PLAY":
        return Math.min(counts?.PARALLEL_PLAY ?? 0, 10);
      case "QUIET_CARE_180":
        return Math.min(daysTogether, 180);
      case "RESPECTING_BOUNDARIES":
        return Math.min(counts?.RESPECTING_BOUNDARIES ?? 0, 1);
      case "UNSPOKEN_TRUST":
        return Math.min(counts?.UNSPOKEN_TRUST ?? 0, 3);
      default:
        return 0;
    }
  };

  return ACHIEVEMENT_DEFS.map((def) => {
    const rec = unlockedMap.get(def.key);
    const unlocked = !!rec?.unlocked;
    const progress = def.isSecret ? progressFor(def.key) : def.key === "FIRST_PURR" ? 2 : progressFor(def.key);

    return {
      key: def.key,
      title: def.title,
      description: def.description,
      icon: def.icon,
      isSecret: def.isSecret,
      unlocked,
      unlockedAt: rec?.unlockedAt ?? null,
      progress,
      secretMessage: def.secretMessage,
    };
  });
}

export type InteractionLike = {
  userId: string;
  action: string;
  createdAt: Date;
};

/**
 * Cek syarat achievement secara otomatis. Mengembalikan key achievement
 * yang baru terungkap (termasuk secret achievement).
 */
export function checkUnlocks(
  adoptedAt: Date,
  unlockedKeys: Set<string>,
  now: Date = new Date(),
  interactions: InteractionLike[] = []
): string[] {
  const newlyUnlocked: string[] = [];
  const daysTogether = Math.floor((now.getTime() - adoptedAt.getTime()) / DAY_MS);

  const tryUnlock = (key: string, cond: boolean) => {
    if (cond && !unlockedKeys.has(key)) {
      unlockedKeys.add(key);
      newlyUnlocked.push(key);
    }
  };

  const interactors = new Set(
    interactions
      .map((i) => i.userId)
      .filter((id) => !!id && interactions.some((x) => x.userId === id && x.action !== "LOVE_NOTE"))
  );

  tryUnlock("FIRST_PURR", interactors.size >= 2);
  tryUnlock("DAYS_100", daysTogether >= 100);
  tryUnlock("YEAR_1", daysTogether >= 365);
  tryUnlock("YEAR_3", daysTogether >= 1095);
  tryUnlock("YEAR_6", daysTogether >= 2190);
  tryUnlock("QUIET_CARE_180", daysTogether >= 180);
  tryUnlock(
    "PARALLEL_PLAY",
    interactions.filter((i) => i.action === "PARALLEL_PLAY").length >= 10
  );

  return newlyUnlocked;
}

/**
 * Secret achievement dari micro-gesture: menitipkan snack/selimut saat
 * pasangan sedang me-time membuka "Respecting Boundaries".
 */
export function checkGestureSecret(gesture: string, partnerMeTime: boolean): string[] {
  if (partnerMeTime && (gesture === "TITIP_SNACK" || gesture === "SELIMUTIN")) {
    return ["RESPECTING_BOUNDARIES"];
  }
  return [];
}

/**
 * Cek secret achievement spesifik dari sebuah interaksi baru.
 */
export function checkInteractionSecret(
  action: string,
  now: Date,
  recentPartnerInteractions: InteractionLike[]
): string[] {
  const newly: string[] = [];

  if (action === "FEED" && now.getHours() < 3) {
    newly.push("MIDNIGHT_FEEDER");
  }

  if (action !== "LOVE_NOTE") {
    const hasSyncedPartnerAction = recentPartnerInteractions.some((i) => {
      const diff = Math.abs(now.getTime() - new Date(i.createdAt).getTime());
      return diff <= 5 * 60 * 1000;
    });
    if (hasSyncedPartnerAction) {
      newly.push("SYNCED_LOVE");
    }
  }

  return newly;
}

export { DAY_MS };
