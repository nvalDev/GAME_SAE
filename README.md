# Emeng Cat Care 🐾

Virtual pet web app **single player** untuk **SAE** & kucingnya.
Satu panggung, satu kucing: rawat kucing SAE pelan-pelan — elus, kasih makan,
ajak main, mandiin, tidurkan — sambil mengumpulkan milestone dan menyimpan
botol pesan untuk dirimu di masa depan.

> © 2026 **Emeng Cat Care** — dibuat dengan sepenuh hati untuk **SAE** &
> kucingnya. Semua hak cipta dilindungi.

## Gaya Bahasa (Tone Guide) ♥

Semua teks di aplikasi memakai satu nada yang konsisten: **lucu, lembut, dan
no-pressure — ditulis untuk SAE**. Aturannya:

- **Ajakan, bukan tuntutan.** "pelan-pelan aja ya", "kalau sempat aja ya",
  "temani aku sebentar?" — bukan "makan dong!", "perhatikan aku!", "mana?".
- **Hormati ruang.** Batas kucing selalu disampaikan manis: "me-time dulu ya ♥",
  "istirahat dulu ya", "besok lagi ya" — tidak pernah marah sungguhan.
- **Tidak ada guilt-trip.** Kangen disampaikan tanpa menyalahkan: "kangen...
  tapi nggak marah kok ♥", bukan "ditinggal terus!".
- **Suara kucing SAE konsisten:** malu-malu lembut ("ehe...", "makasih ya ♥").
- **Frasa berulang** yang jadi ciri khas: "pelan-pelan aja ya ♥",
  "nggak apa-apa kok", "aku di sini aja", "ehe...", "no pressure ya".

Kalau menambah teks baru (bubble, notifikasi, evaluasi), ikuti nada ini.

---

## Ringkasan Gameplay

- **Satu kucing, satu panggung.** SAE merawat kucingnya sendiri
  (elus/makan/main/mandi/tidur) di panggung pixel.
- **Aktivitas bebas tanpa batas harian (ala Pou).** Tidak ada kuota yang
  memblokir aksi. Yang menahan spam adalah reaksi kucingnya sendiri
  (sistem *strain*, lihat bawah).
- **Kebutuhan turun per jam, dihitung server.** Kucing bisa lapar, sedih,
  capek, dan bau kalau dibiarkan — decay disimulasikan per jam dari waktu
  terakhir diperbarui, jadi status selalu mutakhir kapan pun dicek.
- **Hitungan harian reset tiap hari.** Yang reset pukul 00.00 WIB hanya
  hitungannya (kontribusi hari ini, total aksi untuk strain) karena semuanya
  dihitung dari log sejak tengah malam. Decay-nya sendiri berjalan
  terus-menerus.
- **Evaluasi bulanan tetap ada.** Rekap emosi SAE dievaluasi per bulan
  (zona WIB) di halaman admin + PDF.

### Stat & decay per jam

| Stat | Sadar | Tidur | Efek dasar |
| --- | --- | --- | --- |
| Kenyang (`hunger`) | −3/jam | −1,5/jam | Makan +35 |
| Bahagia (`happiness`) | −1,2/jam | −0,4/jam | Elus +8, main +12 |
| Energi (`energy`) | −0,8/jam | +3/jam (pulih) | Main −10, tidur +20 |
| Bersih (`cleanliness`) | −1,2/jam | −0,5/jam | Mandi +30 |

Stat bersifat **saling terhubung** (efek silang): lapar berat menyeret
bahagia & energi turun; kekenyangan membuat tidak nyaman dan ngantuk;
energi penuh membakar kenyang lebih cepat; kotor/capek/sedih sama-sama
menggerus bahagia. Kucing yang dibiarkan berjam-jam juga **kesepian**
(mood `lonely` setelah 12 jam tanpa interaksi, bahagia tergerus makin
cepat). Semua stat bisa mencapai **0** (clamp 0–100, tidak pernah negatif).

