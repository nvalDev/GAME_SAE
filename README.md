# Shared Anabul 🐾

2-player co-op virtual pet web app untuk couple — "Shared Anabul" (**Emeng Couple Care**).
Konsepnya **dua kucing yang dirawat bersama**: kucing Daniel & kucing SAE duduk
berdampingan di satu panggung, masing-masing dengan nama, foto, dan tujuan
kustomisasinya sendiri.

> © 2026 **Daniel**. Proyek orisinal ini **dibuat, dirancang, dan dimiliki oleh Daniel** —
> dengan sepenuh hati untuk **SAE** & kucing-kucingnya. Semua hak cipta dilindungi.

## © Hak Cipta & Kepemilikan

Copyright © 2026 Daniel. All rights reserved.

Seluruh kode, desain, gameplay, karakter, dan konten dalam proyek ini adalah
karya orisinal milik **Daniel** selaku pembuat dan pemilik proyek. Proyek ini
dibuat khusus untuk SAE dan dua kucing mereka (kucing SAE & kucing Daniel).

Tanpa izin tertulis dari Daniel, tidak diperbolehkan menyalin, memperbanyak,
memodifikasi untuk didistribusikan, memperdagangkan, atau mengklaim kepemilikan
atas sebagian maupun seluruh isi proyek ini.

## Gaya Bahasa (Tone Guide) ♥

Semua teks di aplikasi memakai satu nada yang konsisten: **lucu, lembut, dan
no-pressure — ditulis untuk cewek avoidant (SAE)**. Aturannya:

- **Ajakan, bukan tuntutan.** "pelan-pelan aja ya", "kalau sempat aja ya",
  "temani aku sebentar?" — bukan "makan dong!", "perhatikan aku!", "mana?".
- **Hormati ruang.** Batas kucing selalu disampaikan manis: "me-time dulu ya ♥",
  "istirahat dulu ya", "besok lagi ya" — tidak pernah marah sungguhan.
- **Tidak ada guilt-trip.** Kangen disampaikan tanpa menyalahkan: "kangen...
  tapi nggak marah kok ♥", bukan "ditinggal terus!".
- **Dua suara kucing konsisten:** kucing SAE malu-malu lembut ("ehe...",
  "makasih ya ♥"), kucing Daniel tsundere yang sebetulnya sayang
  ("Hmph... makasih sih ♥").
- **Frasa berulang** yang jadi ciri khas: "pelan-pelan aja ya ♥",
  "nggak apa-apa kok", "aku di sini aja", "ehe...", "titip salam buat
  kucingmu", "no pressure ya".

Kalau menambah teks baru (bubble, notifikasi, evaluasi), ikuti nada ini.

---

## Ringkasan Gameplay

- **Dua kucing, satu panggung.** Setiap pemain hanya bisa merawat kucing
  miliknya sendiri (elus/makan/main/mandi/tidur). Kucing pasangan hanya bisa
  ditonton dan diberi gestur lembut.
- **Aktivitas bebas tanpa batas harian (ala Pou).** Tidak ada kuota yang
  memblokir aksi. Yang menahan spam adalah reaksi kucingnya sendiri
  (sistem *strain*, lihat bawah).
- **Kebutuhan turun per jam, dihitung server.** Kucing bisa lapar, sedih,
  capek, dan bau kalau dibiarkan — decay disimulasikan per jam dari waktu
  terakhir diperbarui, jadi status selalu mutakhir kapan pun dicek.
- **Hitungan harian reset tiap hari.** Yang reset pukul 00.00 WIB hanya
  hitungannya (kontribusi hari ini, total aksi untuk strain, emosi hari ini)
  karena semuanya dihitung dari log sejak tengah malam. Decay-nya sendiri
  berjalan terus-menerus.
- **Evaluasi tetap bulanan.** Rekap emosi Daniel & SAE dievaluasi per bulan
  (zona WIB) di halaman admin + PDF, lengkap dengan kata-kata evaluasi
  berdasarkan sinkronisasi emosi berdua (lihat *Evaluasi Bulanan*).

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

