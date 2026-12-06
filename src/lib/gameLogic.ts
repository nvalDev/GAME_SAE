import {
  DAY_MS,
  DAILY_COMFORT_LIMITS,
  DAILY_STRAIN_LIMITS,
  STATUS_KEYS,
  STAGES,
  type PetAction,
  type StageKey,
} from "./constants";

export interface PetStatus {
  hunger: number;
  happiness: number;
  energy: number;
  cleanliness: number;
}

export type PetMood =
  | "happy"
  | "calm"
  | "hungry"
  | "sad"
  | "lonely"
  | "overfull"
  | "dirty"
  | "tired"
  | "sleeping";

/**
 * Konteks waktu untuk decay & mood: kapan terakhir kucing dirawat/diajak
 * interaksi (dari interactionLog), dan apakah ia sedang tidur.
 */
export interface StatusContext {
  lastInteractionAt?: Date | string | null;
  sleeping?: boolean;
  /** Safe Space: salah satu pemain sedang me-time — decay hunger/happiness/energy di-pause. */
  meTime?: boolean;
}

/** Berapa jam sejak kucing terakhir dirawat/diajak interaksi. */
export function neglectHoursSince(
  lastInteractionAt: Date | string | null | undefined,
  from: Date | string | null | undefined,
  now: Date = new Date()
): number {
  const start = lastInteractionAt ?? from;
  if (!start) return 0;
  const ms = now.getTime() - new Date(start).getTime();
  return Math.max(0, ms / (1000 * 60 * 60));
}

/** Ambang jam ditinggal sampai kucingnya kesepian/sedih. */
export const LONELY_AFTER_HOURS = 12;

/**
 * Skor kontribusi HARIAN pemain (0..1): rata-rata kelengkapan rutinitas
 * nyaman harian per jenis aksi. Tiap jenis aksi hanya dihitung sampai
 * batas nyamannya (kehilangan nilai lebih dari itu tidak menambah),
 * dan keenam jenis aksi berbobot sama — jadi 1 aksi saja hanya beberapa
 * persen, 100% hanya bila rutinitas harian seimbang benar-benar lengkap.
 */
export function computeDailyContribution(
  todayCounts: Record<string, number | undefined>
): number {
  const entries = Object.entries(DAILY_COMFORT_LIMITS) as [PetAction, number][];
  const sum = entries.reduce((acc, [action, comfort]) => {
    const used = Math.min(todayCounts[action] ?? 0, comfort);
    return acc + used / comfort;
  }, 0);
  return entries.length > 0 ? sum / entries.length : 0;
}

export interface PetActionResult {
  status: PetStatus;
  xpGain: number;
  sleeping: boolean;
  /** Seberapa berlebihan aksi ini bagi kucing: 0 = nyaman, 1 = parah. */
  strain: number;
  reaction: ActionReaction;
  /** Kalimat reaksi kucing (untuk bubble chat / pemberitahuan pemain). */
  message: string;
}

/** Reaksi kucing terhadap aksi perawatan yang diterimanya. */
export type ActionReaction = "nyaman" | "bosan" | "sebal" | "kesal";

/**
 * Konteks pemakaian aksi hari ini — yang dirasakan kucing berasal dari
 * KEDUA pemain + seberapa rapat aksi yang sama dilakukan berurutan.
 */
export interface ActionContext {
  /** Aksi sama oleh pemain ini hari ini (sebelum aksi sekarang). */
  actorToday?: number;
  /** Aksi sama oleh kedua pemain hari ini (sebelum aksi sekarang). */
  totalToday?: number;
  /** Menit sejak aksi sama terakhir (oleh siapa pun); null bila belum pernah hari ini. */
  minutesSinceLastSame?: number | null;
}