### Strain: berlebihan itu ada akibatnya

Aksi yang sama ditumpuk (total hari ini + jeda antar-aksi + stat yang sudah
penuh/capek) menaikkan *strain* 0–1. Di atas ±0,5 efek positif menyusut dan
efek samping mulai menurunkan stat lain (kekenyangan, overstimulation saat
dielus, main paksa saat capek, stres dimandikan); XP ikut menyusut sampai 0.
Reaksi kucing bertangga: `nyaman → bosan → sebal → kesal` (tampil sebagai
bubble "minta jeda"). Target nyamannya (`DAILY_COMFORT_LIMITS`): elus 4,
makan 2, main 2, mandi 1, tidur 1, bangun 1 per hari — ini target rutinitas
& dasar skor kontribusi harian, **bukan batas keras**.

---

## Fitur Lengkap

1. **Login SAE** — masuk dengan email & password (`sae@gmail.com`), lalu
   langsung merawat kucing SAE (atau adopsi kucing baru bila belum punya).
2. **Panggung satu kucing (pixel art)** — sprite PNG pixel dengan animasi CSS
   `steps()`: bob bernapas, stretch, hop, look, groom, zoomies, partikel
   melayang, "Zzz" saat tidur; foto profil SAE di pojok scene.
   Interaksi: elus (tekan & geser), pencet, **boop hidung**, **double-tap
   zoomies**, **panggil nama** (klik papan nama).
3. **Gameplay ala Pou** — stage perkembangan 0–6 tahun (Kitten → Legendary
   Royal Cat), decay server-side per jam dengan efek silang antar-stat,
   mood (senang/tenang/lapar/sedih/kesepian/kekenyangan/kotor/capek/tidur),
   dan strain saat berlebihan.
4. **Dashboard ringkas 5 halaman** via navigasi atas (Panggung / Musik /
   Botol / Progress / Panduan, aktif disimpan di `?tab=`):
   - **Panggung** — kucing, status bar, tombol aksi, dan mode me-time.
   - **Musik** — pemutar musik pribadi (lagu perpustakaan / YouTube) yang
     hidup di layout jadi tidak mati saat ganti halaman.
   - **Botol** — botol pesan untuk diri sendiri di masa depan.
   - **Progress** — sub-navigasi **Ringkasan / Pencapaian / Aktivitas**
     (disimpan di `?tab=progress&sub=`): progress tracker 6 tahun, kartu
     statistik SAE hari ini (chips aksi yang bisa diketuk untuk detail),
     galeri pencapaian, dan live activity log dengan waktu relatif.
   - **Panduan (Buku Catatan)** — buku cap interaktif 4 bab (Rawat / Botol /
     Suasana / Cap): hotspot sentuhan, tombol aksi yang langsung mencoba di
     panggung, pratinjau botol & kardus, suasana siang/senja/malam, hujan
     lembut, mode cozy, serta 16 cap yang terbuka saat fitur dipakai.
5. **Me-Time / Cat Box Mode (Safe Space)** — tombol "Lagi Recharge / Me-Time"
   dengan preset ringan ("Lagi butuh waktu sendiri", "Sibuk nugas/kerja",
   "Lagi capek sosial") **dan keterangan bebas "lagi ngapain"** (maks 60
   karakter) yang tampil di kardus panggung & kartu progress. Saat aktif:
   decay hunger/bahagia/energi **pause** (cleanliness tetap berjalan), dan
   kucing tampil bersantai di dalam kardus pixel.
6. **Slow-Burn Time Capsule (Botol untuk Diri Sendiri)** — botol pesan
   berjangka 7/30/365 hari (maks 200 karakter). Isi dan lagunya (opsional)
   terkunci penuh sampai `unlockAt` tiba (tidak pernah dikirim ke client),
   tampil sebagai botol berkilau di rak ruangan dengan hitungan mundur. Saat
   terbuka, pesan + lagu diputar sebagai kejutan hangat untuk dirimu sendiri.
