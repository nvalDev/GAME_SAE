import { promises as fs } from "fs";
import os from "os";
import path from "path";

/**
 * Penyimpanan file lagu backsound (pola sama dengan voiceStorage):
 * utama data/music di folder proyek, fallback folder temp bila
 * filesystem utama tidak bisa ditulis.
 */
function candidateDirs(): string[] {
  const dirs = [
    process.env.MUSIC_DIR || null,
    path.join(process.cwd(), "data", "music"),
    path.join(os.tmpdir(), "emeng-music"),
  ].filter((d): d is string => !!d);
  return [...new Set(dirs)];
}

export async function ensureMusicDir(): Promise<string> {
  let lastError: unknown = null;
  for (const dir of candidateDirs()) {
    try {
      await fs.mkdir(dir, { recursive: true });
      const probe = path.join(dir, `.probe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      await fs.writeFile(probe, "");
      await fs.unlink(probe);
      return dir;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Folder penyimpanan lagu tidak bisa ditulis server.");
}

export async function findMusicPath(filename: string): Promise<string | null> {
  const safe = path.basename(filename);
  for (const dir of candidateDirs()) {
    const full = path.join(dir, safe);
    try {
      await fs.stat(full);
      return full;
    } catch {
      // lanjut ke kandidat berikutnya
    }
  }
  return null;
}

export async function deleteMusicFile(filename: string): Promise<void> {
  const safe = path.basename(filename);
  for (const dir of candidateDirs()) {
    try {
      await fs.unlink(path.join(dir, safe));
    } catch {
      // abaikan
    }
  }
}