Aksi yang sama ditumpuk (total hari ini dari **kedua** pemain + jeda
antar-aksi + stat yang sudah penuh/capek) menaikkan *strain* 0–1.
Di atas ±0,5 efek positif menyusut dan efek samping mulai menurunkan
stat lain (kekenyangan, overstimulation saat dielus, main paksa saat
capek, stres dimandikan); XP ikut menyusut sampai 0. Reaksi kucing
bertangga: `nyaman → bosan → sebal → kesal` (tampil sebagai bubble
"minta jeda"). Target nyamannya (`DAILY_COMFORT_LIMITS`): elus 4, makan 2,
main 2, mandi 1, tidur 1, bangun 1 per orang per hari — ini target
rutinitas & dasar skor kontribusi harian, **bukan batas keras**.

### Affinity & level relationship dua kucing

Kedekatan **kucing Daniel & kucing SAE** naik perlahan dari respons
**kedua** pemain (sengaja lama — proyek jangka panjang):

| Level | Skor minimum |
| --- | --- |
| Baru Kenal | 0 |
| Teman | 120 |
| Temen Baik | 500 |
| Jadian | 1200 |
| True Love | 2400 |
| Soulmate | 4500 |

Sumber poin (semua dengan cap harian): dua-duanya aktif hari itu +2 ·
sesi parallel play +2 (maks 1/hari) · micro-gestures +1 (maks 1/hari,
hanya di hari dua-duanya muncul) · aksi sinkron <5 menit +2 ·
sama-sama kirim love-note sehari +1 · botol pesan dibuka penerimanya +10.
Dikalibrasi **serela mungkin untuk proyek 6 tahun+**: hasil makin kecil
di level tinggi (diminishing ×1 → ×0,85 → ×0,7 → ×0,55 → ×0,45), dan
skor mendingin pelan (−2/hari, maks −40 per jeda) bila >4 hari tidak ada
kontak — seperti hubungan sungguhan. Dengan tempo wajar (berdua aktif
±4 hari/minggu), Soulmate adalah perjalanan bertahun-tahun; satu orang
saja tidak bisa menaikkan level sendirian.

---

## Fitur Lengkap

1. **Auth & Pairing Couple** — register/login email & password, adopt panggung
   baru / gabung lewat invite code (maksimal 2 pemain per pet).
2. **Panggung dua kucing (pixel art)** — sprite PNG pixel dengan animasi CSS
   `steps()`: bob bernapas, stretch, hop, look, groom, zoomies, partikel
   melayang, "Zzz" saat tidur; foto kedua orang tua di pojok scene.
   Interaksi: elus (tekan & geser), pencet, **boop hidung**, **double-tap
   zoomies**, **panggil nama** (klik papan nama), sentuh kucing pasangan.
   Kucing juga saling menyapa lewat bubble idle (Daniel titip kata manis
   buat SAE, SAE membalas malu-malu).
3. **Gameplay ala Pou** — stage perkembangan 0–6 tahun (Kitten → Legendary
   Soulmate Cat), decay server-side per jam dengan efek silang antar-stat,
   mood (senang/tenang/lapar/sedih/kesepian/kekenyangan/kotor/capek/tidur),
   dan strain saat berlebihan.
4. **Couple Sync** — status online pasangan, love-note beremosi
   (senang/sedih/capek/malu) + **pesan suara** (rekam, putar, rekam ulang,
   edit, hapus), arsip chat berdua, live activity log, progress tracker
   6 tahun, sinkronisasi sesi dua pemain lewat lane `/sync` ringan tiap
   2 detik (musik bersama, presence/terakhir-online, status decay — muat
   penuh hanya saat data berubah; jam server dipakai untuk status online
   di semua device). UI dipisah jadi **5 halaman simpel** via navigasi
   atas (Panggung / Musik / Catatan / Botol / Progress, aktif disimpan di
   `?tab=`) — semua fungsi tetap ada, hanya tidak lagi ditumpuk dalam
   satu scroll panjang. Halaman Progress dipetakan ulang dengan
   sub-navigasi sendiri (**Ringkasan / Pencapaian / Aktivitas**,
   disimpan di `?tab=progress&sub=`; tampilan minimalis-interaktif:
   bar ramping beranimasi, chips aksi hari ini yang bisa diklik untuk
   detail, chips emosi, kartu pencapaian dengan bar keterbukaan, log
   dengan waktu relatif & penanda BARU) — pencapaian dan log aktivitas
   tidak lagi tampil bersebelahan; composer catatan cinta/pesan suara
   tinggal di halaman Catatan. **Notifikasi aktivitas**: aksi pasangan
   (rawat, gestur, note, botol) memunculkan toast di halaman mana pun +
   badge angka di tombol Progress & sub-tombol Aktivitas (bersih
   otomatis saat sub-halaman Aktivitas dibuka; ketuk toast langsung
   menuju Aktivitas).
