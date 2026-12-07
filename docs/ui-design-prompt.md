# Prompt Redesign UI/UX — fb-scan-marketplace

Dokumen ini berisi prompt siap pakai untuk AI design tool (Penpot AI, Figma Make, v0, Claude, ChatGPT) atau untuk desainer manusia.

---

## Prompt Lengkap

```text
# PERAN

Kamu adalah Senior Product Designer dengan pengalaman merancang tool internal
yang padat data. Kamu bekerja bersama satu developer yang akan mengimplementasikan
desainmu langsung ke HTML + CSS + JavaScript vanilla, tanpa framework dan tanpa
build step.

# PRODUK

Nama: fb-scan-marketplace
Jenis: tool lokal (bukan SaaS, bukan produk publik) yang berjalan di
http://127.0.0.1:8787 di laptop pengguna.

Fungsi: memindai Facebook Marketplace secara on-demand untuk mencari barang
bekas, lalu menghasilkan file Excel dan PDF berisi item baru.

Alur kerja pengguna:
1. Mengatur daftar kata kunci pencarian.
2. Menekan Execute untuk memindai (10–15 menit, Chrome terbuka otomatis).
3. Meninjau hasil di daftar file export, mengunduh atau melihat preview.

# PENGGUNA

Satu orang: pemilik tool, teknisi/pemburu barang bekas, bekerja di desktop Linux.
Dia sudah paham tool ini — tidak butuh onboarding, tidak butuh tooltip panjang.
Yang dia butuhkan: kejelasan status dan kecepatan membaca hasil.

# KONTEKS PEMAKAIAN (penting untuk desain)

- Sesi pendek dan berulang: buka → cek → jalankan → tutup.
- Scan berjalan lama; pengguna sering meninggalkan tab lalu kembali. Saat
  kembali, dia harus langsung tahu: sedang jalan, sudah selesai, atau gagal.
- Scan bisa berhenti dan MENUNGGU TINDAKAN MANUAL di jendela Chrome
  (checkpoint Facebook, maksimal 5 menit). Ini state paling kritis dan saat ini
  tidak terlihat jelas di UI.
- Pengguna sering menyalin nama file export ke chat/WhatsApp, jadi nama file
  harus mudah dibaca dan diklik.

# BATASAN TEKNIS (KERAS — jangan dilanggar)

1. Output akhir diimplementasikan dengan HTML + CSS + vanilla JS.
   Tidak ada React/Vue/Tailwind, tidak ada build step.
2. Desktop-first pada 1280px. Breakpoint: 900px dan 560px.
3. Tidak boleh memakai gambar eksternal, foto, atau ilustrasi berlisensi.
   Ikon harus SVG inline atau karakter unicode.
4. Semua copy dalam Bahasa Indonesia, gaya profesional dan ringkas.
5. Tidak ada animasi yang bergantung pada library. Transisi CSS maksimal 200ms.
6. Desain harus realistis diimplementasikan dalam ~1 hari kerja oleh 1 developer.

# STRUKTUR INFORMASI YANG ADA (jangan menambah fitur baru)

Tiga tab:

A. KEYWORD
   - Tabel: nomor, input keyword, input kategori (opsional), tombol naik/turun
     urutan, tombol hapus.
   - Toolbar: "+ Tambah Keyword", "Simpan Perubahan", jumlah keyword.
   - Ada state "belum disimpan" (dirty) yang memblokir eksekusi scan.
   - Batas: maksimal 50 keyword, keyword maksimal 120 karakter.

B. SCAN
   - Daftar centang keyword (pilih semua atau sebagian).
   - Toggle "Sertakan file PDF".
   - Tombol Execute (utama) dan Stop (bahaya).
   - Progress bar + teks "3/12 · iphone bekas".
   - Panel log real-time (monospace, maksimal 500 baris, auto-scroll).

C. HASIL EXPORT
   - Tabel: nama file, tipe (XLSX/PDF), tanggal, jumlah item baru, ukuran,
     tombol Download dan Preview.
   - Preview: Excel → tabel HTML (maks 200 baris); PDF → viewer bawaan browser.

# DATA NYATA YANG HARUS DITAMPILKAN

Keyword:        { keyword: string, category?: string }
Status scan:    { running, startedAt, selected[], pdf, exitCode, error,
                  progress: { current, total, keyword }, templateExists }
Export:         { file, type: 'xlsx'|'pdf', size, modifiedAt, newItems,
                  keywordsScanned, status, runId }
Log:            { at, stream: 'stdout'|'stderr'|'system', line }

# MASALAH DESAIN YANG HARUS DISELESAIKAN

Ini bukan sekadar "buat lebih cantik". Ini masalah yang nyata:

1. HIERARKI LEMAH. Semua elemen berbobot visual mirip: tabel, tombol, panel log.
   Pengguna tidak langsung tahu mana yang utama.

2. TABEL KEYWORD BOROS. Dua field (keyword, kategori) memakan 5 kolom dan
   memicu scroll horizontal di layar sempit. Urutan penting, tapi tombol panah
   terlihat seperti afterthought.

3. EKSEKUSI TERPISAH DARI PILIHAN. Checkbox ada di satu kartu, tombol Execute di
   kartu lain. Pengguna harus memindahkan mata bolak-balik.

4. LOG TERLALU DOMINAN TAPI TIDAK BERGUNA. Kotak hitam besar yang menarik
   perhatian, padahal 90% waktunya kosong atau berisi baris teknis.

5. STATE "MENUNGGU MANUSIA" TIDAK TERLIHAT. Saat checkpoint muncul, scan diam
   sampai 5 menit. UI hanya menampilkan log biasa. Ini harus jadi state visual
   yang mencolok dengan instruksi jelas.

6. FILE PDF DAN XLSX HAMPIR TAK TERBEDAKAN. Hanya badge teks kecil.

7. TIDAK ADA EMPTY STATE YANG MEMBIMBING. Hanya teks abu-abu "belum ada file".

8. FEEDBACK SIMPAN LEMAH. Dirty vs saved hanya terlihat dari tombol yang
   aktif/nonaktif.

9. PREVIEW EXCEL TERLALU LEBAR. Tabel 7 kolom dengan URL panjang memaksa scroll
   horizontal di laptop 1280px.

10. MOBILE SEKADAR "TIDAK RUSAK". Belum benar-benar dirancang.

# YANG HARUS KAMU HASILKAN

1. DESIGN TOKENS (JSON)
   Warna (semantic: surface, border, text, muted, primary, danger, success,
   warning, info), tipografi (skala 5–6 ukuran, line-height), spacing (skala
   4/8), radius, shadow, durasi transisi. Harus cukup lengkap untuk langsung
   dipakai sebagai CSS custom properties.

2. SPESIFIKASI 3 LAYAR
   Untuk setiap layar: layout grid, ukuran, hierarki visual, dan SEMUA state:
   - default / kosong
   - loading awal
   - dirty (belum disimpan)
   - error validasi
   - scan berjalan
   - scan menunggu verifikasi manual
   - scan selesai sukses
   - scan gagal
   - template belum ada (blokir eksekusi)

3. KOMPONEN REUSABLE
   Minimal: button (primary/secondary/danger/ghost, ukuran sm/md/lg), input,
   table, badge, banner, card, progress, log panel, modal, toast, empty state.
   Sertakan ukuran px, padding, radius, dan perilaku hover/focus/disabled.

4. MICROCOPY
   Semua label, placeholder, pesan error, dan teks bantuan — dalam Bahasa
   Indonesia. Kalimat pendek, aktif, tanpa basa-basi. Contoh yang harus kamu
   tulis: pesan saat checkpoint, pesan saat template belum ada, konfirmasi
   stop, dan empty state untuk ketiga tab.

5. AKSESIBILITAS & RESPONSIVE
   Kontras minimal 4.5:1 untuk teks normal. Fokus keyboard terlihat. Target
   sentuh minimal 40px. Perilaku tabel pada 900px dan 560px (bukan sekadar
   scroll horizontal).

6. CATATAN IMPLEMENTASI
   Untuk setiap keputusan visual yang tidak obvious, jelaskan alasannya dalam
   satu kalimat. Tandai mana yang opsional kalau waktu implementasi mepet.

# GAYA VISUAL

- Bersih, tenang, seperti tool developer yang serius — bukan dashboard startup
  yang ramai.
- Palet netral (abu-biru) dengan satu warna aksen untuk aksi utama.
- Warna hanya dipakai untuk status dan aksi, bukan dekorasi.
- Kepadatan data tinggi tapi tetap lapang: 8px grid, border tipis, tanpa
  gradient, tanpa bayangan berlebihan.
- Referensi rasa: Linear, Vercel dashboard, GitHub Actions — bukan Dribbble.
- Panel log boleh gelap sebagai satu-satunya area kontras tinggi, karena isinya
  teknis dan perlu dipisahkan secara visual.

# LARANGAN

- Jangan menambah fitur yang tidak diminta (tidak ada dark mode toggle, tidak
  ada multi-user, tidak ada chart, tidak ada onboarding wizard).
- Jangan mengubah alur atau jumlah tab.
- Jangan memakai lorem ipsum.
- Jangan membuat desain yang butuh library animasi atau aset eksternal.
- Jangan mengorbankan keterbacaan demi estetika.

# KRITERIA SUKSES

Desainmu dianggap berhasil kalau:
1. Dalam 2 detik setelah halaman dibuka, pengguna tahu status sistem
   (siap / sedang scan / gagal / butuh login).
2. Saat scan menunggu verifikasi manual, pengguna tahu persis apa yang harus
   dilakukan tanpa membaca log.
3. Pengguna bisa menambah dan mengurutkan 5 keyword tanpa scroll horizontal.
4. File XLSX dan PDF bisa dibedakan dalam sekali pandang.
5. Semua state punya tampilan — tidak ada layar kosong tanpa penjelasan.
```

