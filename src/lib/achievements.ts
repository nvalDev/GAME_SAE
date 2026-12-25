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
    title: "First Purr",
    description: "Berinteraksi dengan kucing untuk pertama kalinya.",
    icon: "🐾",
    isSecret: false,
  },
  {
    key: "DAYS_100",
    title: "100 Days of Care",
    description: "Merawat kucing hingga hari ke-100.",
    icon: "🎂",
    isSecret: false,
  },
  {
    key: "YEAR_1",
    title: "1 Year Anniversary",
    description: "Merawat kucing melewati 365 hari.",
    icon: "💗",
    isSecret: true,
    secretMessage:
      "Selamat ulang tahun! 365 hari penuh cinta, mengelus, dan tidur bareng kucing ini...",
  },
  {
    key: "YEAR_3",
    title: "3 Years Milestone",
    description: "Merawat kucing melewati 1.095 hari.",
    icon: "👑",
    isSecret: true,
    secretMessage:
      "3 tahun kebersamaan! Kucingnya pun ikut merasa dirinya adalah raja dan ratunya.",
  },
  {
    key: "YEAR_6",
    title: "The 6-Year Promise / Forever Together",
    description: "Mencapai 6 tahun (2.190 hari) merawat kucing.",
    icon: "🌟",
    isSecret: true,
    secretMessage:
      "6 tahun - selamanya. Kucing ini menyatu dengan jiwamu... Welcome to the legend.",
  },
  {
    key: "MIDNIGHT_FEEDER",
    title: "Midnight Feeder",
    description:
      "Memberi makan kucing antara pukul 00.00 – 03.00 dini hari.",
    icon: "🌙",
    isSecret: true,
    secretMessage:
      "Jam masih hitam tapi hatimu berwarna emas - makan malam itu sungguh berarti.",
  },
  {
    key: "QUIET_CARE_180",
    title: "6 Months of Quiet Care",
    description: "Merawat anabul secara konsisten selama 180 hari.",
    icon: "🌿",
    isSecret: true,
    secretMessage:
      "Setengah tahun dari hari-hari kecil yang tenang. Tidak selalu heboh — tapi selalu ada. Kucing ini tahu.",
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
  daysTogether: number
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
        return 1;
      case "DAYS_100":
        return Math.min(daysTogether, 100);
      case "YEAR_1":
        return Math.min(daysTogether, 365);
      case "YEAR_3":
        return Math.min(daysTogether, 1095);
      case "YEAR_6":
        return Math.min(daysTogether, 2190);
      case "QUIET_CARE_180":
        return Math.min(daysTogether, 180);
      default:
        return 0;
    }
  };

  return ACHIEVEMENT_DEFS.map((def) => {
    const rec = unlockedMap.get(def.key);
    const unlocked = !!rec?.unlocked;
    return {
      key: def.key,
      title: def.title,
      description: def.description,
      icon: def.icon,
      isSecret: def.isSecret,
      unlocked,
      unlockedAt: rec?.unlockedAt ?? null,
      progress: progressFor(def.key),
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

  tryUnlock(
    "FIRST_PURR",
    interactions.some((i) => i.action !== "LOVE_NOTE")
  );
  tryUnlock("DAYS_100", daysTogether >= 100);
  tryUnlock("YEAR_1", daysTogether >= 365);
  tryUnlock("YEAR_3", daysTogether >= 1095);
  tryUnlock("YEAR_6", daysTogether >= 2190);
  tryUnlock("QUIET_CARE_180", daysTogether >= 180);

  return newlyUnlocked;
}

/**
 * Cek secret achievement spesifik dari sebuah interaksi baru.
 */
export function checkInteractionSecret(action: string, now: Date): string[] {
  const newly: string[] = [];
  if (action === "FEED" && now.getHours() < 3) {
    newly.push("MIDNIGHT_FEEDER");
  }
  return newly;
}

export { DAY_MS };
