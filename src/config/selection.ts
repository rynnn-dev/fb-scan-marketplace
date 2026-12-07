import type { KeywordConfig } from './keywords.js';

/**
 * Memilih keyword yang akan diproses.
 *
 * Aturan:
 * - Nilai yang persis sama dengan keyword terdaftar diperlakukan sebagai exact
 *   match. Tujuannya agar memilih "sepeda" tidak ikut menarik "sepeda lipat".
 * - Nilai lain diperlakukan sebagai substring, supaya `--only=iphone` tetap
 *   nyaman dipakai dari CLI.
 * - Urutan hasil selalu mengikuti urutan daftar, bukan urutan argumen, karena
 *   urutan menentukan keyword mana yang selesai lebih dulu.
 */
export function selectTargets(all: KeywordConfig[], only: string[]): KeywordConfig[] {
  if (only.length === 0) return all;

  const exact = new Set(only.filter((value) => all.some((entry) => entry.keyword === value)));
  const fuzzy = only.filter((value) => !exact.has(value)).map((value) => value.toLowerCase());

  return all.filter(
    (entry) =>
      exact.has(entry.keyword) ||
      fuzzy.some((term) => entry.keyword.toLowerCase().includes(term)),
  );
}
