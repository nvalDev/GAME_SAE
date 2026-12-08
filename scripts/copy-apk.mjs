import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Salin APK debug hasil build ke folder publik web, supaya bisa diunduh
 * langsung dari situs (halaman masuk -> tombol "UNDUH APK ANDROID").
 *
 * Pakai setelah `npm run cap:apk:debug`:
 *   npm run apk:public
 * Lalu commit `public/downloads/Emeng-Couple-Care.apk` bersama perubahan
 * web-nya — Vercel akan menyajikannya di /downloads/Emeng-Couple-Care.apk.
 */
const source = resolve("android/app/build/outputs/apk/debug/app-debug.apk");
const targetDir = resolve("public/downloads");
const target = resolve(targetDir, "Emeng-Couple-Care.apk");

if (!existsSync(source)) {
  console.error(
    `APK belum ada di ${source}\nBuild dulu: npm run cap:apk:debug`,
  );
  process.exit(1);
}

mkdirSync(targetDir, { recursive: true });
copyFileSync(source, target);
const sizeMb = (statSync(target).size / 1024 / 1024).toFixed(2);
console.log(`OK: ${target} (${sizeMb} MB) siap diunduh dari /downloads/Emeng-Couple-Care.apk`);