---

## Versi Pendek (untuk tool dengan batas token)

```text
Rancang ulang UI tool lokal "fb-scan-marketplace" (HTML+CSS+JS vanilla, tanpa
framework). Tool ini memindai Facebook Marketplace on-demand lalu menghasilkan
file Excel/PDF; penggunanya satu orang, teknisi pencari barang bekas, desktop
1280px.

Tiga tab: (1) Keyword — tabel edit/hapus/urutkan, maks 50 baris, ada state
belum-disimpan; (2) Scan — pilih semua/sebagian keyword, toggle PDF, tombol
Execute/Stop, progress "3/12 · iphone bekas", log real-time; (3) Hasil Export —
tabel file XLSX/PDF dengan download & preview.

Masalah yang harus diselesaikan: hierarki lemah, tabel keyword boros kolom,
tombol eksekusi terpisah dari pilihan, log terlalu dominan tapi tidak berguna,
state "scan menunggu verifikasi manual di Chrome" tidak terlihat, XLSX vs PDF
sulit dibedakan, empty state tidak membimbing.

Gaya: bersih, tenang, padat data, palet netral abu-biru dengan satu aksen,
referensi Linear/GitHub Actions, bukan Dribbble. Panel log boleh gelap.

Hasilkan: (1) design tokens JSON (warna, tipografi, spacing, radius, shadow),
(2) layout ketiga tab beserta SEMUA state (kosong, dirty, error, running,
menunggu-verifikasi, sukses, gagal, template-belum-ada), (3) spesifikasi
komponen dengan ukuran px, (4) microcopy Bahasa Indonesia, (5) catatan
aksesibilitas & responsive 900px/560px.

Jangan menambah fitur, jangan pakai framework, jangan pakai aset eksternal,
jangan lorem ipsum.
```