7. **Lagu di botol — tiga sumber (opsional):**
   - **Perpustakaan admin**: pilih lagu dari database backsound.
   - **File dari perangkat**: upload audio langsung saat membuat botol.
   - **YouTube Music**: cari lewat YouTube Data API v3 (`YOUTUBE_API_KEY`),
     hasilnya disimpan sebagai snapshot dan diputar lewat embed saat botol dibuka.
   Semua lagu botol disimpan sebagai snapshot judul/artis/URL sehingga tetap
   utuh walaupun lagu sumbernya dihapus dari database.
8. **Musik pribadi (backsound)** — admin (`sae@gmail.com`) bisa
   menambah/menghapus lagu dari halaman admin; lagu-lagu itu jadi pilihan
   backsound dengan **toggle on/off + pilih track + volume** (preferensi
   tersimpan di browser). Backsound juga bisa bersumber dari **YouTube
   Music**: cari lewat YouTube Data API, pilih lagu, lalu diputar lewat embed
   (loop) langsung dari bar musik — sumbernya bisa diganti kapan saja antara
   Perpustakaan dan YouTube. Musiknya hidup di layout aplikasi, jadi **tidak
   mati saat ganti halaman** (navigasi SPA), dan bersifat **personal/local**
   (tidak disinkronkan ke perangkat lain). Player standar: **shuffle,
   prev/next, loop (mati/semua/ulangi 1 lagu), volume −/+**, dengan posisi
   yang dipulihkan di tengah lagu setelah reload. Admin juga bisa membuat
   **playlist YouTube** (CRUD) yang diputar berurutan sebagai backsound.
   Playlist diputar sebagai **antrean native YouTube** (`loadPlaylist`), lagu
   file memakai **dua elemen audio ping-pong** agar pergantian nyaris tanpa
   jeda. Musik **terus jalan di background** dengan **Media Session API**,
   auto-resume, dan koneksi YouTube yang dihangatkan. **Musik nyala terus**:
   semua bunyi lain (suara kucing) memberi sinyal ke MusicProvider lewat
   `lib/sounds.ts` sehingga musik latar dijeda sesaat lalu dilanjutkan
   otomatis (ducking ke 35% lalu kembali).
   Halaman Musik menampilkan **kartu Now Playing** (cover thumbnail YouTube,
   judul/artis, progress bar tersegmentasi) dan **preview isi playlist** —
   klik baris untuk lompat langsung (`jumpToPlaylistIndex`). Bila browser
   menahan bunyi autoplay (`playbackBlocked`), UI mengajak **mengetuk layar
   sekali** untuk membunyikan.
9. **Achievement** — milestone (100 hari, 1/3/6 tahun) + secret: First Purr,
   Midnight Feeder, Quiet Care 180, dengan popup perayaan.
10. **Kustomisasi personal** — nama & tujuan kucing SAE, foto kucing per
    emosi, dan foto profil SAE (foto sprite mengikuti ekspresi emosi).
11. **Evaluasi emosi bulanan (+PDF)** — halaman admin & PDF: chart harian,
    ringkasan emosi SAE per bulan. Halaman admin dipisah per section seperti
    dashboard: **Rekap Emosi** (bulan + PDF + ringkasan + chart) ·
    **Musik** (database lagu & playlist) · **Lainnya** (reset progres) — via
    navigasi atas `AdminShell`, tersimpan di `?section=`, semua section tetap
    terpasang agar state form tidak hilang saat berpindah.

## Sound Effect (dari `assets/`)

| Aksi | File | Keterangan |
| --- | --- | --- |
| Pet / elus | `cat-purr.mp3` | bunyi purr saat dielus |
| Feed | `cat-feed.mp3` | bunyi kucing saat diberi makan |
| Meow | `cat-meow.mp3` | bunyi default / panggil nama |
| Marah | `cat-mad.mp3` | bunyi ketika mood/status rendah |
| Malu | `mwehehe.mp3` | momen malu: kucing SAE dielus / dipanggil |

