# fb-scan-marketplace

Scanner **on-demand** untuk Facebook Marketplace. Menggantikan scroll manual saat mencari barang bekas, dengan keluaran file Excel (opsional PDF).

Script ini **tidak berjalan otomatis**. Tidak ada cron, tidak ada daemon. Kamu menjalankannya saat butuh data, lalu selesai.

> ⚠️ **Baca [`RISK.md`](./RISK.md) sebelum memakai.**
> Tool ini mengotomasi akses ke Facebook, dan Meta melarang pengumpulan data otomatis tanpa izin tertulis. Konsekuensi paling nyata adalah **akun yang dipakai login bisa dibatasi atau dinonaktifkan**. Risiko ditanggung pemakai.

---

## Kebutuhan

| Kebutuhan | Keterangan |
|---|---|
| **Node.js ≥ 24** | Memakai `node:sqlite` bawaan, yang baru aktif tanpa flag sejak Node 23.4/24 |
| **Google Chrome** | Dipakai Chrome sistem, bukan Chromium bawaan Playwright |
| **Akun Facebook** | Untuk login sekali saat setup |

Cek versi:

```bash
node -v      # harus 24.x atau lebih baru
google-chrome --version
```

---

## Instalasi

```bash
git clone <url-repo> fb-scan-marketplace
cd fb-scan-marketplace
npm install
```

---

## Setup Pertama (sekali saja)

```bash
npm run login
```

Alurnya interaktif:

1. Chrome terbuka memakai profil **khusus** di `~/.fb-scan-chrome/` — bukan profil Chrome harianmu.
2. Login manual ke Facebook (termasuk 2FA kalau ada).
3. Kembali ke terminal, tekan **Enter** setelah beranda tampil.
4. Script membuka Marketplace.
5. Di jendela Chrome: **atur lokasi**, **set radius 30 km**, lalu **lakukan satu pencarian apa saja**.
6. Kembali ke terminal, tekan **Enter**. URL pencarian direkam, Chrome ditutup.

### Kenapa URL direkam, bukan dihitung?

Parameter `radius` Marketplace tidak terdokumentasi dan tidak bisa direkonstruksi dengan andal. URL yang dihasilkan Meta sendiri adalah satu-satunya sumber yang bisa dipercaya. Pendekatan ini juga membuat radius dijamin benar tanpa perlu request tambahan.

### Verifikasi

```bash
cat data/search-template.json
```

Yang harus terlihat: `template` berisi placeholder `__QUERY__`, dan `radius` terisi (mis. `"30"`). Kalau `radius` kosong, berarti radius belum terpasang di URL — ulangi langkah 5.

Untuk mengubah kota atau radius nanti, jalankan `npm run login` lagi.

---

## Menjalankan Scan

```bash
npm run scan
```

Beberapa menit kemudian (12 keyword ≈ 10–15 menit, karena ada jeda 20–60 detik antar keyword):

- `exports/fb-marketplace-YYYYMMDD-HHmm.xlsx` — **hanya item baru** sejak export terakhir.
- Ringkasan di terminal.
- Log di `data/run.log`.

> Run pertama akan mengekspor **semua** item yang match, karena semuanya belum pernah terlihat. File pertama bisa besar. Ini normal.

### Variasi

```bash
npm run scan:pdf                    # sekaligus menghasilkan PDF
npm run scan -- --only=iphone       # hanya keyword yang mengandung "iphone"
npm run scan -- --only="sepeda lipat"
```

`--only` berguna untuk menguji keyword baru tanpa menjalankan seluruh daftar.

---

## Menjalankan UI

```bash
npm run ui
```

Buka **http://127.0.0.1:8787** di browser.

| Tab | Fungsi |
|---|---|
| **Keyword** | Tambah, ubah, hapus, dan urutkan keyword. Perubahan disimpan ke `config/keywords.json` |
| **Scan** | Pilih semua atau sebagian keyword, aktifkan PDF, tekan Execute, pantau log live, hentikan dengan Stop |
| **Hasil Export** | Daftar file `.xlsx` dan `.pdf`, tombol Download, dan Preview isi file |

Catatan penting:

- Server **hanya listen di `127.0.0.1`**. Permintaan dari host lain ditolak, termasuk lewat DNS rebinding.
- Request mutasi wajib membawa header `X-FB-Scan`, sehingga halaman lain tidak bisa memicu scan lewat CSRF.
- Hanya **satu scan** yang bisa berjalan. Tombol Execute dinonaktifkan dan API mengembalikan `409` jika dipaksa.
- Stop mengirim SIGINT ke proses scan. Efektif setelah langkah yang sedang berjalan selesai (maksimal sekitar 60 detik), lalu SIGKILL otomatis setelah 10 detik jika masih hidup.
- Saat scan berhenti menunggu verifikasi di Chrome, badge berubah amber dan muncul banner dengan tombol "Batalkan scan".
- UI menjalankan `src/run.ts` sebagai **proses anak**, bukan di dalam server. Error pada scanner tidak mematikan UI.
- CLI tetap berfungsi penuh. UI adalah tambahan, bukan pengganti.

Kalau port 8787 dipakai proses lain:

```bash
PORT=8788 npm run ui
```

Referensi visual dan prompt desainnya ada di `docs/ui-design/` dan `docs/ui-design-prompt.md`.

---

## Format Output

| Kolom | Sumber |
|---|---|
| Nama Produk | Teks card hasil pencarian |
| Harga | Teks card — **harga penawaran, bukan harga transaksi** |
| Lokasi | Teks card (lokasi barang, bukan lokasi penjual) |
| Jenis Produk | Inferensi dari keyword — **bukan** kategori resmi Facebook |
| URL / Link FB | URL kanonik `facebook.com/marketplace/item/<id>`, bisa diklik |
| Pertama Terlihat | Waktu item pertama kali masuk database |

Data penjual (nama, nomor telepon, profil) **tidak** diambil dan **tidak** disimpan.

---

## Mengatur Keyword

Source of truth: **`config/keywords.json`** — file yang sama dibaca oleh CLI dan UI.

```json
[
  { "keyword": "iphone bekas", "category": "Elektronik" },
  { "keyword": "sepeda lipat", "category": "Olahraga" },
  { "keyword": "drone bekas" }
]
```

Bisa diedit dari dua tempat:

1. **UI** (tab Keyword) — disarankan, karena ada validasi langsung.
2. **Editor teks** — praktis untuk menambah banyak keyword sekaligus.

Aturannya:

- `keyword` **wajib**, tidak boleh kosong, maksimal 120 karakter, tidak boleh duplikat (case-insensitive).
- `category` **opsional**, maksimal 60 karakter. Kalau kosong, dipakai `"Lainnya"`.
- Maksimal **50 keyword**.
- `src/config/keywords.ts` sekarang hanya loader. Jangan menaruh daftar keyword di sana.

`category` hanya label untuk kolom Excel; tidak memengaruhi pencarian dan tidak menambah request ke Facebook.

### Aturan praktis memilih keyword

1. **Pakai bahasa Indonesia.** Marketplace lokal diindeks dengan istilah lokal. `iphone bekas` jauh lebih produktif daripada `used iphone`.
2. **Jangan terlalu spesifik.** `iphone 12 pro max 256gb fullset mulus` → hampir nol hasil. `iphone 12` → puluhan hasil yang bisa disaring manual.
3. **Jangan terlalu umum.** `hp` atau `barang` → ribuan hasil tidak relevan yang menghabiskan kuota scroll.
4. **Bukan mesin pencari.** Tidak ada operator `AND`, `OR`, atau tanda kutip. Semua diperlakukan sebagai teks biasa.
5. **Urutan penting.** Keyword diproses berurutan dengan jeda. Kalau run berhenti di tengah karena checkpoint, keyword teratas sudah selesai — taruh yang paling kamu butuhkan di atas.

---

## Cara Kerja

1. Buka template URL dengan keyword yang disubstitusi.
2. Scroll bertahap 5x, jeda acak 1,5–3,5 detik per langkah.
3. Ekstrak anchor `a[href*="/marketplace/item/"]` beserta teksnya.
4. Parsing berbasis urutan baris teks card: harga → judul → lokasi.
5. Simpan ke SQLite; item dengan `item_id` sama tidak diduplikasi.
6. Item dengan `exported = 0` ditulis ke Excel, lalu ditandai `exported = 1` — **setelah** file berhasil ditulis.
7. Jeda acak 20–60 detik antar keyword.

Kalau export gagal atau run terhenti, item tetap `exported = 0` dan muncul lagi di run berikutnya. Tidak ada data yang hilang.

### Guard / circuit breaker

Script mendeteksi login-wall, checkpoint, CAPTCHA, dan akun dibatasi. Saat terdeteksi:

- Script **berhenti dan meminta kamu menyelesaikannya manual** di jendela Chrome.
- Script **tidak pernah** mencoba menembus verifikasi.
- Maksimal **3 jeda manual** per run. Setelah itu run dibatalkan.

### Dari UI

Tombol Execute menjalankan `src/run.ts` sebagai proses anak lewat `spawn`, bukan di dalam proses server. Konsekuensinya:

- Error atau crash pada scanner tidak mematikan UI.
- Proses bisa dihentikan (SIGINT) tanpa membunuh server.
- Output CLI dialirkan ke panel log lewat SSE, dan progress dihitung dari baris `── Keyword N/M`.

Keyword yang dipilih dikirim sebagai argumen `--only=` berulang. Urutan tetap mengikuti `config/keywords.json`, bukan urutan centang, supaya keyword prioritas tetap selesai lebih dulu.

---

## Konfigurasi Lanjutan

Lokasi: **`src/config/index.ts`**

| Konstanta | Default | Fungsi |
|---|---|---|
| `betweenKeywordsMs` | 20.000–60.000 ms | Jeda antar keyword |
| `scrollPauseMs` | 1.500–3.500 ms | Jeda antar scroll |
| `maxScrollsPerKeyword` | 5 | Kedalaman scroll per keyword |
| `maxHumanPauses` | 3 | Batas jeda manual sebelum run dibatalkan |
| `navigationTimeoutMs` | 45.000 ms | Timeout buka halaman |
| `cardWaitTimeoutMs` | 20.000 ms | Timeout tunggu card muncul |
| `PROFILE_DIR` | `~/.fb-scan-chrome` | Profil Chrome khusus |

**Jangan menaikkan `maxScrollsPerKeyword` tanpa alasan kuat.** Nilai lebih besar = lebih banyak request per keyword = risiko lebih tinggi.

---

## Penyimpanan

| Path | Isi | Ukuran |
|---|---|---|
| `data/fb-scan.db` | Database SQLite | ~382 byte per listing |
| `data/search-template.json` | URL pencarian terekam | < 1 KB |
| `data/run.log` | Log tiap run | ~5 KB per run |
| `exports/` | File Excel/PDF | ~63 byte per baris + 6 KB overhead |
| `~/.fb-scan-chrome/` | Profil Chrome | 100–500 MB (di luar repo) |

Database tidak tumbuh linear: karena dedupe, setelah beberapa bulan sebagian besar listing yang muncul sudah pernah terlihat. Pemakaian normal setahun biasanya berhenti di **< 30 MB**.

Membersihkan data lama (opsional):

```bash
sqlite3 data/fb-scan.db "DELETE FROM listings WHERE first_seen < date('now','-90 days'); VACUUM;"
```

---

## Git & Pindah PC

Repo hanya berisi source, konfigurasi, dokumentasi, dan lockfile.

| Di-commit | Tidak di-commit |
|---|---|
| `src/`, `server/`, `public/`, `test/`, `fixtures/` | `node_modules/` |
| `config/keywords.json` | `data/` (DB, log, template) |
| `package.json`, `package-lock.json` | `exports/` (xlsx, pdf) |
| `README.md`, `RISK.md` | `.env`, file OS/editor |
| `tsconfig.json`, `.gitignore`, `.gitattributes` | |

`.gitattributes` menormalkan line ending ke LF, jadi file tidak akan tampak "seluruhnya berubah" saat dibuka di Windows.

### Di PC baru

```bash
git clone <url-repo> fb-scan-marketplace
cd fb-scan-marketplace
npm install
npm run login                    # wajib: sesi login tidak portabel
npm run scan -- --only=iphone
```

Tiga hal yang **tidak ikut** dan perlu diperhatikan:

1. **`node_modules`** → wajib `npm install`. Pastikan Node ≥ 24.
2. **Profil Chrome** → tidak portabel. `npm run login` wajib diulang.
3. **Database** → tidak ikut. Artinya scan pertama di PC baru menganggap **semua item baru**. Kalau ingin riwayat tetap nyambung, salin `data/fb-scan.db` manual lewat flashdisk — jangan lewat git.

---

## Pengujian

```bash
npm test          # parser + ekstraksi DOM dari fixture + API server
npm run typecheck # TypeScript strict, tanpa emit
```

Test server menjalankan aplikasi Express di port acak dengan direktori sementara, jadi tidak menyentuh `config/keywords.json` maupun database asli. Yang diuji: proteksi CSRF, validasi input, path traversal, dan perilaku saat template belum ada.

Test ekstraksi memakai `fixtures/cards.sample.html`, **bukan** Facebook. Jadi kamu bisa mengembangkan parser tanpa menghasilkan request ke akun.

---

## Troubleshooting

