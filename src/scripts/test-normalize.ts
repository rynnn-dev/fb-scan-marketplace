import assert from 'node:assert/strict';
import {
  canonicalItemUrl,
  cleanText,
  extractItemId,
  parseCardText,
  truncate,
} from '../normalize/index.js';

let failures = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  FAIL ${name}`);
    console.error(error instanceof Error ? `       ${error.message}` : error);
  }
}

console.log('normalize.parseCardText');

test('memisahkan harga, judul, dan lokasi', () => {
  const result = parseCardText('Rp 4.500.000\niPhone 12 128GB Fullset\nBandung, Jawa Barat');
  assert.equal(result.price, 'Rp 4.500.000');
  assert.equal(result.title, 'iPhone 12 128GB Fullset');
  assert.equal(result.location, 'Bandung, Jawa Barat');
});

test('tetap benar saat harga tidak ada', () => {
  const result = parseCardText('Sepeda Lipat Pacific\nCimahi');
  assert.equal(result.price, '');
  assert.equal(result.title, 'Sepeda Lipat Pacific');
  assert.equal(result.location, 'Cimahi');
});

test('mengabaikan baris noise', () => {
  const result = parseCardText('Sponsored\nRp 350.000\nKamera Canon EOS\nDikirim dari Bandung');
  assert.equal(result.price, 'Rp 350.000');
  assert.equal(result.title, 'Kamera Canon EOS');
  assert.equal(result.location, 'Dikirim dari Bandung');
});

test('mengembalikan objek kosong untuk teks kosong', () => {
  assert.deepEqual(parseCardText('   \n\n  '), { price: '', title: '', location: '' });
});

test('mendukung harga gratis', () => {
  const result = parseCardText('Gratis\nKursi Kayu Lama\nJakarta');
  assert.equal(result.price, 'Gratis');
  assert.equal(result.title, 'Kursi Kayu Lama');
});

console.log('normalize.extractItemId');

test('mengambil id dari URL dengan query string', () => {
  assert.equal(extractItemId('https://www.facebook.com/marketplace/item/123456/?ref=search'), '123456');
});

test('mengembalikan null untuk URL non-listing', () => {
  assert.equal(extractItemId('https://www.facebook.com/marketplace/category/123'), null);
});

test('membentuk URL kanonik', () => {
  assert.equal(
    canonicalItemUrl('123456'),
    'https://www.facebook.com/marketplace/item/123456',
  );
});

console.log('normalize.cleanText / truncate');

test('merapikan whitespace dan zero-width character', () => {
  assert.equal(cleanText('  iPhone\u200B   12  '), 'iPhone 12');
});

test('memotong teks panjang dengan elipsis', () => {
  const result = truncate('a'.repeat(20), 10);
  assert.equal(result.length, 10);
  assert.ok(result.endsWith('…'));
});

if (failures > 0) {
  console.error(`\n${failures} test gagal.`);
  process.exit(1);
}

console.log('\nSemua test normalize lulus.');