5. **Me-Time / Cat Box Mode (Safe Space)** — tombol "Lagi Recharge / Me-Time"
   dengan preset ringan ("Lagi butuh waktu sendiri", "Sibuk nugas/kerja",
   "Lagi capek sosial") **dan keterangan bebas "lagi ngapain"** (maks 60
   karakter) yang terlihat dua arah: label di kardus panggung, kartu
   progress pasangan, dan baris "Lagi ngapain: …" dari aksi terakhir — jadi
   kalian bisa saling tahu lagi ngapain aja tanpa terasa mengawasi. Saat
   aktif: decay hunger/bahagia/energi **pause** (cleanliness tetap
   berjalan), kucing tampil bersantai di dalam kardus pixel, dan pasangan
   bisa titip snack/selimut tanpa notifikasi mendesak.
6. **Parallel Play / Silent Presence** — bila kedua pemain terlihat <10
   menit terakhir, kedua kucing merapat berdampingan di layar yang sama
   dengan indikator lembut *"menemani dari jauh"* — tanpa popup chat.
   Di foto profil ada indikasi kehadiran yang jelas di kedua foto:
   **dot hijau berdenyut / abu di pojok foto**, ring hijau (online) / abu
   (offline) di frame, dan pill status di bawah nama (ONLINE / terakhir
   aktif …). Banner *"baru saja online"* muncul di atas panggung tepat
   saat pasangan bertransisi offline → online (deteksi dari heartbeat
   presence, dengan cooldown 60 detik). Di halaman Panggung ada tombol
   melayang **💬 CHAT** yang membuka popup berisi composer catatan +
   pesan suara dan arsip chat, tanpa pindah halaman.
7. **Micro-Gestures** — 4 gestur tanpa kata ke kucing pasangan: **Titip Snack**,
   **Selimutin**, **Headpat Jarak Jauh**, **Kirim Lagu**. Tercatat di activity
   log dan memicu animasi singkat (treat jatuh, selimut terhampar, hati
   melayang, notasi ♪).
8. **Slow-Burn Time Capsule** — botol pesan berjangka 7/30/365 hari
   (maks 200 karakter). Isi dan lagunya terkunci penuh sampai `unlockAt`
   tiba (tidak pernah dikirim ke client), tampil sebagai botol berkilau di
   rak ruangan dengan hitungan mundur. Saat terbuka, pesan + lagu diputar
   sebagai kejutan hangat.
9. **Lagu di botol — tiga sumber:**
   - **Perpustakaan admin**: pilih lagu dari database backsound (lihat no. 10).
   - **File dari perangkat penulis**: upload audio langsung saat membuat botol.
   - **YouTube Music**: cari lewat YouTube Data API v3 (`YOUTUBE_API_KEY`),
     hasilnya disimpan sebagai snapshot dan diputar lewat embed saat botol dibuka.
   Semua lagu botol disimpan sebagai snapshot judul/artis/URL sehingga tetap
   utuh walaupun lagu sumbernya dihapus dari database.