File hasil copy ke `public/assets/`:
- `cat-meow.mp3`, `cat-feed.mp3`, `cat-purr.mp3`, `cat-mad.mp3`
- `mwehehe.mp3` (malu)
- Avatar SAE: `public/sae.jpeg`

## Akun Demo (SAE)

- **Email:** `sae@gmail.com` / password: `couple123`
- Pet demo: `Milo` (dimiliki SAE)

Jalankan seed:

```bash
npx prisma db seed
```

## Cara Menjalankan

Butuh Node.js 20+ dan PostgreSQL (disarankan Neon).

```bash
npm install
cp .env.example .env      # isi DATABASE_URL, DIRECT_URL, AUTH_SECRET, dst.
npx prisma generate
npx prisma db push        # atau: npx prisma migrate dev
npm run dev
```

Buka http://localhost:3000, login pakai akun SAE, dan mulai merawat kucingmu ♥

Produksi:

```bash
npm run build
npm run start
```

> Catatan: jangan menjalankan `next build` dan `next dev` bersamaan —
> keduanya berbagi folder `.next` dan bisa saling merusak.

### Hybrid Web App (Web + PWA + APK)

Web ini juga berbentuk **hybrid web app** tanpa mengubah cara jalan di
browser: (1) **PWA** — manifest, service worker, dan ikon sudah terpasang,
bisa di-*install* dari Chrome Android ke layar utama; (2) **APK/AAB
Capacitor** — `android/` berisi shell native yang memuat web live yang sama
(`CAPACITOR_SERVER_URL`), jadi APK debug bisa di-compile dengan
`npm run cap:apk:debug` setelah web ter-deploy. Langkah lengkap, prasyarat
(JDK 17+, Android SDK), dan troubleshooting ada di **[MOBILE.md](MOBILE.md)**.
Pelan-pelan aja ya, nggak usah buru-buru ♥

### Environment Variables

| Variable | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string pooled (runtime) |
| `DIRECT_URL` | Ya | Connection string direct (migrasi/`db push`) |
| `AUTH_SECRET` | Ya | Secret NextAuth (`openssl rand -base64 32`) |
| `AUTH_URL` | Ya | URL aplikasi, mis. `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Ya | URL publik aplikasi |
| `YOUTUBE_API_KEY` | Tidak | YouTube Data API v3 untuk pencarian lagu YouTube di botol. Tanpa key, fitur YouTube nonaktif dengan pesan yang jelas; upload file & perpustakaan tetap jalan |
| `MUSIC_DIR` | Tidak | Folder file lagu (default `data/music`, fallback temp OS) |

## API Routes (ringkasan)

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/api/auth/callback/credentials` | Login (NextAuth; khusus `sae@gmail.com`) |
| GET | `/api/pets/me` | Pet milik SAE yang login |
| GET | `/api/pets/[petId]` | State lengkap: status, mood, kapsul (terkunci aman), lagu, statistik SAE |
| POST | `/api/pets/[petId]/interact` | Aksi rawat (tanpa batas harian; strain yang menahan) |
| GET/POST | `/api/pets/[petId]/sync` | Lane sinkronisasi ringan + heartbeat |
| POST | `/api/cats/photo` | Upload sprite/foto profil kustom (disimpan BYTEA di Neon) |
| GET | `/api/cat-asset/[who]/[name]` | Sajikan aset kustom dari DB; fallback redirect ke sprite bawaan |
| POST | `/api/pets/[petId]/me-time` | Aktif/nonaktifkan me-time + keterangan bebas "lagi ngapain" (maks 60 karakter) |
| GET/POST | `/api/pets/[petId]/capsules` | Daftar botol (terkunci = tanpa isi) / buat botol untuk diri sendiri (+lagu) |
| POST | `/api/pets/[petId]/capsules/[capsuleId]/open` | Buka botol yang sudah waktunya |
| GET | `/api/music` | Daftar lagu backsound |
| GET | `/api/music/[filename]` | Putar file lagu (auth + Range) |
| GET | `/api/music/youtube/search?q=` | Cari lagu YouTube (butuh `YOUTUBE_API_KEY`) |
| GET/POST | `/api/admin/music` | Database lagu (admin saja): list / upload |
| DELETE | `/api/admin/music/[id]` | Hapus lagu (admin; kapsul tetap aman) |
| GET | `/api/music/playlists` | Daftar playlist YouTube untuk backsound |
| POST/DELETE | `/api/admin/music/playlists[/[id]]` | Buat/hapus playlist (admin) |
| POST/DELETE | `/api/admin/music/playlists/[id]/tracks[/[trackId]]` | Tambah/keluarkan lagu playlist (admin) |
| POST | `/api/admin/music/playlists/[id]/tracks/[trackId]` | Geser urutan lagu (`{direction}`) |
| GET | `/api/admin/emotion-report` | PDF rekap emosi bulanan SAE |
| POST | `/api/pets/[petId]/customize`, `/my-cat` | Kustomisasi penampilan & nama kucing |
| POST | `/api/admin/reset` | Reset progres (admin SAE) |

