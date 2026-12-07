import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './index.js';

export const DEFAULT_CATEGORY = 'Lainnya';
export const MAX_KEYWORDS = 50;
export const MAX_KEYWORD_LENGTH = 120;
export const MAX_CATEGORY_LENGTH = 60;

/**
 * Source of truth keyword ada di JSON, bukan di TypeScript, supaya bisa
 * ditulis oleh UI tanpa menyentuh kode. CLI dan server membaca file yang sama.
 */
export const KEYWORDS_PATH = path.join(ROOT_DIR, 'config', 'keywords.json');

export interface KeywordConfig {
  keyword: string;
  /**
   * Label kategori untuk kolom Excel. Opsional — kalau kosong, dipakai
   * DEFAULT_CATEGORY. Ini mencegah crash saat file diedit manual, karena
   * tsx tidak menjalankan typecheck saat runtime.
   */
  category?: string;
}

const FALLBACK_KEYWORDS: KeywordConfig[] = [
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

/**
 * Validasi ketat: data ini datang dari UI dan dari file yang bisa diedit
 * manual, jadi tidak ada asumsi bentuk yang aman.
 */
export function normalizeKeywords(value: unknown): KeywordConfig[] {
  if (!Array.isArray(value)) {
    throw new Error('Daftar keyword harus berupa array.');
  }
  if (value.length === 0) {
    throw new Error('Minimal harus ada 1 keyword.');
  }
  if (value.length > MAX_KEYWORDS) {
    throw new Error(`Maksimal ${MAX_KEYWORDS} keyword.`);
  }

  const seen = new Set<string>();
  const result: KeywordConfig[] = [];

  value.forEach((item, index) => {
    const position = index + 1;

    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new Error(`Item ke-${position} bukan objek yang valid.`);
    }

    const record = item as Record<string, unknown>;
    const rawKeyword = record['keyword'];

    if (typeof rawKeyword !== 'string') {
      throw new Error(`Keyword pada item ke-${position} harus berupa teks.`);
    }

    const keyword = rawKeyword.trim();

    if (keyword.length === 0) {
      throw new Error(`Keyword pada item ke-${position} kosong.`);
    }
    if (keyword.length > MAX_KEYWORD_LENGTH) {
      throw new Error(`Keyword pada item ke-${position} melebihi ${MAX_KEYWORD_LENGTH} karakter.`);
    }

    const dedupeKey = keyword.toLowerCase();
    if (seen.has(dedupeKey)) {
      throw new Error(`Keyword "${keyword}" muncul lebih dari sekali.`);
    }
    seen.add(dedupeKey);

    const rawCategory = record['category'];
    let category: string | undefined;

    if (rawCategory !== undefined && rawCategory !== null) {
      if (typeof rawCategory !== 'string') {
        throw new Error(`Kategori pada item ke-${position} harus berupa teks.`);
      }
      const trimmed = rawCategory.trim();
      if (trimmed.length > MAX_CATEGORY_LENGTH) {
        throw new Error(`Kategori pada item ke-${position} melebihi ${MAX_CATEGORY_LENGTH} karakter.`);
      }
      if (trimmed.length > 0) category = trimmed;
    }

    result.push(category ? { keyword, category } : { keyword });
  });

  return result;
}

/** File hilang = wajar (pertama kali). File rusak = error yang harus dilaporkan. */
export function readKeywords(filePath: string = KEYWORDS_PATH): KeywordConfig[] {
  let raw: string;

  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return FALLBACK_KEYWORDS.map((entry) => ({ ...entry }));
    }
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`File ${filePath} bukan JSON yang valid.`);
  }

  return normalizeKeywords(parsed);
}

/** Penulisan atomik: tulis ke file sementara lalu rename, supaya file tidak setengah jadi. */
export function writeKeywords(value: unknown, filePath: string = KEYWORDS_PATH): KeywordConfig[] {
  const normalized = normalizeKeywords(value);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  fs.renameSync(temporary, filePath);

  return normalized;
}

export const KEYWORDS: KeywordConfig[] = readKeywords();
