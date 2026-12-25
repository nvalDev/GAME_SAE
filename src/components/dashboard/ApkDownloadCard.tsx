/**
 * Sudut unduhan APK di dalam ruangan: penempatan resmi untuk memasang
 * Emeng Cat Care di Android langsung dari aplikasi web (tanpa Play Store).
 * Berkas disajikan oleh /downloads/:path* di next.config.ts.
 */
export const APK_HREF = "/downloads/Emeng-Couple-Care.apk";
export const APK_FILENAME = "Emeng-Couple-Care.apk";

export default function ApkDownloadCard() {
  return (
    <div className="room-note room-note--rose px-4 pt-5 pb-4">
      <p className="pixel-micro text-[#B83E69]">PASANG DI ANDROID ♥</p>
      <p className="font-pixel-body text-lg leading-tight text-[#7D677C] mt-1">
        Bawa kucingmu di saku — pasang aplikasinya langsung dari sini, pelan-pelan aja ya ♥
      </p>
      <a
        href={APK_HREF}
        download={APK_FILENAME}
        className="pixel-btn mt-3 block w-full bg-[#EE6B98] text-white font-pixel text-[9px] py-3 leading-relaxed text-center"
      >
        ↓ UNDUH APK ANDROID
      </a>
      <p className="font-pixel-body text-sm sm:text-base leading-tight text-[#7D677C] mt-2">
        {APK_FILENAME} · ±6 MB · Android 8.0+ · update tinggal timpa, login tetap aman ♥
      </p>
    </div>
  );
}
