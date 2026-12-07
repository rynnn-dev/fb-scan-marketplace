/**
 * Daftar keyword pencarian beserta kategori kasarnya.
 *
 * Kategori di sini BUKAN diambil dari Facebook — halaman hasil pencarian tidak
 * menyediakan breadcrumb kategori. Nilai ini diinferensi dari keyword supaya
 * tidak perlu membuka halaman detail tiap listing (yang akan melipatgandakan
 * jumlah request).
 *
 * Tambah/kurangi baris di sini kapan saja; tidak perlu mengubah kode lain.
 */
export const DEFAULT_CATEGORY = 'Lainnya';

export interface KeywordConfig {
  keyword: string;
  /**
   * Label kategori untuk kolom Excel. Boleh dikosongkan — kalau kosong,
   * dipakai DEFAULT_CATEGORY. Ini mencegah crash saat file diedit manual,
   * karena tsx tidak menjalankan typecheck saat runtime.
   */
  category?: string;
}

export const KEYWORDS: KeywordConfig[] = [
  { keyword: 'iphone bekas', category: 'Elektronik' },
  { keyword: 'laptop bekas', category: 'Elektronik' },
  { keyword: 'kamera bekas', category: 'Elektronik' },
  { keyword: 'monitor bekas', category: 'Elektronik' },
  { keyword: 'playstation bekas', category: 'Gaming' },
  { keyword: 'sepeda bekas', category: 'Olahraga' },
  { keyword: 'sepeda lipat', category: 'Olahraga' },
  { keyword: 'meja kayu bekas', category: 'Furnitur' },
  { keyword: 'kursi bekas', category: 'Furnitur' },
  { keyword: 'kulkas bekas', category: 'Elektronik Rumah Tangga' },
  { keyword: 'mesin cuci bekas', category: 'Elektronik Rumah Tangga' },
  { keyword: 'genset bekas', category: 'Peralatan' },
];
