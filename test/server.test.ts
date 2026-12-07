import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/app.js';
import type { ScanRunner } from '../server/runner.js';

type FetchInit = NonNullable<Parameters<typeof fetch>[1]>;

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-scan-ui-'));
const configPath = path.join(tempDir, 'keywords.json');
const exportDir = path.join(tempDir, 'exports');
fs.mkdirSync(exportDir, { recursive: true });

const app = createApp({ configPath, exportDir, runsProvider: () => [] });
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve) => server.once('listening', resolve));

const address = server.address() as AddressInfo;
const base = `http://127.0.0.1:${address.port}`;

let failures = 0;

function check(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function request(
  pathname: string,
  init: FetchInit = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${base}${pathname}`, init);
  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  return { status: response.status, body };
}

const headers = { 'Content-Type': 'application/json', 'X-FB-Scan': '1' };

try {
  // 1. Fallback keyword terbaca saat file belum ada
  const initial = await request('/api/keywords');
  check('GET /api/keywords → 200', initial.status === 200);
  check(
    'fallback berisi 12 keyword',
    Array.isArray(initial.body['keywords']) && (initial.body['keywords'] as unknown[]).length === 12,
  );

  // 2. Proteksi CSRF
  const noHeader = await request('/api/keywords', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords: [{ keyword: 'uji' }] }),
  });
  check('PUT tanpa X-FB-Scan → 403', noHeader.status === 403);

  // 3. Validasi input
  const empty = await request('/api/keywords', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ keywords: [] }),
  });
  check('PUT array kosong → 400', empty.status === 400);

  const duplicate = await request('/api/keywords', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ keywords: [{ keyword: 'sepeda' }, { keyword: 'Sepeda' }] }),
  });
  check('PUT keyword duplikat → 400', duplicate.status === 400);

  // 4. Simpan valid
  const saved = await request('/api/keywords', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ keywords: [{ keyword: 'sepeda lipat', category: 'Olahraga' }] }),
  });
  check('PUT valid → 200', saved.status === 200);
  check('file config tertulis', fs.existsSync(configPath));

  const stored = JSON.parse(fs.readFileSync(configPath, 'utf8')) as unknown[];
  check('isi file sesuai', stored.length === 1);

  // 5. Scan tanpa header ditolak
  const scanNoHeader = await request('/api/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  check('POST /api/scan tanpa header → 403', scanNoHeader.status === 403);

  // 6. Scan tanpa template → 412, bukan crash
  const scanNoTemplate = await request('/api/scan', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  check('scan tanpa template → 412', scanNoTemplate.status === 412, `status ${scanNoTemplate.status}`);

  // 7. Path traversal ditolak
  const traversal = await request('/api/exports/..%2F..%2Fetc%2Fpasswd/download');
  check('path traversal → 404', traversal.status === 404, `status ${traversal.status}`);

  // 8. Daftar export kosong
  const exportsList = await request('/api/exports');
  check('GET /api/exports → 200', exportsList.status === 200);
  check(
    'daftar export kosong',
    Array.isArray(exportsList.body['exports']) && (exportsList.body['exports'] as unknown[]).length === 0,
  );

  // 9. Status scan tersedia
  const status = await request('/api/scan/status');
  check('GET /api/scan/status → 200', status.status === 200);
  check('status melaporkan template tidak ada', status.body['templateExists'] === false);
} finally {
  (app.locals['runner'] as ScanRunner).shutdown();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} test gagal.`);
  process.exit(1);
}

console.log('\nSemua test server lulus.');
