# Hybrid Web App & APK (Capacitor) ♥

Satu codebase, tiga bentuk jalan — **web-nya tidak berubah sama sekali**:

| Bentuk | Cara jalan | Kapan dipakai |
| --- | --- | --- |
| **Web** (utama) | `npm run dev` / `npm run start` di browser | Semua aktivitas biasa; tidak ada yang berubah dari sebelumnya |
| **PWA terpasang** | Di Chrome Android: menu ⋮ → *Install app* / *Tambahkan ke Layar Utama* | Tanpa compile; ikon + layar penuh dari `manifest.webmanifest` & service worker yang sudah ada |
| **APK / AAB (Capacitor)** | Shell native Android yang memuat web live yang sama | Dibagikan sebagai berkas `.apk`, dipasang seperti aplikasi biasa |

## Real app di mobile: app + music tetap hidup

Shell-nya bukan `WebView` sekali pukul yang berhenti di background; layout
app tetap hidup dan `MusicProvider` tidak remount saat pindah halaman.
Untuk Android, **saat musik `musicOn`, `@anuradev/capacitor-background-mode`**
menyalakan **foreground service `mediaPlayback` + wake lock** dan meminta
izin notifikasi yang diperlukan. Notifikasi background ditampilkan supaya
Android memberi izin process + media playback; ini tidak mematikan musik
bila izin ditolak, tapi mode background Android perlu izin itu.

- **Keluar app / Back di halaman awal / kembali ke Home:** Back di halaman
  awal memakai `App.minimizeApp()`, **tidak** `App.exitApp()`. App dikirim ke
  background, bukan sengaja dimatikan. Musik dibiarkan hidup; tidak ada
  `pause()` di `pagehide`, `visibilitychange`, `appStateChange`, atau lifecycle.
- **Balik ke app:** event app-return/focus + `resume` di-dispatch; MusicProvider
  mencoba `playVideo()` / `audio.play()` ulang bila OS sempat mem-pause;
  posisi musik disimpan, shared music state di-flush saat pergi + di-refresh
  saat balik; sync presence/Dashboard di-kick ulang.
- **Mati sungguhan:** Android tetap bisa kill process saat app di-*Force stop*,
  dihapus dari Recents, dibersihkan oleh memory pressure, atau permission
  dicabut; pilihan `allowClose`/Close/Uninstall dapat menghentikan. Karena
  APK memuat web live, fungsi server tidak bisa jalan kalau internet/server
  mati. Kalau server sedang tidak dikunjungi, decay permainan tetap
  dihitung server-side; saat balik, state terbaru diambil lagi.
- **PWA browser** memakai Media Session + anti-pause yang sudah ada, tapi
  browser (terutama iOS/Safari, Chrome background policy) mungkin mem-pause
  saat app benar-benar dihentikan. Mode foreground-service khusus ini
  **Android APK**, tidak dijanjikan di browser biasa.

## Kenapa APK-nya memuat web live?

Aplikasi ini **Next.js full-stack**: API route, Prisma/PostgreSQL, NextAuth,
upload suara, dan musik semuanya berjalan di server. Kode server seperti itu
tidak bisa dibundel ke dalam APK secara `output: "export"` statis — jadi
pendekatan hybrid yang benar untuk arsitektur ini adalah **Capacitor sebagai
shell native** yang membuka URL web yang sudah ter-deploy. Plugin native
(splash screen, status bar, tombol Back, izin mikrofon) ditambahkan lewat
`@capacitor/app`, `@capacitor/splash-screen`, `@capacitor/status-bar`.

Konsekuensinya (pelan-pelan aja ya, ini memang sifatnya):

- APK **butuh internet + server sedang online**, persis seperti membuka web-nya.
- Update web langsung ikut tampil di APK lama **tanpa reinstall** — tidak ada
  versi web yang tertinggal di dalam APK.
- Ganti domain deploy = set `CAPACITOR_SERVER_URL` baru, `cap:sync` ulang,
  build APK ulang.

## Yang ditambahkan

