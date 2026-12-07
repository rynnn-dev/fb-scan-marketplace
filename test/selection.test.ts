import assert from 'node:assert/strict';
import { selectTargets } from '../src/config/selection.js';
import type { KeywordConfig } from '../src/config/keywords.js';

const all: KeywordConfig[] = [
  { keyword: 'iphone bekas', category: 'Elektronik' },
  { keyword: 'iphone 12', category: 'Elektronik' },
  { keyword: 'sepeda', category: 'Olahraga' },
  { keyword: 'sepeda lipat', category: 'Olahraga' },
  { keyword: 'motor bekas', category: 'Otomotif' },
  { keyword: 'sparepart motor', category: 'Otomotif' },
];

const names = (entries: KeywordConfig[]): string[] => entries.map((entry) => entry.keyword);

let failures = 0;

function check(name: string, actual: string[], expected: string[]): void {
  try {
    assert.deepEqual(actual, expected);
    console.log(`  ok   ${name}`);
  } catch {
    failures += 1;
    console.error(`  FAIL ${name} — dapat ${JSON.stringify(actual)}, harusnya ${JSON.stringify(expected)}`);
  }
}

check('tanpa filter → semua keyword', names(selectTargets(all, [])), names(all));

check(
  'exact match tidak menarik keyword lain yang mirip',
  names(selectTargets(all, ['sepeda'])),
  ['sepeda'],
);

check(
  'exact match di tengah daftar',
  names(selectTargets(all, ['sepeda lipat'])),
  ['sepeda lipat'],
);

check(
  'substring menarik semua yang cocok',
  names(selectTargets(all, ['motor'])),
  ['motor bekas', 'sparepart motor'],
);

check(
  'beberapa nilai sekaligus',
  names(selectTargets(all, ['sepeda', 'motor'])),
  ['sepeda', 'motor bekas', 'sparepart motor'],
);

check(
  'urutan hasil mengikuti daftar, bukan argumen',
  names(selectTargets(all, ['motor', 'sepeda'])),
  ['sepeda', 'motor bekas', 'sparepart motor'],
);

check('case-insensitive untuk substring', names(selectTargets(all, ['IPHONE'])), [
  'iphone bekas',
  'iphone 12',
]);

check('nilai tidak dikenal → kosong', names(selectTargets(all, ['tidak ada'])), []);

check('exact dan substring bercampur', names(selectTargets(all, ['sepeda', 'sparepart'])), [
  'sepeda',
  'sparepart motor',
]);

if (failures > 0) {
  console.error(`\n${failures} test gagal.`);
  process.exit(1);
}

console.log('\nSemua test selection lulus.');
