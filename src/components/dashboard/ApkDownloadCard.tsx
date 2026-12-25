/**
 * Unduhan APK di dalam ruangan: disajikan oleh /downloads/:path* di next.config.ts.
 */
export const APK_HREF = "/downloads/Emeng-Couple-Care.apk";
export const APK_FILENAME = "Emeng-Couple-Care.apk";

export default function ApkDownloadCard() {
  return (
    <div className="room-note room-note--rose p-3 text-center">
      <p className="pixel-micro text-[#B83E69]">♥ ANDROID</p>
      <a
        href={APK_HREF}
        download={APK_FILENAME}
        aria-label="Unduh APK Android"
        className="pixel-btn mt-2 block w-full bg-[#EE6B98] text-white font-pixel text-[9px] py-2.5 leading-none"
      >
        ↓ APK
      </a>
    </div>
  );
}