## Struktur

```
prisma/schema.prisma        Skema DB: User, Pet, PetMember (me-time), InteractionLog,
                            PetAchievement, TimeCapsule (+snapshot lagu), MusicTrack
src/lib/
  gameLogic.ts              Decay per jam (efek silang, pause me-time), strain, mood, skor kontribusi
  achievements.ts           Definisi & pengecekan achievement (incl. secret cozy)
  constants.ts              Limit nyaman/strain (bukan kuota), durasi kapsul, status me-time
  emotions.ts               Emosi & helper bulan (Jakarta)
  emotionReport.ts          Rekap bulanan SAE
  sounds.ts                 Helper sound effect & koordinasi audio
  voiceStorage.ts / musicStorage.ts  Penyimpanan file suara/lagu (fallback temp)
  music.ts                  Daftar lagu backsound
  prisma.ts / auth.ts / couple.ts / catSprites.ts
src/app/                    Halaman (dashboard, admin, auth) + API routes di atas
src/components/
  dashboard/                PetStage (panggung), Dashboard, PlayerProgress, StatusBar,
                            ActionButtons, ActivityLog, ProgressTracker, AchievementGallery,
                            CelebrationModal, CustomizePanel
  cats/                     CatSprite, ChatBubble, ParentPhoto
  admin/                    MusicLibrary, AdminResetPanel, AdminShell, MonthPicker
  auth/ pets/ canvas/       Layar masuk, adopsi, komponen canvas lama
data/music/                 File lagu yang di-upload (runtime)
```

## Penyimpanan File

- Lagu disimpan di `data/music/` (bisa dioverride lewat `MUSIC_DIR`). Bila
  folder utama tidak bisa ditulis, server otomatis memakai folder temp OS.
- Di hosting serverless/ephemeral, arahkan `MUSIC_DIR` ke volume persisten
  agar file tidak hilang saat instance berganti.

## Catatan Teknis

- **Pencarian YouTube Music** membutuhkan `YOUTUBE_API_KEY` (YouTube Data
  API v3) di `.env`. Tanpa itu, fitur YouTube di botol menjawab 503 yang
  jujur; upload file dan perpustakaan lagu tetap berfungsi penuh.
- Peringatan deprecation `package.json#prisma` dari Prisma adalah warning
  untuk major version berikutnya — bukan error di versi yang dipakai.

---

© 2026 **Emeng Cat Care** — dibuat dengan sepenuh hati untuk **SAE** &
kucingnya ♥ Pelan-pelan aja ya, nggak usah buru-buru.
