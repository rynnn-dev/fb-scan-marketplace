export interface ExtractedCard {
  href: string;
  text: string;
}

/**
 * Fungsi ini dieksekusi DI DALAM browser lewat page.evaluate().
 *
 * Aturan keras: tidak boleh mereferensikan variabel/fungsi dari scope modul.
 * Playwright menyerialisasikan fungsi ini apa adanya, jadi semua dependensi
 * harus berada di dalam body fungsi.
 */
export function extractCardsInPage(): ExtractedCard[] {
  const anchors = Array.from(document.querySelectorAll('a[href*="/marketplace/item/"]'));
  const seen = new Set<string>();
  const result: ExtractedCard[] = [];

  for (const anchor of anchors) {
    const href = anchor.getAttribute('href') ?? '';
    const match = /\/marketplace\/item\/(\d+)/.exec(href);
    const itemId = match ? match[1] : null;
    if (!itemId || seen.has(itemId)) continue;

    const text = (anchor as HTMLElement).innerText ?? '';
    if (!text.trim()) continue;

    seen.add(itemId);
    result.push({ href, text });
  }

  return result;
}
