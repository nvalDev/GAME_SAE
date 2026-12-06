import { promises as fs } from "fs";
import os from "os";
import path from "path";

/**
 * Penyimpanan file pesan suara di server.
 *
 * Utama: data/voice di folder proyek (dev lokal). Bila folder itu tidak
 * bisa ditulis (mis. serverless/read-only filesystem), otomatis fallback
 * ke folder temp OS — supaya upload tidak gagal hanya karena lokasi.
 * Semua route voice (upload, ganti, hapus, putar) wajib lewat helper ini
 * agar selalu sepakat soal di mana file berada.
 */
function candidateDirs(): string[] {
  const dirs = [
    process.env.VOICE_DIR || null,
    path.join(process.cwd(), "data", "voice"),
    path.join(os.tmpdir(), "emeng-voice"),
  ].filter((d): d is string => !!d);
  return [...new Set(dirs)];
}

/** Pilih folder suara yang terbukti bisa ditulis; lempar error terakhir bila semua gagal. */
export async function ensureVoiceDir(): Promise<string> {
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
    : new Error("Folder penyimpanan suara tidak bisa ditulis server.");
}

/** Cari file suara di semua kandidat folder (untuk playback/hapus). */
export async function findVoicePath(filename: string): Promise<string | null> {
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

/** Hapus file suara dari folder mana pun ia berada; diam bila sudah tidak ada. */
export async function deleteVoiceFile(filename: string): Promise<void> {
  const safe = path.basename(filename);
  for (const dir of candidateDirs()) {
    try {
      await fs.unlink(path.join(dir, safe));
    } catch {
      // abaikan — file mungkin sudah tidak ada di folder ini
    }
  }
}

export const VOICE_ALLOWED_EXT = new Set(["webm", "m4a", "mp3", "ogg", "wav"]);

/** Tentukan ekstensi file dari nama file upload / mime type rekaman. */
export function voiceExtFrom(name: string, mime: string): string {
  const extFromName = name.split(".").pop()?.toLowerCase() ?? "";
  if (VOICE_ALLOWED_EXT.has(extFromName)) return extFromName;
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("mpeg")) return "mp3";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  return "webm";
}