10. **Database lagu & backsound panggung** — admin (Daniel & SAE) bisa
    menambah/menghapus lagu dari halaman admin; lagu-lagu itu jadi pilihan
    backsound di panggung dengan **toggle on/off + pilih track + volume**
    (preferensi tersimpan per browser). Backsound juga bisa bersumber dari
    **YouTube Music**: cari lewat YouTube Data API, pilih lagu, lalu diputar
    lewat embed (loop) langsung dari bar musik panggung — sumbernya bisa
    diganti kapan saja antara Perpustakaan dan YouTube. Musiknya hidup di
    layout aplikasi, jadi **tidak mati saat ganti halaman** (navigasi SPA),
    dan state putarnya **bersama (absolut, bukan personal)**: disimpan di
    server per pet (`PATCH /api/pets/[petId]/music-state`) sehingga pilihan
    lagu, playlist, volume, posisi detik, dan on/off yang sama tampil di kedua device.
    Player-nya standar: **shuffle, prev/next, loop (mati/semua/ulangi 1 lagu),
    volume −/+**, dengan posisi yang dipulihkan di tengah lagu setelah reload.
    Admin juga bisa membuat **playlist YouTube** (CRUD: buat playlist, tambah/
    keluarkan lagu hasil pencarian, geser urutan, hapus) yang diputar
    berurutan sebagai backsound dari tab Playlist di bar musik.
    Playlist diputar sebagai **antrean native YouTube** (`loadPlaylist`) —
    perpindahan antar-lagu terjadi di dalam player tanpa jeda seperti
    aplikasi YouTube (kecuali mode loop-1/shuffle yang dikontrol manual).
    Lagu file memakai **dua elemen audio ping-pong**: lagu berikutnya
    dimuat penuh lebih dulu sehingga pergantian nyaris tanpa jeda.
    Musik **terus jalan di background** (web ditinggalkan/layar lockscreen,
    kecuali tab/aplikasi dibunuh browser): player tidak pernah di-pause
    oleh perpindahan visibilitas, dilengkapi **Media Session API**
    (metadata + kontrol play/pause/next/prev/seek dari lockscreen/
    notifikasi, seek bar mengikuti posisi), auto-resume bila browser
    mem-pause paksa, dan koneksi YouTube dihangatkan dengan preconnect.
    **Musik nyala terus**: semua bunyi lain di aplikasi (pesan suara
    yang diputar/direkam, suara kucing, gestur) memberi sinyal ke
    MusicProvider lewat `lib/sounds.ts` (`playOneShot` /
    `notifyExternalAudio` / `notifyMicActive`) — musik latar dijeda
    sesaat oleh browser lalu **dilanjutkan otomatis** begitu bunyi lain
    selesai atau mikrofon bebas; penjaga `onPause` pada elemen file
    juga melanjutkan musik bila browser mem-pause-nya tanpa perintah
    pengguna. Hasilnya kirim/putar pesan suara dan aktivitas lain tidak
    pernah mematikan musik secara permanen. Kelancaran putar dijaga:
    loop-1 YouTube memakai antrean mini native satu video (bukan seek
    manual), seek koreksi drift hanya saat benar-benar playing dengan
    cooldown + ambang asimetris (>6 dtk tertinggal / >12 dtk di depan)
    dan stempel basi tidak melompatkan posisi, `playVideo` hanya saat
    paused, volume player hanya disentuh bila berubah, dan bunyi lain
    membuat musik **ducking** ke 35% lalu kembali — bukan berhenti.
    Dua penjaga anti-ngulang tambahan: `applySharedMusicState` menolak
    state yang stempelnya **lebih tua** dari yang sudah diterapkan
    (respons telat tidak bisa menarik lagu kembali), dan pembacaan
    posisi YouTube memverifikasi `video_id` player sama dengan lagu
    aktif (posisi lagu lama tidak pernah terkirim sebagai posisi lagu
    baru saat transisi). Lane sync dipersingkat ke 1,5 detik dan
    debounce PATCH musik ke 200ms untuk delay serendah mungkin.
    Halaman Musik menampilkan **kartu Now Playing** (cover thumbnail
    YouTube `hqdefault`, judul/artis, progress bar tersegmentasi yang
    mengikuti posisi lagu) dan **preview isi playlist** — daftar semua
    lagu dengan cover `mqdefault`, lagu yang sedang diputar ditandai,
    klik baris untuk lompat langsung (`jumpToPlaylistIndex`, tersinkron
    ke pasangan seperti next/prev). Denger bareng ala Spotify Jam:
    device yang baru gabung sesi otomatis mulai dari posisi bersama;
    bila browser menahan bunyi autoplay (`playbackBlocked` — file
    ditolak / YouTube mulai muted), UI mengajak **mengetuk layar sekali**
    untuk membunyikan, dan bila pasangan sedang online ada tombol
    **♪ DENGER BARENG — PUTAR** di kartu Now Playing.
11. **Achievement** — milestone (100 hari, 1/3/6 tahun) + secret: Midnight
    Feeder, Synchronized Love, **Parallel Play** (10 sesi), **Quiet Care 180**,
    **Respecting Boundaries** (titip snack/selimut saat pasangan me-time),
    **Unspoken Trust** (buka 3 botol pertama), dengan popup perayaan.
12. **Kustomisasi personal** — nama & tujuan kucingmu sendiri, warna bulu,
    pola, warna kalung, tema latar (foto sprite mengikuti ekspresi emosi).
