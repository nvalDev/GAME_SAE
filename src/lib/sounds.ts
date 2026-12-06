export type CatSound = "purr" | "feed" | "meow" | "mad" | "sleep" | "gombal" | "malu";

const SOUND_FILES: Record<CatSound, string> = {
  purr: "/assets/cat-purr.mp3",
  feed: "/assets/cat-feed.mp3",
  meow: "/assets/cat-meow.mp3",
  mad: "/assets/cat-mad.mp3",
  sleep: "/assets/cat-meow.mp3",
  // cihuy: momen gombal (kata buat dia, note senang, kucing Daniel titip kata manis)
  gombal: "/assets/cihuy.mp3",
  // mwehehe: momen malu (note malu, kucing SAE digelus/dipanggil)
  malu: "/assets/mwehehe.mp3",
};

/**
 * Koordinasi antar-audio di seluruh aplikasi ("musik nyala terus"):
 * di HP hanya boleh satu audio berbunyi — bunyi lain (pesan suara,
 * suara kucing) bisa mem-pause musik latar. Semua bunyi aplikasi
 * melewati sini dan memberi sinyal mulai/selesai ke MusicProvider,
 * yang kemudian melanjutkan musiknya lagi otomatis.
 */
export function notifyExternalAudio(playing: boolean) {
  try {
    window.dispatchEvent(
      new CustomEvent("emeng-ext-audio", { detail: { playing } })
    );
  } catch {
    // abaikan (SSR / browser tanpa window)
  }
}

/** Sinyal mikrofon sedang dipakai untuk merekam pesan suara. */
export function notifyMicActive(active: boolean) {
  try {
    window.dispatchEvent(new CustomEvent("emeng-mic", { detail: { active } }));
  } catch {
    // abaikan
  }
}

/** Putar bunyi sesaat (suara kucing, gestur, dsb) dengan koordinasi:
 *  musik latar dijeda sesaat oleh browser, lalu dilanjutkan provider
 *  begitu bunyi ini selesai. */
export function playOneShot(src: string, volume = 0.55) {
  try {
    const audio = new Audio(src);
    audio.volume = volume;
    notifyExternalAudio(true);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      notifyExternalAudio(false);
    };
    audio.addEventListener("ended", finish, { once: true });
    audio.addEventListener("pause", finish, { once: true });
    const p = audio.play();
    if (p) p.catch(() => finish());
    return audio;
  } catch {
    notifyExternalAudio(false);
    return null;
  }
}

export function playCatSound(kind: CatSound) {
  playOneShot(SOUND_FILES[kind]);
}

export function playCatSoundForAction(action: string) {
  switch (action) {
    case "PET":
      return playCatSound("purr");
    case "FEED":
      return playCatSound("feed");
    case "SLEEP":
      return playCatSound("sleep");
    case "WAKE":
      return playCatSound("sleep");
    default:
      return playCatSound("meow");
  }
}
