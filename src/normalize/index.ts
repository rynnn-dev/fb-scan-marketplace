export interface ParsedCard {
  price: string;
  title: string;
  location: string;
}

const ITEM_ID_RE = /\/marketplace\/item\/(\d+)/;

/** Harga Facebook selalu diawali simbol mata uang, atau kata free/gratis. */
const PRICE_RE = /^(rp\.?\s?[\d.,]+|idr\s?[\d.,]+|\$[\d.,]+|free|gratis)$/i;

/** Baris metadata yang bukan bagian dari judul/harga/lokasi. */
const NOISE_RE = /^(sponsored|bersponsor|disponsori|listed\s.*ago|ditambahkan\s.*lalu|·|-)$/i;

export function cleanText(input: string): string {
  return input
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(input: string, max: number): string {
  return input.length <= max ? input : `${input.slice(0, max - 1).trimEnd()}…`;
}

export function extractItemId(url: string): string | null {
  return ITEM_ID_RE.exec(url)?.[1] ?? null;
}

export function canonicalItemUrl(itemId: string): string {
  return `https://www.facebook.com/marketplace/item/${itemId}`;
}

export function isPriceLine(text: string): boolean {
  return PRICE_RE.test(text.trim());
}

/**
 * Card Marketplace tidak punya struktur DOM yang stabil — class name di-hash
 * dan berubah tiap deploy. Yang relatif awet adalah urutan teks di dalam
 * anchor: harga, judul, lokasi. Karena itu parsing berbasis baris teks,
 * dengan fallback kalau harga tidak ditemukan.
 */
export function parseCardText(raw: string): ParsedCard {
  const lines = raw
    .split('\n')
    .map(cleanText)
    .filter((line) => line.length > 0 && !NOISE_RE.test(line));

  if (lines.length === 0) {
    return { price: '', title: '', location: '' };
  }

  const priceIndex = lines.findIndex(isPriceLine);

  if (priceIndex >= 0) {
    return {
      price: lines[priceIndex] ?? '',
      title: truncate(lines[priceIndex + 1] ?? '', 300),
      location: truncate(lines[priceIndex + 2] ?? '', 120),
    };
  }

  return {
    price: '',
    title: truncate(lines[0] ?? '', 300),
    location: truncate(lines[1] ?? '', 120),
  };
}