13. **Evaluasi emosi bulanan (+PDF)** — halaman admin & PDF 2 halaman:
    chart harian, ringkasan per orang, transkrip chat, dan **kata-kata
    evaluasi sinkronisasi** (skor 0–100: 65% kemiripan harian di hari
    sama-sama aktif + 15% kedekatan rata-rata sebulan + 20% keseimbangan
    volume; kategori Sinkron Penuh/Hangat/Naik-Turun/Berjarak, atau jujur
    "belum cukup data" bila catatan <6 atau hari bersama aktif <3).
    Halaman admin sendiri dipisah per section seperti dashboard:
    **Rekap Emosi** (bulan + PDF + ringkasan + evaluasi + chart) ·
    **Musik** (database lagu & playlist) · **Chat** (transkrip) ·
    **Lainnya** (reset progres) — via navigasi atas `AdminShell`,
    tersimpan di `?section=`, semua section tetap terpasang agar state
    form tidak hilang saat berpindah.

## Sound Effect (dari `assets/`)

| Aksi | File | Keterangan |
| --- | --- | --- |
| Pet / elus | `suara_kucing(kalo di elus).mp3` | bunyi purr saat dielus |
| Feed | `suara_kucing(di beri makan).mp3` | bunyi kucing saat diberi makan |
| Touch | `suara_kucing(di sentuh).mp3` | bunyi sentuhan |
| Marah | `suara_kucing(marah).mp3` | bunyi ketika mood/status rendah |
| Meow | `suara_kucing.mp3` | bunyi default |
| Gombal | `cihuy.mp3` | momen gombal: kata buat dia (acak), love-note senang terkirim/diterima, sapaan manis kucing Daniel |
| Malu | `mwehehe.mp3` | momen malu: love-note malu terkirim/diterima, kucing SAE dielus, balasan malu-malu SAE |

File hasil copy ke `public/assets/`:
- `cat-meow.mp3`, `cat-feed.mp3`, `cat-touch.mp3`, `cat-purr.mp3`, `cat-mad.mp3`
- `cihuy.mp3` (gombal), `mwehehe.mp3` (malu) — dari `assets/cihuy.mp3` & `assets/mwehehe.mp3`
- Avatar player: `public/daniel.jpeg`, `public/sae.jpeg`

## Akun Demo 2 Player (Couple)

- **Player 1:** `daniel@gmail.com` / password: `couple123`
- **Player 2:** `sae@gmail.com` / password: `couple123`
- Pet demo: `Milo` — invite code: `COUPL1`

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

Buka http://localhost:3000, login pakai akun demo, adopt kucing, dan minta pasangan via invite code.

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
| `VOICE_DIR` | Tidak | Folder file pesan suara (default `data/voice`, fallback temp OS) |
| `MUSIC_DIR` | Tidak | Folder file lagu (default `data/music`, fallback temp OS) |

## API Routes (ringkasan)

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/api/auth/callback/credentials` | Login (NextAuth) |
| GET | `/api/pets/me` | Pet milik pemain yang login |
| GET | `/api/pets/[petId]` | State lengkap: status, mood, affinity, kapsul (terkunci aman), lagu, statistik per pemain |
| POST | `/api/pets/[petId]/interact` | Aksi rawat (tanpa batas harian; strain yang menahan) |
| POST/PUT | `/api/pets/[petId]/note` | Love-note beremosi |
| POST | `/api/cats/voice` | Upload pesan suara |
| POST | `/api/cats/photo` | Upload sprite/foto profil kustom (disimpan BYTEA di Neon) |
| GET | `/api/cat-asset/[who]/[name]` | Sajikan aset kustom dari DB; fallback redirect ke sprite bawaan |
| GET | `/api/voice/[filename]` | Putar file suara (auth + Range) |
| PATCH/DELETE | `/api/pets/[petId]/messages/[logId]` | Edit/hapus pesan sendiri |
| POST | `/api/pets/[petId]/messages/[logId]/voice` | Rekam ulang suara |
| POST | `/api/pets/[petId]/me-time` | Aktif/nonaktifkan me-time + keterangan bebas "lagi ngapain" (maks 60 karakter, terlihat pasangan) |
| POST | `/api/pets/[petId]/gestures` | Micro-gesture ke kucing pasangan |
| GET/POST | `/api/pets/[petId]/capsules` | Daftar botol (terkunci = tanpa isi) / buat botol (+lagu) |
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
| GET | `/api/admin/emotion-report` | PDF rekap emosi bulanan (2 halaman) |
| PATCH | `/api/pets/[petId]/music-state` | State backsound bersama (sumber/track/playlist/volume/on-off) |
| POST | `/api/pets/[petId]/customize`, `/my-cat` | Kustomisasi penampilan & nama kucing |
| POST | `/api/pets/join`, `/api/admin/reset` | Gabung via invite code / reset progres (admin) |

## Struktur

```
prisma/schema.prisma        Skema DB: User, Pet, PetMember (me-time), InteractionLog,
                            PetAchievement, TimeCapsule (+snapshot lagu), MusicTrack
