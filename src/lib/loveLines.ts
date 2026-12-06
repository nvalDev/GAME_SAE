/**
 * Bank kata-kata manis untuk love-note & bubble idle antar-kucing.
 *
 * psst... ini rahasia kecil Daniel 🤫 (jangan bilang SAE dulu ya)
 *
 * Nada (lihat Tone Guide di README): lucu, lembut, no-pressure untuk
 * SAE yang avoidant — tujuannya membebaskan, bukan menekan: balasan
 * pendek tetap dihargai, ruang pribadi dihormati, kangen disampaikan
 * tanpa guilt-trip. Semua baris <= 80 karakter agar muat di input
 * love-note (maxLength 80) maupun bubble chat.
 */

/** Kata-kata Daniel untuk SAE (dipakai bubble idle kucing Daniel + saran composer saat penerima SAE). */
export const DANIEL_TO_SAE_LINES: string[] = [
  "Hmph... tapi aku kangen kamu terus sih ♥",
  "Kamu nggak perlu balas cepat-cepat. Aku di sini aja ♥",
  "Balasan pendekmu pun aku suka kok. Serius ♥",
  "Kalau mau sendiri dulu, nggak apa-apa. Aku ngerti ♥",
  "Kamu bebas mau ke mana aja. Aku di sini aja ♥",
  "Hari ini kamu sudah bertahan, itu keren ♥",
  "Pelan-pelan aja ya... kita nggak buru-buru kok ♥",
  "Satu ♥ aja dari kamu cukup bikin hariku bagus",
  "Kucingku titip salam buat kucingmu. Ehe ♥",
  "Kalau lagi capek, cerita dikit aja juga nggak apa-apa ♥",
  "Aku nggak marah kalau kamu lama bales. Santai aja ♥",
  "Kamu diam sebentar pun aku ngerti. Aku tetap di sini ♥",
  "Hmph... senyum dikit dong? Nah gitu. Bagus ♥",
  "Kamu nggak sendirian ya, walau lagi pengen sendiri ♥",
  "Terima kasih sudah datang hari ini. Serius, makasih ♥",
  "Kita pelan-pelan aja ya, nanti juga kebiasa ♥",
  "Aku suka kamu yang apa adanya. Nggak usah sok kuat ♥",
  "Kalau kangen bilang aja... atau nggak usah, aku tahu kok ♥",
  "Hari ini rasanya pengen bilang: kamu disayang ya ♥",
  "Psst... ini rahasia kecil: kamu favoritku ♥",
  "Nggak usah jadi orang lain. Jadi kamu aja, aku suka ♥",
  "Kamu boleh istirahat dari aku juga. Aku sabar kok ♥",
  "Dua kata darimu sudah cukup. Satu kata juga nggak apa-apa ♥",
  "Yuk, pelan-pelan dekat lagi... kalau kamu siap aja ♥",
];

/** Balasan malu-malu khas SAE untuk Daniel (bubble idle kucing SAE + saran composer saat penerima Daniel). */
export const SAE_TO_DANIEL_LINES: string[] = [
  "Ehe... makasih ya ♥",
  "Aku baca kok... pelan-pelan aja ya ♥",
  "Huhu... iya, aku di sini juga ♥",
  "Kangen sih... tapi malu ♥",
  "Makasih sudah nggak maksa aku ♥",
  "Balasnya pendek nggak apa-apa kan? ♥",
  "Ehe... kucingku juga kangen kucingmu ♥",
  "Aku lagi me-time... bentar lagi ke sini kok ♥",
  "Makasih ya... kamu baik banget ♥",
  "Hmm... iya. Aku sayang juga sih ♥",
  "Pelan-pelan ya... aku mau kok ♥",
  "Ehe... jangan bilang siapa-siapa ya ♥",
];

/** Acak satu baris, hindari pengulangan baris yang sama bila masih ada pilihan lain. */
export function pickLine(lines: string[], exclude?: string | null): string {
  if (lines.length === 0) return "";
  if (lines.length === 1) return lines[0];
  let next = lines[Math.floor(Math.random() * lines.length)];
  if (next === exclude) {
    next = lines[Math.floor(Math.random() * lines.length)];
    if (next === exclude) {
      const alt = lines.find((l) => l !== exclude);
      if (alt) next = alt;
    }
  }
  return next;
}