---

## Varian untuk UX Pilot

UX Pilot menerima **satu brief pendek per layar**, bukan satu dokumen spesifikasi panjang. Kalau seluruh dokumen di atas ditempel sekaligus, hasilnya akan terkompresi: tiga layar berbeda dipaksa masuk ke satu komposisi, dan detail state hilang.

Aturan pakai di UX Pilot:

1. Pilih chip **Web app**, mode **Hi-fi**, device **Desktop**.
2. **Jangan** pilih chip **React app** — kita tidak ingin output React.
3. Generate **satu prompt per layar**, lalu pakai fitur *add screen* atau *reference* agar gaya antar layar konsisten.
4. Untuk layar pertama, minta **3–4 varian**, pilih satu arah, baru lanjut ke layar berikutnya.
5. Prompt ditulis dalam bahasa Inggris (tool ini lebih paham), tapi **copy UI tetap Bahasa Indonesia** — itu disebut eksplisit di setiap prompt.

### Prompt 1 — Design language (jalankan pertama)

```text
Design language for a local desktop developer tool called fb-scan-marketplace.
It scans Facebook Marketplace on demand and produces Excel/PDF reports.

Style: dense data utility, calm and serious. Inspired by Linear and GitHub
Actions, NOT a marketing dashboard. Neutral slate palette: text #0F172A,
background #F6F7F9, surface #FFFFFF, border #E2E5EA, muted #667085. One accent
#1F3864. Semantic: success #067647, warning #B54708, danger #B42318.
Typography: Inter or system sans, 13px base, 6-step scale, 1.5 line-height.
8px spacing grid, 8-10px radii, 1px borders, minimal shadows. Monospace only
inside the log panel. No gradients, no illustrations, no decorative icons.

Show a compact component sheet: buttons (primary/secondary/danger/ghost),
input, table row, badge, banner, card, progress bar, status pill.
```

### Prompt 2 — Layar Keyword