src/lib/
  gameLogic.ts              Decay per jam (efek silang, pause me-time), strain, mood, skor kontribusi
  relationship.ts           Affinity dua kucing & level hubungannya
  achievements.ts           Definisi & pengecekan achievement (incl. secret cozy)
  constants.ts              Limit nyaman/strain (bukan kuota), gestur, durasi kapsul, status me-time
  emotions.ts               Emosi love-note & helper bulan (Jakarta)
  emotionReport.ts          Rekap bulanan + evaluasi sinkronisasi (kata-kata per bulan)
  loveLines.ts              Bank kata manis Daniel<->SAE (bubble idle & saran composer)
  recorder.ts / sounds.ts   Helper rekam suara browser & sound effect
  voiceStorage.ts / musicStorage.ts  Penyimpanan file suara/lagu (fallback temp)
  music.ts                  Daftar lagu backsound
  unlockAchievement.ts      Helper membuka achievement dari route non-interact
  prisma.ts / auth.ts / couple.ts / catSprites.ts
src/app/                    Halaman (dashboard, admin, auth) + API routes di atas
src/components/
  dashboard/                PetStage (panggung), Dashboard, PlayerProgress, ChatHistory,
                            RelationshipPanel, StatusBar, ActionButtons, ActivityLog, ...
  cats/                     CatSprite, ChatBubble, ParentPhoto
  admin/                    MusicLibrary, AdminResetPanel
  auth/ pets/ canvas/       Layar masuk, adopsi/gabung, komponen canvas lama
data/voice/, data/music/    File rekaman & lagu yang di-upload (runtime)
```

## Penyimpanan File

- Pesan suara disimpan di `data/voice/`, lagu di `data/music/` (bisa dioverride
  lewat `VOICE_DIR`/`MUSIC_DIR`). Bila folder utama tidak bisa ditulis,
  server otomatis memakai folder temp OS.
- Di hosting serverless/ephemeral, arahkan `VOICE_DIR`/`MUSIC_DIR` ke volume
  persisten agar file tidak hilang saat instance berganti.

## Status Finalisasi — Alpha

Sudah terverifikasi saat finalisasi alpha ini:

- ✅ `tsc --noEmit` bersih
- ✅ `prisma validate` valid & database tersinkron dengan skema terbaru
- ✅ `next build` produksi sukses (semua route ter-compile)
- ✅ Smoke test runtime: login, state pet, halaman panggung, admin + evaluasi,
  PDF 2 halaman, pesan suara (upload/putar/ganti/hapus + Range), me-time,
  micro-gestures, botol pesan (terkunci → terbuka, lagu dari perpustakaan /
  file perangkat / YouTube), dan affinity dua kucing
- ✅ Semua stat terbukti bisa mencapai 0 dan tidak pernah negatif/NaN

Batasan yang diketahui:

- **Mikrofon browser** hanya bekerja di konteks aman (HTTPS atau
  `localhost`). Membuka dari HP lewat `http://IP-LAN` akan diblokir browser —
  pesan error di aplikasi sekarang menjelaskan ini secara eksplisit.
- **Pencarian YouTube Music** membutuhkan `YOUTUBE_API_KEY` (YouTube Data
  API v3) di `.env`. Tanpa itu, fitur YouTube di botol menjawab 503 yang
  jujur; upload file dan perpustakaan lagu tetap berfungsi penuh.
- Peringatan deprecation `package.json#prisma` dari Prisma adalah warning
  untuk major version berikutnya — bukan error di versi yang dipakai.

---

© 2026 **Daniel** — pembuat & pemilik proyek. Dibuat dengan sepenuh hati untuk
**SAE** & kucing-kucingnya ♥ Pelan-pelan aja ya, nggak usah buru-buru.
