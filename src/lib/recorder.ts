/**
 * Helper perekaman pesan suara di browser (dipakai PlayerProgress &
 * ChatHistory agar perilakunya identik).
 *
 * Urutan mime DIPRIORITASKAN ke mp4: hasil rekaman mp4 bisa diputar di
 * semua browser termasuk Safari/iPhone, sedangkan webm/opus tidak bisa
 * diputar <audio> di Safari. Chrome yang tidak mendukung rekam mp4 akan
 * jatuh ke webm secara otomatis.
 */
const MIME_CANDIDATES = [
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
] as const;

export function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const c of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      // browser tertentu melempar untuk mime aneh — lanjut ke berikutnya
    }
  }
  return "";
}

/** Stop recorder dengan aman: tidak melempar walau sudah inactive (perilaku beda antar-browser). */
export function safeStopRecorder(rec: MediaRecorder | null | undefined): void {
  try {
    if (rec && rec.state !== "inactive") rec.stop();
  } catch {
    // abaikan — onstop mungkin tidak terpicu, tapi UI tidak boleh crash
  }
}

export function recorderExt(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m.includes("mp4")) return "m4a";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("mpeg")) return "mp3";
  if (m.includes("wav")) return "wav";
  return "webm";
}

const MIC_UNSUPPORTED = "MicUnsupportedError";

/**
 * Lempar Error berlabel MicUnsupportedError dengan pesan yang tepat bila
 * browser/konteks saat ini memang tidak bisa merekam. Penyebab paling
 * sering: halaman dibuka lewat http://IP-LAN (bukan https/localhost) —
 * getUserMedia memang hanya tersedia di secure context.
 */
export function throwIfMicUnsupported(): void {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    const e = new Error(
      "Mic hanya bisa dibuka dari HTTPS atau localhost ya ♥ Kalau dibuka dari HP lewat alamat IP (http://192...), mic-nya diblokir browser. Buka lewat https atau di komputer (localhost) untuk merekam."
    );
    e.name = MIC_UNSUPPORTED;
    throw e;
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    const e = new Error(
      "Browser ini tidak bisa membuka mikrofon. Coba browser terbaru (Chrome/Safari) ya ♥"
    );
    e.name = MIC_UNSUPPORTED;
    throw e;
  }
  if (typeof MediaRecorder === "undefined") {
    const e = new Error(
      "Browser ini tidak mendukung perekam suara. Coba Chrome/Safari terbaru ya ♥"
    );
    e.name = MIC_UNSUPPORTED;
    throw e;
  }
}

/** Terjemahkan error getUserMedia/MediaRecorder menjadi pesan yang actionable. */
export function describeMicError(e: unknown): string {
  if (e instanceof Error && e.name === MIC_UNSUPPORTED) return e.message;
  const name = e instanceof Error ? e.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return "Izin mikrofon ditolak ♥ Izinkan akses mikrofon untuk situs ini di pengaturan browser (ikon gembok/alamat), lalu coba lagi ya.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "Mikrofon tidak ditemukan ♥ Sambungkan/aktifkan mic dulu ya, lalu coba lagi.";
    case "NotReadableError":
    case "AbortError":
      return "Mikrofon lagi dipakai aplikasi lain ♥ Tutup dulu aplikasi yang memakai mic, lalu coba lagi ya.";
    default:
      return "Tidak bisa membuka mikrofon. Coba lagi ya ♥";
  }
}
