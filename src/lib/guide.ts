export interface StampDef {
  key: string;
  glyph: string;
  title: string;
  chapter: "rawat" | "botol" | "suasana" | "rahasia";
}

/** 16 cap koleksi yang terbuka saat pemain benar-benar mencoba fiturnya. */
export const STAMPS: StampDef[] = [
  { key: "pet", glyph: "♥", title: "Elus", chapter: "rawat" },
  { key: "feed", glyph: "◆", title: "Makan", chapter: "rawat" },
  { key: "play", glyph: "★", title: "Main", chapter: "rawat" },
  { key: "clean", glyph: "●", title: "Mandi", chapter: "rawat" },
  { key: "sleep", glyph: "☾", title: "Tidur", chapter: "rawat" },
  { key: "boop", glyph: "◔", title: "Boop", chapter: "rawat" },
  { key: "zoomies", glyph: "✦", title: "Zoomies", chapter: "rawat" },
  { key: "yarn", glyph: "◉", title: "Benang", chapter: "rawat" },
  { key: "call", glyph: "♪", title: "Panggil", chapter: "rawat" },
  { key: "metime", glyph: "▤", title: "Kardus", chapter: "botol" },
  { key: "bottle", glyph: "◈", title: "Botol", chapter: "botol" },
  { key: "achievement", glyph: "★", title: "Pencapaian", chapter: "rahasia" },
  { key: "music", glyph: "♫", title: "Musik", chapter: "suasana" },
  { key: "theme", glyph: "☀", title: "Suasana", chapter: "suasana" },
  { key: "rain", glyph: "♧", title: "Hujan", chapter: "suasana" },
  { key: "cozy", glyph: "☽", title: "Cozy", chapter: "suasana" },
];

export type StampKey = (typeof STAMPS)[number]["key"];
export type StampMap = Partial<Record<StampKey, boolean>>;