```
capacitor.config.ts        Konfigurasi shell: appId, nama, URL web live,
                           splash screen, cleartext hanya untuk http lokal
android/                   Proyek native Android hasil `cap add android`
                           (ikon & splash digenerate dari assets/icon.png)
mobile-fallback/index.html Halaman fallback APK bila URL belum diatur
src/lib/native.ts          Helper isNativeApp() — membedakan web vs APK
src/components/NativeShell.tsx
                           Hanya aktif di APK: tutup splash setelah React
                           mount, warna status bar tema, tombol Back Android.
                           Di browser komponen ini diam total (plugin
                           dimuat dinamis hanya di shell native).
src/components/PwaRegister.tsx  (sudah ada) Service worker untuk PWA
public/manifest.webmanifest, public/sw.js, public/icons/  (sudah ada) PWA
```

Script baru di `package.json`: `cap:sync`, `cap:open`, `cap:run`,
`cap:apk:debug`, `cap:icons`.

## Prasyarat build APK

1. **Node.js 20+** (sama seperti web).
2. **JDK 17 atau lebih baru** — *bukan* Java 1.8. Cek dengan `java -version`;
   bila masih 1.8, Gradle Android akan menolak jalan. JDK dari Android
   Studio (folder `jbr`) juga boleh dipakai: arahkan `JAVA_HOME` ke sana.
3. **Android Studio** + Android SDK (SDK Platform & Build-Tools), atau
   cukup SDK-nya saja bila hanya memakai `gradlew` dari terminal.
   `ANDROID_HOME` terdeteksi otomatis dari instalasi Android Studio bila ada.

## Build APK — langkahnya

Web harus **sudah ter-deploy** dan bisa dibuka dari HP (URL https publik).
Lalu dari root proyek:

```powershell
# PowerShell (Windows). Di bash/zsh: export CAPACITOR_SERVER_URL="https://..."
$env:CAPACITOR_SERVER_URL = "https://domain-app-kamu"
npm install
npm run cap:sync
```

`cap:sync` membaca `CAPACITOR_SERVER_URL` (atau `NEXT_PUBLIC_APP_URL`
non-localhost sebagai cadangan) lalu menulisnya ke konfigurasi native.
Tanpa keduanya, APK hanya menampilkan halaman fallback — itu tanda URL
belum diatur saat sync. `NEXT_PUBLIC_APP_URL=http://localhost:3000` sengaja
diabaikan untuk APK: di HP, localhost menunjuk ke HP itu sendiri.

### Cara 1 — lewat Android Studio (paling gampang)

```bash
npm run cap:open          # membuka folder android/ di Android Studio
```

Lalu tekan **Run ▶** dengan HP/emulator terhubung, atau
**Build → Build App Bundle/APK** untuk berkasnya.

### Cara 2 — terminal (APK debug)

```bash
npm run cap:apk:debug
# hasil: android/app/build/outputs/apk/debug/app-debug.apk
```

APK debug ini bisa langsung dipasang (sideload) untuk dicoba berdua.

## Jalankan di HP — langkah demi langkah

Ada dua jalur. **Jalur A** paling cepat untuk mencoba di HP sendiri;
**Jalur B** untuk menjalankan dari source (update langsung terpasang).

### Jalur A — pasang APK yang sudah jadi (+/- 5 menit)

Cara paling cepat: **langsung dari web** — buka
<https://game-sae.vercel.app> di HP, lalu di halaman masuk ketuk kartu
**↓ UNDUH APK ANDROID** (`/downloads/Emeng-Couple-Care.apk`, ±6 MB).
APK ini disalin dari hasil build oleh `npm run apk:public` (skrip
`scripts/copy-apk.mjs`); setiap build APK baru, jalankan skrip itu lalu
commit berkas di `public/downloads/` bersama perubahan webnya agar
tombol unduh selalu memberi versi terbaru.

Alternatif tanpa web: salin `android/app/build/outputs/apk/debug/app-debug.apk`
ke HP lewat kabel USB ke folder `Download`, atau kirim ke diri sendiri
(chat/email) lalu unduh di HP.
2. Di HP, buka aplikasi **Files** → folder `Download` → ketuk
   `app-debug.apk` → **Install**.
   - Bila muncul "tidak diizinkan memasang aplikasi dari sumber ini":
     ketuk **Settings** → aktifkan **Allow from this source** untuk
     aplikasi Files → kembali → **Install** lagi.
3. Buka **Emeng Couple Care** dari laci aplikasi. Splash logo sesaat,
   lalu layar masuk Emeng (butuh internet — APK memuat web live).
4. Ketuk tombol demo **DANIEL** atau **SAE** lalu **MASUK & RAWAT ♥**
   (atau isi email sendiri), elus kucingnya — selesai, app jalan di HP ♥.

