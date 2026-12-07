import type { Page } from 'playwright-core';
import { FACEBOOK_ORIGIN, LIMITS, QUERY_PLACEHOLDER, TIMING } from '../config/index.js';
import { ensureHealthy, type GuardState } from '../browser/guard.js';
import { randomBetween, randomSleep } from '../util/sleep.js';
import { canonicalItemUrl, extractItemId, parseCardText } from '../normalize/index.js';
import { log } from '../util/logger.js';
import { extractCardsInPage } from './extract.js';

export interface RawListing {
  itemId: string;
  title: string;
  price: string;
  location: string;
  url: string;
  /** Teks asli card, disimpan untuk mendiagnosis parser saat struktur berubah. */
  rawText: string;
}

export function buildSearchUrl(template: string, keyword: string): string {
  return template.replace(QUERY_PLACEHOLDER, encodeURIComponent(keyword));
}

export async function scanKeyword(
  page: Page,
  template: string,
  keyword: string,
  guardState: GuardState,
): Promise<RawListing[]> {
  const url = buildSearchUrl(template, keyword);
  log.info(`[${keyword}] membuka halaman hasil pencarian`);

  await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: TIMING.navigationTimeoutMs,
  });
  await ensureHealthy(page, guardState);

  const firstCard = page.locator('a[href*="/marketplace/item/"]').first();
  const appeared = await firstCard
    .waitFor({ state: 'visible', timeout: TIMING.cardWaitTimeoutMs })
    .then(() => true)
    .catch(() => false);

  if (!appeared) {
    log.warn(`[${keyword}] tidak ada card yang muncul. Kemungkinan hasil kosong atau selector berubah.`);
    return [];
  }

  // Scroll bertahap dengan jeda acak. Bukan scrollToBottom instan — pola
  // scroll yang terlalu cepat adalah salah satu sinyal otomatis paling jelas.
  for (let step = 0; step < LIMITS.maxScrollsPerKeyword; step += 1) {
    await page.mouse.wheel(0, randomBetween(900, 1_500));
    await randomSleep(TIMING.scrollPauseMs);

    if ((step + 1) % 2 === 0) {
      await ensureHealthy(page, guardState);
    }
  }

  const cards = await page.evaluate(extractCardsInPage);
  const results: RawListing[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    const absoluteUrl = new URL(card.href, FACEBOOK_ORIGIN).toString();
    const itemId = extractItemId(absoluteUrl);
    if (!itemId || seen.has(itemId)) continue;

    const parsed = parseCardText(card.text);
    if (!parsed.title) continue;

    seen.add(itemId);
    results.push({
      itemId,
      title: parsed.title,
      price: parsed.price,
      location: parsed.location,
      url: canonicalItemUrl(itemId),
      rawText: card.text,
    });
  }

  log.info(`[${keyword}] ${results.length} listing unik terekstrak`);
  return results;
}