export function reactionLabel(reaction: ActionReaction): string {
  switch (reaction) {
    case "nyaman":
      return "NYAMAN ♥";
    case "bosan":
      return "MULAI BOSAN...";
    case "sebal":
      return "MINTA JEDA...";
    case "kesal":
      return "MAU ISTIRAHAT DULU...";
  }
  return "NYAMAN ♥";
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * Hitung jumlah hari bersama sejak adoptedAt / anniversaryStartDate.
 */
export function getDaysTogether(
  pet: { adoptedAt: Date; anniversaryStartDate?: Date | null },
  now: Date = new Date()
): number {
  const start =
    pet.anniversaryStartDate && pet.anniversaryStartDate < pet.adoptedAt
      ? pet.anniversaryStartDate
      : pet.adoptedAt;
  const ms = now.getTime() - new Date(start).getTime();
  if (ms <= 0) return 0;
  return Math.floor(ms / DAY_MS);
}

/**
 * Tentukan stage perkembangan kucing berdasarkan hari bersama (0-6 tahun).
 */
export function getStageForDays(daysTogether: number): (typeof STAGES)[number] {
  for (const stage of STAGES) {
    if (daysTogether >= stage.minDays && daysTogether < stage.maxDays) {
      return stage;
    }
  }
  return STAGES[STAGES.length - 1];
}

export function getStageKeyForDays(daysTogether: number): StageKey {
  return getStageForDays(daysTogether).key;
}

/**
 * Hitung status (hunger/kenyang, happiness, energy, cleanliness) dengan
 * decay berbasis selisih waktu sejak lastUpdatedAt, ditambah efek silang
 * antar-stat dan rasa kesepian — seperti kucing beneran:
 *  - lapar berat menyeret bahagia & energi ikut turun,
 *  - kekenyangan bikin tidak nyaman, ngantuk dan belepotan,
 *  - energi penuh membuat lebih cepat lapar (aktif membakar kalori),
 *  - kotor/capek/sedih membuat bahagia ikut turun,
 *  - dibiarkan tanpa interaksi berjam-jam membuat kucing kesepian:
 *    bahagia tergerus makin cepat seiring lama ditinggal.
 * Disimulasikan per jam (maks 48 langkah) karena laju tiap stat bergantung
 * nilai stat lainnya yang bergerak bersamaan. Stat yang semuanya sehat
 * dan baru saja dirawat berkurang dengan laju dasar seperti sebelumnya.
 */
export function computeStatus(
  pet: {
    hunger: number;
    happiness: number;
    energy: number;
    cleanliness: number;
    lastUpdatedAt: Date;
    sleeping?: boolean;
  },
  now: Date = new Date(),
  ctx: StatusContext = {}
): PetStatus {
  const hours = Math.max(
    0,
    (now.getTime() - new Date(pet.lastUpdatedAt).getTime()) / (1000 * 60 * 60)
  );
  if (hours <= 0) {
    return {
      hunger: Math.round(pet.hunger),
      happiness: Math.round(pet.happiness),
      energy: Math.round(pet.energy),
      cleanliness: Math.round(pet.cleanliness),
    };
  }

  const sleeping = ctx.sleeping ?? pet.sleeping ?? false;
  let neglectHours = neglectHoursSince(
    ctx.lastInteractionAt,
    pet.lastUpdatedAt,
    // Titik mulai simulasi adalah lastUpdatedAt: jam ditinggal dihitung
    // dari interaksi terakhir sampai sekarang, lalu maju seiring simulasi.
    now
  );
  // neglectHours di atas dihitung sampai `now`; mundur ke awal simulasi:
  neglectHours = Math.max(0, neglectHours - hours);

  const s: PetStatus = {
    hunger: pet.hunger,
    happiness: pet.happiness,
    energy: pet.energy,
    cleanliness: pet.cleanliness,
  };
  const clampStat = (v: number) => Math.min(100, Math.max(0, v));

  // Langkah maks 1 jam; untuk jeda sangat panjang pakai langkah lebih besar
  // (hasil akhirnya tetap 0 semua, hanya soal kecepatan hitung).
  const stepHours = hours > 48 ? hours / 48 : 1;
  let remaining = hours;
  while (remaining > 0) {
    const step = Math.min(stepHours, remaining);

    // Laju dasar per jam (ala Pou: kebutuhan turun terus tiap jam).
    // Sekali mandi (+30) bertahan ~1 hari, makan (+35) ~setengah hari,
    // jadi kucing memang perlu dirawat tiap hari — tidak bisa sekali
    // rawat lalu ditinggal berhari-hari dengan stat penuh.
    let dHunger = sleeping ? -1.5 : -3;
    let dHappiness = sleeping ? -0.4 : -1.2;
    let dEnergy = sleeping ? 3 : -0.8; // tidur memulihkan energi
    let dCleanliness = sleeping ? -0.5 : -1.2; // tidak mandi -> bau dalam ~2 hari

    // Efek silang: stat ekstrem menyeret stat lain.
    const lowFullness = clamp01((30 - s.hunger) / 30);
    const overfull = clamp01((s.hunger - 85) / 15);
    const lowEnergy = clamp01((30 - s.energy) / 30);
    const highEnergy = clamp01((s.energy - 85) / 15);
    const lowClean = clamp01((30 - s.cleanliness) / 30);
    const lowHappiness = clamp01((30 - s.happiness) / 30);

    dHappiness -= 1.2 * lowFullness; // lapar berat -> sedih
    dEnergy -= 0.5 * lowFullness; //    ... dan lemas
    dHappiness -= 1.4 * overfull; // kekenyangan -> tidak nyaman
    dEnergy -= 0.9 * overfull; //    ... ngantuk kembung
    dCleanliness -= 0.25 * overfull; // ... belepotan
    dHappiness -= 1.0 * lowEnergy; // capek berat -> sebal/sedih
    dHunger -= 1.2 * highEnergy; // energi penuh -> cepat lapar lagi
    dHappiness -= 0.9 * lowClean; // kotor -> tidak nyaman
    if (!sleeping) {
      dEnergy -= 0.4 * lowHappiness; // sedih -> lesu, malas bergerak
    }
    dCleanliness -= 0.2 * lowHappiness; // sedih -> kurang grooming

    // Kesepian: makin lama ditinggal tanpa interaksi, bahagia makin
    // tergerus. Saat tidur efeknya jauh lebih pelan.
    const loneliness = clamp01((neglectHours - 6) / 18);
    dHappiness -= 1.8 * loneliness * (sleeping ? 0.3 : 1);
    if (neglectHours > 24) {
      dCleanliness -= 0.1 * clamp01((neglectHours - 24) / 24);
    }

    // Safe Space (me-time): hunger/happiness/energy benar-benar di-pause
    // (termasuk efek silang & kesepiannya) supaya tidak ada rasa bersalah
    // saat pemiliknya butuh ruang. Cleanliness tetap berjalan seperti biasa.
    if (ctx.meTime) {
      dHunger = 0;
      dHappiness = 0;
      dEnergy = 0;
    }

    s.hunger = clampStat(s.hunger + dHunger * step);
    s.happiness = clampStat(s.happiness + dHappiness * step);
    s.energy = clampStat(s.energy + dEnergy * step);
    s.cleanliness = clampStat(s.cleanliness + dCleanliness * step);

    remaining -= step;
    neglectHours += step;
  }

  return {
    hunger: Math.round(s.hunger),
    happiness: Math.round(s.happiness),
    energy: Math.round(s.energy),
    cleanliness: Math.round(s.cleanliness),
  };
}

export function getStatusValues(pet: {
  hunger: number;
  happiness: number;
  energy: number;
  cleanliness: number;
}): PetStatus {
  return {
    hunger: pet.hunger,
    happiness: pet.happiness,
    energy: pet.energy,
    cleanliness: pet.cleanliness,
  };
}

/**
 * "Kekenyangan / kejenuhan" aksi ini untuk kucing (0..1).
 *
 * Kucing beneran tidak merasakan "kuota per orang" — ia merasakan:
 *  1. total aksi yang sama hari ini dari kedua orang tuanya,
 *  2. rapatnya aksi itu dilakukan berurutan (burst), dan
 *  3. kondisi tubuhnya sekarang (sudah kenyang? sudah capek? sudah bersih?).
 * Aksi yang dilakukan saat kucing memang butuh (mis. makan malam setelah
 * seharian lapar) tetap berefek penuh walau total hariannya tinggi,
 * karena faktor (2) dan (3)-nya rendah.
 */
export function computeActionStrain(
  status: PetStatus,
  action: string,
  ctx: ActionContext = {}
): number {
  const totalToday = ctx.totalToday ?? ctx.actorToday ?? 0;
  const strainLimit =
    DAILY_STRAIN_LIMITS[action as PetAction] ?? 3;
  const countRatio = totalToday / strainLimit;

  // Seberapa "penuh" kucing untuk aksi ini sekarang (0 = masih butuh).
  let satiety = 0;
  let satietyWeight = 0.3;
  switch (action) {
    case "FEED":
      satiety = clamp01((status.hunger - 75) / 25);
      satietyWeight = 0.55;
      break;
    case "PET":
      satiety = clamp01((status.happiness - 88) / 12);
      satietyWeight = 0.3;
      break;
    case "PLAY":
      satiety = clamp01((45 - status.energy) / 45);
      satietyWeight = 0.5;
      break;
    case "CLEAN":
      satiety = clamp01((status.cleanliness - 70) / 30);
      satietyWeight = 0.35;
      break;
    case "SLEEP":
      satiety = clamp01((status.energy - 70) / 30);
      satietyWeight = 0.25;
      break;
    case "WAKE":
      satiety = clamp01((status.energy - 80) / 20);
      satietyWeight = 0.25;
      break;
    default:
      break;
  }

  // Rapatnya aksi yang sama berurutan: spam dalam hitungan menit = sebal.
  const mins = ctx.minutesSinceLastSame;
  const burst =
    mins === null || mins === undefined || !Number.isFinite(mins) || mins < 0
      ? 0
      : mins <= 2
        ? 1
        : mins <= 10
          ? 0.65
          : mins <= 30
            ? 0.35
            : mins <= 90
              ? 0.15
              : 0;

  let strain =
    burst * 0.55 +
    satiety * satietyWeight +
    // Jumlah hari ini memperberat HANYA bila kucingnya sudah penuh/capek
    // atau aksinya dilakukan beruntun rapat — aksi berjarak yang memang
    // dibutuhkan kucing tetap nyaman walau total hariannya tinggi.
    countRatio * (satiety * 0.3 + burst * 0.3) +
    Math.max(0, countRatio - 1) * 0.5;

  // Kucing yang lagi stres (bahagia rendah) makin tidak sabar dimandikan/diajak main.
  if ((action === "CLEAN" || action === "PLAY") && status.happiness < 35) {
    strain += 0.12;
  }
  // Stat lain yang ekstrem ikut membuat aksi ini tidak menyenangkan:
  if (action === "PLAY" && status.hunger < 25) strain += 0.15; // main saat lapar berat
  if (action === "FEED" && status.energy < 20) strain += 0.15; // capek banget, nafsu makan turun
  if (action === "CLEAN" && status.energy < 20) strain += 0.15; // dimandikan saat capek berat

  return clamp01(strain);
}

function reactionForStrain(strain: number): ActionReaction {
  if (strain < 0.3) return "nyaman";
  if (strain < 0.55) return "bosan";
  if (strain < 0.8) return "sebal";
  return "kesal";
}

// Nada bahasa: lucu & no-pressure untuk cewek avoidant — batas kucing
// selalu disampaikan manis ("me-time dulu ya", "besok lagi ya"), tidak
// pernah marah sungguhan atau menyalahkan pemain. Lihat Tone Guide di README.
const REACTION_MESSAGES: Record<string, Record<ActionReaction, string>> = {
  FEED: {
    nyaman: "Nyam nyam... ehe ◆",
    bosan: "Hmm... mulai kenyang nih. Pelan-pelan aja ya ◆",
    sebal: "Kenyang... cukup dulu ya, makasih ◆",
    kesal: "Perutku penuh... istirahat dulu ya. Besok makan lagi ◆",
  },
  PET: {
    nyaman: "Purr... digelus pelan-pelan ♥",
    bosan: "Ehe... cukup segini dulu ya elusnya ♥",
    sebal: "Ekornya kibar-kibar... me-time dulu ya ♥",
    kesal: "Cukup dulu ya... aku mau santai dulu. Besok digelus lagi ♥",
  },
  PLAY: {
    nyaman: "Ayo main pelan-pelan ★",
    bosan: "Seru... tapi mulai capek nih, pelan-pelan ya ★",
    sebal: "Capek... istirahat dulu ya. Mainnya besok lagi ★",
    kesal: "Aku capek & lapar... istirahat dulu ya. Mainnya pelan-pelan lagi nanti ★",
  },
  CLEAN: {
    nyaman: "Segar... makasih ya ●",
    bosan: "Basah lagi... pelan-pelan aja ya ●",
    sebal: "Cukup dulu ya mandinya... aku mau kering dulu ●",
    kesal: "Aku stres kalau dimandiin terus... jeda dulu ya ●",
  },
  SLEEP: {
    nyaman: "Ngantuk... bobok dulu ya ☾",
    bosan: "Baru bangun... ngantuknya belum datang ☾",
    sebal: "Habis bangun tidur... istirahat dulu ya ☾",
    kesal: "Tidur-bangun terus... badanku remuk. Jeda dulu ya ☾",
  },
  WAKE: {
    nyaman: "Selamat pagi... ehe ☀",
    bosan: "Hmm... baru sebentar boboknya ☀",
    sebal: "Dibangunin lagi... ngantuk nih. Pelan-pelan aja ya ☀",
    kesal: "Bangun-tidur terus... aku pusing. Istirahat dulu ya ☀",
  },
};

/**
 * Terapkan efek aksi perawatan pada status, ala kucing beneran:
 * efek positif selalu penuh hanya saat kucingnya nyaman. Semakin
 * berlebihan (strain tinggi), efek positif menyusut sampai nyaris nol,
 * XP berhenti, dan efek samping negatifnya mulai menurunkan stat —
 * kucing kekenyangan, kesal dielus terus, capek diajak main, stres dimandikan.
 */
export function applyAction(
  status: PetStatus,
  action: string,
  now: Date = new Date(),
  ctx: ActionContext = {}
): PetActionResult {
  void now;
  const s = { ...status };
  let xpBase = 0;
  let sleeping = false;

  const strain = computeActionStrain(status, action, ctx);
  const reaction = reactionForStrain(strain);
  // Efek baik menyusut seiring strain; efek samping negatif (main bikin
  // capek, tidur bikin lapar, dst.) tetap dibayar penuh.
  const benefitScale = Math.max(0.15, 1 - strain * 0.85);
  // Hukuman "kesal" baru muncul setelah strain melewati 0.5, makin besar makin perih.
  const penaltyFactor = strain <= 0.5 ? 0 : (strain - 0.5) / 0.5;

  const gain = (key: keyof PetStatus, amount: number) => {
    s[key] += amount * benefitScale;
  };
  const pay = (key: keyof PetStatus, amount: number) => {
    s[key] += amount;
  };

  switch (action) {
    case "FEED":
      gain("hunger", 35);
      gain("happiness", 5);
      xpBase = 5;
      if (penaltyFactor > 0) {
        // Kekenyangan: sebal, belepotan, lalu ngantuk kembung.
        pay("happiness", -8 * penaltyFactor);
        pay("cleanliness", -5 * penaltyFactor);
        pay("energy", -4 * penaltyFactor);
      }
      break;
    case "PET":
      gain("happiness", 8);
      gain("energy", 2);
      xpBase = 3;
      if (penaltyFactor > 0) {
        // Overstimulation: kucing beneran mendadak sebal lalu menjauh.
        pay("happiness", -10 * penaltyFactor);
        pay("energy", -4 * penaltyFactor);
      }
      break;
    case "PLAY":
      gain("happiness", 12);
      pay("energy", -10);
      pay("hunger", -6);
      xpBase = 8;
      if (penaltyFactor > 0) {
        // Main paksa saat capek/lapar: makin letoy, makin sebal.
        pay("happiness", -8 * penaltyFactor);
        pay("energy", -6 * penaltyFactor);
        pay("hunger", -4 * penaltyFactor);
      }
      break;
    case "CLEAN":
      gain("cleanliness", 30);
      gain("happiness", 4);
      xpBase = 2;
      if (penaltyFactor > 0) {
        // Kucing dimandikan berulang kali itu stres, bukan senang.
        pay("happiness", -12 * penaltyFactor);
        pay("energy", -4 * penaltyFactor);
      }
      break;
    case "SLEEP":
      sleeping = true;
      gain("energy", 20);
      pay("hunger", -4);
      pay("happiness", -3);
      xpBase = 1;
      if (penaltyFactor > 0) {
        pay("happiness", -6 * penaltyFactor);
        pay("hunger", -3 * penaltyFactor);
      }
      break;
    case "WAKE":
      gain("energy", 10);
      xpBase = 1;
      if (penaltyFactor > 0) {
        // Dibangunkan berulang kali = grogi & sebal.
        pay("happiness", -5 * penaltyFactor);
      }
      break;
    default:
      break;
  }

  // Efek silang sesaat: stat lain yang ekstrem mengubah rasa aksi ini —
  // seperti kucing beneran, semua statnya saling terhubung.
  // (relief = efek baik mengikuti benefitScale, hurt = efek buruk penuh)
  const relief = (key: keyof PetStatus, amount: number) => {
    s[key] += amount * benefitScale;
  };
  const hurt = (key: keyof PetStatus, amount: number) => {
    s[key] -= amount;
  };

  if (action !== "WAKE" && status.hunger < 25) {
    // Lapar berat: makan & dielus terasa lega, main/mandi makin sebal.
    if (action === "FEED") relief("happiness", 4);
    if (action === "PET") relief("happiness", 3);
    if (action === "PLAY") {
      hurt("happiness", 6);
      hurt("energy", 3);
    }
    if (action === "CLEAN") hurt("happiness", 4);
  }
  if (status.hunger > 85) {
    // Kekenyangan: diajak lari/mandi/tidur sekarang itu tidak enak.
    if (action === "PLAY") {
      hurt("happiness", 4);
      hurt("energy", 3);
    }
    if (action === "CLEAN") hurt("happiness", 3);
    if (action === "SLEEP") hurt("happiness", 3);
  }
  if (status.energy < 25) {
    // Capek berat: dimandikan itu melelahkan, tidur terasa melegakan.
    if (action === "CLEAN") {
      hurt("happiness", 5);
      hurt("energy", 3);
    }
    if (action === "PET") hurt("happiness", 2);
    if (action === "SLEEP") relief("happiness", 3);
  }
  if (status.energy > 85) {
    // Energi meledak-ledak: main jadi seru, disuruh tidur jadi sebal.
    if (action === "PLAY") relief("happiness", 4);
    if (action === "SLEEP") hurt("happiness", 4);
  }
  if (status.cleanliness < 25 && action !== "CLEAN") {
    // Kotor berat: makan belepotan, dielus lengket, main makin kotor.
    if (action === "FEED") {
      hurt("cleanliness", 3);
      hurt("happiness", 2);
    }
    if (action === "PET") hurt("happiness", 3);
    if (action === "PLAY") hurt("cleanliness", 3);
  }
  if (action === "CLEAN" && status.cleanliness < 25) {
    relief("happiness", 3); // lega akhirnya bersih lagi
  }
  if (action === "PET" && status.happiness < 25) {
    relief("happiness", 3); // lagi sedih memang paling butuh ditemani
  }

  // Spam tidak boleh jadi ladang XP: nyaman = penuh, bosan = separuh,
  // sebal = remah, kesal = tidak ada sama sekali.
  const xpGain =
    xpBase === 0
      ? 0
      : strain < 0.3
        ? xpBase
        : strain < 0.55
          ? Math.ceil(xpBase * 0.5)
          : strain < 0.8
            ? 1
            : 0;

  const clamp100 = (v: number) => Math.min(100, Math.max(0, v));

  return {
    status: {
      hunger: Math.round(clamp100(s.hunger)),
      happiness: Math.round(clamp100(s.happiness)),
      energy: Math.round(clamp100(s.energy)),
      cleanliness: Math.round(clamp100(s.cleanliness)),
    },
    xpGain,
    sleeping,
    strain: Math.round(strain * 100) / 100,
    reaction,
    message: REACTION_MESSAGES[action]?.[reaction] ?? "",
  };
}

/**
 * Hitung level dari total XP (100 XP per level).
 */
export function computeLevel(xp: number): { level: number; xpInLevel: number; xpNext: number } {
  const level = Math.floor(xp / 100) + 1;
  const xpInLevel = xp % 100;
  const xpNext = 100;
  return { level, xpInLevel, xpNext };
}

export interface MoodContext {
  /** Jam sejak terakhir dirawat/diajak interaksi (neglectHoursSince). */
  neglectHours?: number;
}

/**
 * Tentukan mood kucing dari status + seberapa lama ia ditinggal.
 * Kucing yang dibiarkan berjam-jam jadi kesepian/sedih walau statnya
 * belum anjlok — dan mood ini juga yang menggerus bahagia lebih cepat
 * di computeStatus.
 */
export function getMood(
  status: PetStatus,
  sleeping: boolean,
  ctx: MoodContext = {}
): PetMood {
  if (sleeping) return "sleeping";
  if (status.hunger < 15) return "hungry";
  if ((ctx.neglectHours ?? 0) >= LONELY_AFTER_HOURS) return "lonely";
  if (status.happiness < 25) return "sad";
  if (status.hunger < 25) return "hungry";
  if (status.hunger > 90) return "overfull";
  if (status.cleanliness < 25) return "dirty";
  if (status.energy < 25) return "tired";
  if (status.happiness < 55) return "calm";
  return "happy";
}

export const STATUS_META: Record<
  string,
  { label: string; color: string; hint: string }
> = {
  hunger: { label: "Kenyang", color: "#FF7043", hint: "Dapat makan" },
  happiness: { label: "Bahagia", color: "#FF5C97", hint: "Dielus / disayang" },
  energy: { label: "Energi", color: "#8A63EF", hint: "Istirahat / tidur" },
  cleanliness: { label: "Bersih", color: "#2BB87E", hint: "Mandikan" },
};

export { STATUS_KEYS };