### Jalur B — dari source langsung ke HP fisik (sekali setup)

Di laptop (root proyek):

```powershell
npm install
# pastikan .env berisi: CAPACITOR_SERVER_URL="https://game-sae.vercel.app"
npm run cap:sync
```

Di HP (nama menu bisa sedikit berbeda antar merek, intinya sama):

1. **Settings → About phone → tap "Build number" 7×** sampai muncul
   "You are now a developer".
2. **Settings → System → Developer options → aktifkan "USB debugging"**.
3. Sambungkan HP ke laptop dengan **kabel USB data** (bukan kabel
   charge-only). Di layar HP muncul dialog *"Allow USB debugging?"* →
   **Allow** (centang *Always allow* bila ada).
4. Cek laptop mengenali HP — dari Android Studio bila ada, atau terminal:

   ```powershell
   adb devices        # harus muncul 1 baris: serial <tab> device
   ```

   Bila statusnya `unauthorized`, ulangi langkah 3 (cabut-pasang kabel
   lalu ketuk Allow di HP). Bila `adb` tidak dikenal, pakai jalur penuh
   `platform-tools\adb.exe` dari folder SDK Android Studio, atau jalankan
   dari tombol **Run ▶** Android Studio (`npm run cap:open` dulu).

5. Install + jalankan dari laptop:

   ```bash
   npx cap run android
   # alternatif: build APK lalu pasang manual —
   # npm run cap:apk:debug
   # adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```

6. **Checklist pertama di HP** — semua harus mulus:
   - [ ] Splash logo → layar masuk Emeng dari domain live
   - [ ] Login demo (tombol DANIEL/SAE) masuk ke panggung dua kucing
   - [ ] Elus kucing sendiri: suara + hati muncul, halaman tidak ikut scroll
   - [ ] Buka Catatan & ketik: keyboard muncul tanpa menutup composer
   - [ ] Tombol Back HP: kembali ke halaman sebelumnya; di halaman awal menutup app
   - [ ] Rekam pesan suara: muncul prompt izin mikrofon → **Allow** → rekaman jalan
   - [ ] (Admin) **Download PDF**: file masuk notifikasi & folder `Download`

   Gagal pasang dengan "signature mismatch"? APK debug dari mesin lain
   tidak bisa menimpa yang ini — uninstall dulu: ketuk-tahan ikon app →
   **Uninstall**, atau `adb uninstall com.daniel.emengcouplecare`, lalu
   install ulang.

Wi-Fi debugging (Android 11+, tanpa kabel): di HP aktifkan
**Developer options → Wireless debugging → Pair device with pairing code**,
lalu di laptop `adb pair <ip>:<port> <kode>`, sambungkan dengan
`adb connect <ip>:<port>` (port dari menu Wireless debugging), setelah itu
langkah 5 sama persis.

### Jalur C — emulator (tanpa HP)

Android Studio → **Device Manager → Create Virtual Device** → pilih Pixel
→ system image **Google APIs** → **Finish** → ▶ Run emulatornya, lalu
`npx cap run android` dari laptop akan memasang app ke emulator itu.

### Rilis (AAB untuk Play Store / APK bertanda tangan)

Release minify+ProGuard aktif; konfigurasi ini terverifikasi `BUILD
SUCCESSFUL`. Keystore kamu sendiri tetap harus dipasang agar artifactnya
benar-benar bertanda tangan untuk distribusi.

1. Buat keystore **sekali**, simpan di luar repo. Contoh keytool (JDK 17+):

   ```powershell
   keytool -genkeypair -v `
     -keystore "$env:USERPROFILE\emeng-release.keystore" `
     -storetype PKCS12 -alias emeng `
     -keyalg RSA -keysize 2048 -validity 10000
   ```

   Alternatif Android Studio → **Build → Generate Signed App Bundle/APK** →
   *Create new key store*. `.gitignore` mengabaikan `*.keystore`, `*.jks`,
   `android/keystore.properties`, `*.apk`, `*.aab`; jangan commit keystore
   atau password-nya. Backup keystore + password di tempat aman: Play Store
   menolak update bila keystore yang dipakai berganti. Untuk Play Store
   juga aktifkan Play App Signing kalau diminta.

2. Konfigurasikan signing. Buat `android/keystore.properties` (di-ignore):

   ```properties
   storeFile=C:/Users/kamu/emeng-release.keystore
   storePassword=...
   keyAlias=emeng
   keyPassword=...
   ```

   (Untuk PKCS12 hasil keytool, `keyPassword` biasanya sama dengan
   `storePassword`.) Tanpa `keystore.properties`, bisa memakai env
   `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
   `ANDROID_KEY_PASSWORD`. Tanpa keduanya, Gradle menghasilkan artifact
   release **unsigned** — build tetap jalan, tapi APK tidak bisa di-install
   sampai ditandatangani.

