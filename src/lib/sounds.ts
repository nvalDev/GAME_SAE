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

export function playCatSound(kind: CatSound) {
  try {
    const audio = new Audio(SOUND_FILES[kind]);
    audio.volume = 0.55;
    const p = audio.play();
    if (p) p.catch(() => undefined);
  } catch {
    // audio tidak tersedia - abaikan
  }
}

export function playCatSoundForAction(action: string) {
  switch (action) {
    case "PET":
      return playCatSound("purr");
    case "FEED":
      return playCatSound("feed");
    case "SLEEP":
    case "WAKE":
      return playCatSound("sleep");
    default:
      return playCatSound("meow");
  }
}
