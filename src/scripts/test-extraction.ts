import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { extractCardsInPage } from '../scraper/extract.js';
import { extractItemId, parseCardText } from '../normalize/index.js';

/**
 * Menguji ekstraksi DOM terhadap fixture lokal — bukan Facebook.
 * Tujuannya agar iterasi pengembangan tidak membebani akun dengan request.
 */
const fixturePath = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'fixtures',
  'cards.sample.html',
);

const html = fs.readFileSync(fixturePath, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'domcontentloaded' });

  const cards = await page.evaluate(extractCardsInPage);

  assert.equal(cards.length, 2, 'harus ada 2 card unik yang valid');

  const first = cards[0];
  assert.ok(first, 'card pertama harus ada');
  const firstId = extractItemId(first.href);
  assert.equal(firstId, '111111');

  const firstParsed = parseCardText(first.text);
  assert.equal(firstParsed.price, 'Rp 4.500.000');
  assert.equal(firstParsed.title, 'iPhone 12 128GB Fullset');
  assert.equal(firstParsed.location, 'Bandung, Jawa Barat');

  const second = cards[1];
  assert.ok(second, 'card kedua harus ada');
  const secondParsed = parseCardText(second.text);
  assert.equal(secondParsed.title, 'Sepeda Lipat Pacific');

  console.log('  ok   ekstraksi card dari fixture DOM');
  console.log('\nSemua test extraction lulus.');
} finally {
  await browser.close();
}
