export const MAX_MEMBERS_PER_PET = 2;
export const TOTAL_DAYS_TARGET = 2190; // 6 tahun kebersamaan
export const DAY_MS = 24 * 60 * 60 * 1000;

export const FUR_COLORS = [
  { value: "orange", label: "Oranye / Ginger" },
  { value: "gray", label: "Abu-abu" },
  { value: "black", label: "Hitam" },
  { value: "white", label: "Putih" },
  { value: "cream", label: "Krim" },
  { value: "tabby", label: "Tabby / Bintil" },
] as const;

export const STAGES = [
  {
    key: "STAGE_1",
    label: "Kitten Mungil",
    shortLabel: "Kitten",
    minDays: 0,
    maxDays: 45,
    description: "Bulan pertama - kucing kecil yang imut dan lincah.",
  },
  {
    key: "STAGE_2",
    label: "Kucing Remaja Lincah",
    shortLabel: "Remaja",
    minDays: 45,
    maxDays: 180,
    description: "Usia 6 bulan - badan makin panjang, ekor makin menggemuk.",
  },
  {
    key: "STAGE_3",
    label: "Kucing Dewasa",
    shortLabel: "Dewasa",
    minDays: 180,
    maxDays: 365,
    description: "1.5 tahun pertama - kucing dewasa penuh.",
  },
  {
    key: "STAGE_4",
    label: "Kucing Elegan / Royal Cat",
    shortLabel: "Royal",
    minDays: 365,
    maxDays: 730,
    description: "3 tahun - posture gagah, bulu halus, aura istana.",
  },
  {
    key: "STAGE_5",
    label: "Legendary Soulmate Cat",
    shortLabel: "Soulmate",
    minDays: 730,
    maxDays: Number.POSITIVE_INFINITY,
    description: "5 tahun kebersamaan - kucing legendaris jatuh cinta abadi.",
  },
] as const;

export type StageKey = (typeof STAGES)[number]["key"];

export function getStageKey(daysTogether: number): StageKey {
  for (const stage of STAGES) {
    if (daysTogether >= stage.minDays && daysTogether < stage.maxDays) {
      return stage.key;
    }
  }
  return "STAGE_5";
}

export const ACTIONS = ["PET", "FEED", "PLAY", "CLEAN", "SLEEP", "WAKE"] as const;
export type PetAction = (typeof ACTIONS)[number];

export const STATUS_KEYS = ["hunger", "happiness", "energy", "cleanliness"] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];

/**
 * TIDAK ada limit aktivitas harian (ala Pou): semua aksi boleh dilakukan
 * kapan saja tanpa kuota. Yang membatasi secara alami adalah kebutuhan
 * kucing yang turun per jam (lapar, sedih, bau, capek) di computeStatus
 * dan strain bila aksi yang sama ditumpuk berlebihan (applyAction).
 * Yang tetap reset per hari (00.00 WIB, zona Asia/Jakarta) hanyalah
 * HITUNGAN hari ini: kontribusi harian, total aksi untuk strain, dan
 * level emosi hari ini — semuanya dihitung dari InteractionLog sejak
 * tengah malam, jadi otomatis mulai dari nol tiap hari baru.
 */

/**
 * Zona NYAMAN per orang per hari (target rutinitas, BUKAN batas keras):
 * sampai jumlah ini aksi masih berefek penuh untuk kucing dan dihitung
 * sebagai kelengkapan kontribusi harian. Melewatinya efek mulai
 * berkurang (diminishing) — lihat computeActionStrain/applyAction.
 */
export const DAILY_COMFORT_LIMITS: Record<PetAction, number> = {
  PET: 4,
  FEED: 2,
  PLAY: 2,
  CLEAN: 1,
  SLEEP: 1,
  WAKE: 1,
};

/**
 * Total BERDUA (kedua pemain) per hari yang mulai membuat kucing
 * kewalahan — kucing merasakan aksi kedua orang tuanya, jadi yang
 * dihitung di sini totalnya, bukan kuota per orang. Ditambah faktor
 * jeda antar-aksi & stat yang sudah penuh/capek di gameLogic,
 * melewati ambang ini membuat efek berbalik menurunkan stat.
 */
export const DAILY_STRAIN_LIMITS: Record<PetAction, number> = {
  PET: 8,
  FEED: 3,
  PLAY: 4,
  CLEAN: 2,
  SLEEP: 2,
  WAKE: 2,
};

export const DAILY_LIMIT_ORDER = [
  "PET",
  "FEED",
  "PLAY",
  "CLEAN",
  "SLEEP",
  "WAKE",
] as const;

// --- Cozy Parallel Play & Safe Space ---

/** Maksimal keterangan bebas "lagi ngapain" saat me-time (preset atau teks sendiri). */
export const METIME_NOTE_MAX = 60;

/** Status ringan saat me-time (dipilih pemain, ditampilkan apa adanya ke pasangan). */
export const METIME_NOTES = [
  "Lagi butuh waktu sendiri",
  "Sibuk nugas/kerja",
  "Lagi capek sosial",
] as const;
export type MeTimeNote = (typeof METIME_NOTES)[number];

/** Micro-gestures non-verbal antar-pasangan (tercatat di activity log). */
export const MICRO_GESTURES = [
  "TITIP_SNACK",
  "SELIMUTIN",
  "HEADPAT_JARAK_JAUH",
  "KIRIM_LAGU",
] as const;
export type MicroGesture = (typeof MICRO_GESTURES)[number];

/** Durasi kunci botol pesan berjangka (hari). */
export const CAPSULE_DURATIONS = [7, 30, 365] as const;
export type CapsuleDuration = (typeof CAPSULE_DURATIONS)[number];
export const CAPSULE_MAX_LENGTH = 200;

/** Dua pemain dianggap "parallel play" bila terakhir terlihat < 10 menit lalu. */
export const PARALLEL_WINDOW_MS = 10 * 60 * 1000;

/** Awal hari ini di zona Asia/Jakarta (WIB = UTC+7, tanpa DST). */
export function getJakartaTodayStart(from: Date = new Date()): Date {
  const jakarta = new Date(from.getTime() + 7 * 60 * 60 * 1000);
  const startUtc = Date.UTC(
    jakarta.getUTCFullYear(),
    jakarta.getUTCMonth(),
    jakarta.getUTCDate()
  );
  return new Date(startUtc - 7 * 60 * 60 * 1000);
}

/** Tengah malam WIB berikutnya (saat hitungan harian reset). */
export function getJakartaNextMidnight(from: Date = new Date()): Date {
  return new Date(getJakartaTodayStart(from).getTime() + DAY_MS);
}

// --- Opsi kustomisasi kucing ---

export const COLLAR_COLORS = [
  { value: "#FF5C97", label: "Pink" },
  { value: "#E63B2E", label: "Merah" },
  { value: "#E8B34B", label: "Emas" },
  { value: "#2BB87E", label: "Mint" },
  { value: "#8A63EF", label: "Lavender" },
  { value: "#4FA3E0", label: "Biru" },
] as const;

export const PATTERNS = [
  { value: "plain", label: "Polos" },
  { value: "stripes", label: "Garis" },
  { value: "spot", label: "Bercak" },
] as const;

export const BG_THEMES = [
  { value: "day", label: "Siang" },
  { value: "sunset", label: "Senja" },
  { value: "night", label: "Malam" },
] as const;