3. Naikkan `versionCode` (bilangan bulat +1 tiap upload; Play Store
   menolak paket lama/duplikat) & `versionName`, di
   `android/app/build.gradle`. Versi ini **1.2 / versionCode 3**.
4. Build dari root proyek dengan URL produksi aktif (lihat `CAPACITOR_*`
   di atas):

   ```bash
   npm run cap:sync
   npm run cap:apk:release    # signed APK
   npm run cap:aab:release    # signed AAB (Play Store)
   ```

   Hasil APK: `android/app/build/outputs/apk/release/app-release.apk`
   (tanpa signing: `app-release-unsigned.apk`).
   Hasil AAB: `android/app/build/outputs/bundle/release/app-release.aab`.
   Bila `cap sync` sempat dipakai tanpa `CAPACITOR_SERVER_URL`, pastikan
   `android/app/src/main/assets/capacitor.config.json` menunjuk URL
   produksi sebelum build rilis.

   Pilih **Android App Bundle (.aab)** untuk Play Store, atau **APK** untuk
   dibagikan langsung. Untuk menimpa link `↓ UNDUH APK ANDROID` di web
   dengan APK publik, salin artefak yang diinginkan ke
   `public/downloads/Emeng-Couple-Care.apk`, commit, lalu deploy — URL
   unduhannya sama. `npm run apk:public` adalah jalur pendek untuk APK
   debug.

## Mode pengembangan (live reload)

Sambil `npm run dev` jalan di laptop:

```bash
npx cap run android -l --external
```

HP fisik harus satu Wi-Fi dengan laptop. Perintah ini menimpa URL di APK
dengan alamat dev laptop tanpa mengubah file konfigurasi. Untuk emulator,
`npx cap run android -l` membaca localhost-nya dari sisi emulator sendiri
(`10.0.2.2`).

## Izin mikrofon di APK

Fitur pesan suara memakai `getUserMedia`. Manifest Android sudah
mendeklarasikan `RECORD_AUDIO` + `MODIFY_AUDIO_SETTINGS`; Capacitor meminta
izinnya secara runtime saat tombol rekam ditekan — sama seperti prompt izin
di browser. URL produksi wajib **https** (syarat konteks aman); `http://`
hanya untuk development lokal.

## Troubleshooting

| Gejala | Penyebab & obatnya |
| --- | --- |
| APK cuma menampilkan halaman "belum tahu alamat webnya" | `CAPACITOR_SERVER_URL` kosong saat `cap:sync`. Set env-nya, sync ulang, build ulang. |
| APK blank / gagal memuat domain | Pastikan URL ber-skema `https://` (domain telanjang kini otomatis ditambah `https://` di `capacitor.config.ts`, tapi tulis lengkap tetap disarankan). Cek juga domainnya bisa dibuka dari HP. |
| Splash tidak pernah hilang | Seharusnya tidak terjadi: splash auto-hide setelah 3 detik. Bila layar setelahnya blank, web gagal dimuat (server mati / URL salah) — cek URL-nya bisa dibuka dari HP. |
| Composer tertutup keyboard | Pastikan build terbaru (ada `adjustResize` + `interactiveWidget: resizes-content`). Kosongkan cache lama dengan uninstall lalu install ulang. |
| Download PDF diam saja | Pakai build terbaru — unduhan kini diteruskan ke DownloadManager sistem (notifikasi & folder `Download`). |
| `java.io` / "Unsupported class file major version" saat build | JDK yang dipakai masih 1.8/11. Arahkan `JAVA_HOME` ke JDK 17+. |
| Mikrofon ditolak di APK | Izin belum diberikan — tekan rekam lagi lalu izinkan dialognya; pastikan bukan build lama sebelum izin ditambahkan ke manifest. |
| Login terasa seperti keluar terus | URL APK dan browser harus sama-sama https; cookie sesi terikat origin-nya. |

---

*Emeng Couple Care — proyek orisinal Daniel, dibuat untuk SAE & kucing-kucingnya ♥*