```text
Screen: keyword manager for fb-scan-marketplace. Desktop web app, 1280px.

Top bar: product name on the left, compact status pill on the right.
Below it: three tabs — "Keyword", "Scan", "Hasil Export".
Page block: title "Daftar Keyword", one-line helper text, then a toolbar with
primary button "Simpan Perubahan", secondary "+ Tambah Keyword", and a small
count "12 keyword".
Then a clean table with columns: row number, "Keyword" (inline text input),
"Kategori" (optional inline input), "Urutan" (up/down icon buttons), and a
delete action at the far right. 12 populated rows.

Include a visible unsaved-changes state: primary save button enabled, subtle
amber dot next to the title. Keep it dense but airy, 13px text, 8px grid.
All UI copy in Bahasa Indonesia, short and professional.
```

### Prompt 3 — Layar Scan, state berjalan

```text
Screen: scan console for fb-scan-marketplace. Same visual language as the
keyword screen. Desktop 1280px.

Two cards side by side. Left (wider): "Keyword yang diproses" with a checklist
of 12 keyword rows, a "Pilih semua" control, and a "Sertakan file PDF" toggle
at the bottom. Right (narrow): large primary button "Execute", danger button
"Stop", and one short helper line "3 keyword siap diproses".
Below the cards: a thin progress bar with the label "3/12 · iphone bekas",
then a dark monospace log panel (18% of viewport height) with three line
styles — normal, error, system — and a small toolbar for copy and clear.
Status pill in the top bar shows a blue "Scan 3/12" running state.
All UI copy in Bahasa Indonesia.
```

### Prompt 4 — State menunggu verifikasi manual (paling penting)

```text
Same scan console screen, but now the scan is PAUSED waiting for the user to
solve a Facebook security checkpoint in a separate Chrome window.

This state must be impossible to miss. Add an amber banner directly above the
log panel, spanning full width, containing: a warning icon, the title
"Menunggu verifikasi manual di Chrome", the sentence "Selesaikan verifikasi di
jendela Chrome. Scan dilanjutkan otomatis setelahnya.", a live countdown
"04:12", and two buttons: primary "Saya sudah selesai" and ghost "Batalkan".
The progress bar switches to a striped paused style and the status pill turns
amber with "Menunggu kamu". The log keeps appending below, dimmed slightly.
Everything else stays identical to the running state.
```

### Prompt 5 — Layar Hasil Export

```text
Screen: export results for fb-scan-marketplace. Same visual language.
Desktop 1280px.

Toolbar: title "Hasil Export", helper text, secondary button "Muat Ulang",
and a count "8 file".
Table columns: file name (truncated with middle ellipsis), type badge, date,
"Item Baru", size, and actions "Download" + "Preview".
Type badges must be instantly distinguishable: XLSX as a green-tinted chip with
a spreadsheet icon, PDF as a red-tinted chip with a document icon.
Include an empty state with a short explanation and a link back to the Scan tab.
Also show the preview modal in the same frame: compact table with sticky header
for Excel, and an embedded document viewer for PDF, with a close button.
All UI copy in Bahasa Indonesia.
```

---

## Catatan Tambahan per Tool

| Tool | Tambahan yang disarankan |
|---|---|
| **UX Pilot** | Pakai lima prompt pendek di bagian "Varian untuk UX Pilot". Jangan tempel dokumen ini sekaligus — brief panjang membuat tiga layar terkompresi jadi satu. |
| **Penpot AI / Figma Make** | Tambahkan: "Buat 3 artboard 1280×900, satu untuk setiap tab, plus 2 artboard state kritis (scan berjalan dan menunggu verifikasi)." |
| **v0 / Claude** | Tambahkan: "Keluarkan sebagai satu file HTML dengan CSS di dalam `<style>` dan JS di `<script>`." |
| **Desainer manusia** | Ganti bagian "Yang harus kamu hasilkan" dengan: "Buat wireframe abu-abu dulu, lalu 1 eksplorasi visual. Jangan langsung ke high-fidelity." |

## Cara Memakai

1. Salin blok **Prompt Lengkap** ke tool desain.
2. Kalau hasilnya terlalu ramai, tambahkan: *"Kurangi elemen dekoratif. Prioritaskan keterbacaan data."*
3. Kalau hasilnya terlalu polos, tambahkan: *"Naikkan hierarki: perjelas perbedaan antara aksi utama, sekunder, dan destruktif."*
4. Setelah desain disetujui, minta output **design tokens JSON** dan **spesifikasi komponen** — dua itu yang akan dipakai langsung untuk mengubah `public/styles.css`.
