# RISK.md — Catatan Risiko & Batasan

Dokumen ini menjelaskan posisi risiko tool ini secara jujur, apa yang sengaja **tidak** dilakukan, dan prosedur berhenti. Bukan nasihat hukum.

---

## 1. Posisi terhadap Ketentuan Meta

Meta memiliki **Automated Data Collection Terms** yang melarang pengumpulan data dari produk Meta menggunakan cara otomatis **tanpa izin tertulis sebelumnya**. Larangan ini berlaku baik dalam keadaan login maupun tidak. Facebook Marketplace termasuk dalam cakupan tersebut.

**Konsekuensi yang realistis:**

- Akun yang dipakai login dapat terkena checkpoint, pembatasan sementara, atau penonaktifan permanen.
- IP dan perangkat dapat diblokir.
- Meta dapat mengirim surat penghentian atau menempuh jalur perdata.

Preseden yang menguntungkan scraper (mis. *hiQ v. LinkedIn*, *Meta v. Bright Data*) berdiri di atas fakta bahwa data yang diambil adalah **data publik tanpa login**. Tool ini berjalan **dengan sesi login aktif**, sehingga tidak terlindungi oleh preseden tersebut.

**Kesimpulan:** penggunaan tool ini melanggar ToS Meta. Itu fakta, bukan opini.

---

## 2. Yang Sengaja TIDAK Dilakukan

Batasan ini bersifat permanen dan tidak boleh dilonggarkan tanpa diskusi ulang:

| Dilarang | Alasan |
|---|---|
| Bypass CAPTCHA / checkpoint | Mengubah pelanggaran kontrak menjadi circumvention kontrol akses |
| `--disable-features=DevToolsDebuggingRestrictions` | Menembus kontrol keamanan Chrome |
| Stealth plugin / penyembunyian `navigator.webdriver` | Menghilangkan sifat "browser biasa" |
| Rotasi proxy / IP | Menyembunyikan asal trafik |
| Akun palsu / burner | Melanggar ToS sejak langkah pertama |
| Headless mode | Trafik tanpa jendela yang bisa diawasi manusia |
| Cron / penjadwalan otomatis | Pola trafik mesin 24/7 |

---

## 3. Faktor Risiko yang Masih Ada

Meskipun tool ini on-demand dan headed, faktor berikut tetap meningkatkan peluang deteksi:

1. **Jumlah keyword per run.** 12 keyword × 5 scroll ≈ 1 menit interaksi beruntun. Semakin banyak keyword, semakin tidak wajar.
2. **Frekuensi run.** Menjalankan full sweep berkali-kali sehari akan membentuk pola agregat yang mencurigakan, walaupun tiap run dijalankan manual.
3. **Kecepatan scroll.** Sudah dijeda acak, tapi tetap lebih cepat dari manusia yang benar-benar membaca.
4. **Lokasi jaringan.** Jika dijalankan dari VPS/datacenter, sinyalnya jauh lebih kuat daripada dari koneksi rumah.

**Mitigasi yang sudah terpasang:** scroll bertahap, jeda acak 1,5–3,5 detik, jeda 20–60 detik antar keyword, circuit breaker setelah 3 checkpoint, dan tidak ada retry otomatis.

---

## 4. Data yang Disimpan

- **Tidak** menyimpan identitas penjual (nama, nomor telepon, link profil).
- Yang disimpan: judul, harga penawaran, lokasi listing, kategori inferensi, URL item, timestamp.
- Lokasi listing adalah lokasi barang, bukan lokasi penjual.

Karena tidak ada data pribadi penjual yang diproses, eksposur terhadap UU PDP No. 27/2022 jauh lebih kecil. **Jangan menambahkan kolom identitas penjual tanpa meninjau ulang bagian ini.**

Data mentah (`raw_text`) disimpan di database untuk keperluan debugging parser. Pertimbangkan pembersihan berkala:

```bash
sqlite3 data/fb-scan.db "DELETE FROM listings WHERE first_seen < date('now','-90 days');"
```

---

## 5. Prosedur Berhenti

Berhenti segera dan jangan jalankan ulang selama minimal 24 jam jika:

- Muncul checkpoint lebih dari sekali dalam sehari.
- Muncul CAPTCHA berulang.
- Muncul peringatan "kami membatasi aktivitas".
- Akun tiba-tiba logout sendiri.
- Hasil pencarian kosong padahal secara manual ada.

Jika akun terkena pembatasan: hentikan penggunaan tool, selesaikan verifikasi lewat aplikasi resmi Facebook, dan jangan mencoba mengakali prosesnya.

---

## 6. Alternatif yang Lebih Aman

Diurutkan dari paling aman:

1. **Saved Search + notifikasi bawaan Facebook** — legal, tanpa maintenance, tidak bisa export.
2. **Pencarian manual berkala** — lambat, nol risiko.
3. **Licensed data provider** — kamu membeli data, bukan mengambilnya.
4. **Tool ini** — paling fleksibel, tapi dengan risiko akun.

---

## 7. Pernyataan Pemakaian

Dengan menjalankan tool ini, pemakai memahami bahwa:

- Ini melanggar Ketentuan Layanan Meta.
- Risiko pembatasan akun ditanggung pemakai.
- Hasil scan adalah **harga penawaran**, bukan harga transaksi, dan tidak diverifikasi.
- Tool ini tidak menggantikan pengecekan manual sebelum membeli.