| Gejala | Arti | Tindakan |
|---|---|---|
| `Profil Chrome masih dipakai proses lain` | Ada jendela Chrome scan yang belum tertutup | Tutup semua jendela Chrome, jalankan ulang. Jangan hapus folder profil |
| `Template pencarian belum ada` | Setup belum selesai | `npm run login` |
| `URL yang terekam bukan halaman hasil pencarian` | Enter ditekan sebelum melakukan search | Ulangi, pastikan hasil pencarian sudah tampil |
| `sesi login tidak valid` | Cookie kedaluwarsa | `npm run login` lagi |
| `checkpoint keamanan` | Facebook minta verifikasi | Selesaikan manual di jendela Chrome, lalu Enter. Kalau 3x, hentikan minimal 24 jam |
| `tidak ada card yang muncul` | Hasil kosong **atau** struktur DOM berubah | Cek manual di browser. Kalau manual ada tapi script tidak, selector perlu diperbarui |
| Harga/lokasi kosong | Susunan card berubah | Periksa teks aslinya (lihat di bawah) |
| `Port 8787 sudah dipakai` | Ada proses lain di port itu | `PORT=8788 npm run ui` |
| Tombol Execute tidak aktif | Masih ada perubahan belum disimpan, tidak ada keyword tercentang, atau template belum ada | Lihat teks bantuan di bawah tombol |
| Stop tidak langsung berefek | Proses sedang menyelesaikan langkah berjalan | Tunggu maksimal ~60 detik. SIGKILL otomatis dikirim setelah 10 detik |
| UI tampil kosong / gaya rusak | Halaman dibuka lewat `file://` | Buka `http://127.0.0.1:8787`, bukan file HTML langsung |

Melihat teks mentah card terakhir untuk mendiagnosis parser:

```bash
sqlite3 -line data/fb-scan.db \
  "SELECT title, raw_text FROM listings ORDER BY first_seen DESC LIMIT 5;"
```

Infobar **"Chrome is being controlled by automated test software"** di jendela Chrome adalah hal normal — bukan tanda error, dan bukan sesuatu yang kami sembunyikan.

---

## Aturan Pemakaian

1. **Maksimal 1–2 full sweep per hari.** Ini yang menjaga risiko akun tetap moderat.
2. **Kalau checkpoint muncul, berhenti minimal 24 jam.** Jangan diulang paksa.
3. **Jangan pakai akun utama** kalau kamu tidak siap kehilangannya.
4. **Verifikasi manual sebelum membeli.** Script ini hanya menyaring, bukan menjamin.

Yang sengaja **tidak** diimplementasikan: bypass CAPTCHA/checkpoint, stealth plugin, rotasi proxy, flag `--disable-features`, akun burner, headless mode, dan penjadwalan otomatis. Detail alasannya ada di [`RISK.md`](./RISK.md).

---

## Struktur Proyek

```
.
├── config/
│   └── keywords.json         # source of truth keyword (di-commit)
├── server/
│   ├── index.ts              # bootstrap UI lokal
│   ├── app.ts                # factory Express (mudah diuji)
│   ├── runner.ts             # spawn scan, lock, SSE, stop
│   ├── security.ts           # guard localhost + CSRF
│   └── routes/               # keywords, scan, exports
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── test/
│   └── server.test.ts
├── src/
│   ├── config/
│   │   ├── index.ts          # path, timing, limit
│   │   └── keywords.ts       # loader config/keywords.json
│   ├── browser/
│   │   ├── session.ts        # launch Chrome profil khusus
│   │   └── guard.ts          # deteksi blocker + pause/resume
│   ├── scraper/
│   │   ├── extract.ts        # fungsi ekstraksi DOM (jalan di browser)
│   │   └── search.ts         # alur scan per keyword
│   ├── normalize/
│   │   └── index.ts          # parsing teks card
│   ├── store/
│   │   └── db.ts             # SQLite
│   ├── export/
│   │   ├── xlsx.ts
│   │   └── pdf.ts
│   ├── util/
│   │   ├── format.ts
│   │   ├── logger.ts
│   │   └── sleep.ts
│   ├── run.ts                # orkestrator
│   └── scripts/
│       ├── login.ts          # setup login + rekam URL
│       ├── test-normalize.ts
│       └── test-extraction.ts
├── fixtures/
│   └── cards.sample.html     # fixture untuk test parser
├── data/                     # runtime (tidak di-commit)
├── exports/                  # hasil scan (tidak di-commit)
├── README.md
├── RISK.md
├── package.json
├── tsconfig.json
├── .gitignore
└── .gitattributes
```

---

## Lisensi & Penggunaan

Proyek pribadi, tidak dipublikasikan. Pemakaian tunduk pada Ketentuan Layanan Meta. Lihat [`RISK.md`](./RISK.md).
