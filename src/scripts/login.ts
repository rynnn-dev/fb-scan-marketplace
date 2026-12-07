import fs from 'node:fs';
import { ensureHealthy, waitForEnter, type GuardState } from '../browser/guard.js';
import { launchProfile } from '../browser/session.js';
import { DATA_DIR, FACEBOOK_ORIGIN, QUERY_PLACEHOLDER, TEMPLATE_PATH } from '../config/index.js';
import { log } from '../util/logger.js';
import { sleep } from '../util/sleep.js';

/**
 * Setup sekali jalan:
 * 1. Login manual di profil Chrome khusus.
 * 2. Rekam URL hasil pencarian setelah lokasi & radius diatur di UI.
 *
 * Pendekatan rekam-URL dipilih karena parameter radius Marketplace tidak
 * terdokumentasi dan tidak bisa direkonstruksi dengan andal dari kode.
 */
async function main(): Promise<void> {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const context = await launchProfile();

  try {
    const page = context.pages()[0] ?? (await context.newPage());

    log.info('Membuka Facebook. Login manual di jendela Chrome yang terbuka.');
    await page.goto(`${FACEBOOK_ORIGIN}/`, { waitUntil: 'domcontentloaded' });
    await waitForEnter('  Setelah berhasil login dan beranda tampil, tekan Enter... ');

    log.info('Membuka Marketplace untuk validasi sesi.');
    await page.goto(`${FACEBOOK_ORIGIN}/marketplace/`, { waitUntil: 'domcontentloaded' });
    await sleep(3_000);

    const guardState: GuardState = { pausesUsed: 0 };
    await ensureHealthy(page, guardState);

    log.info('Di jendela Chrome: pilih lokasi, atur radius 30 km, lalu jalankan satu pencarian bebas.');
    await waitForEnter('  Setelah halaman hasil pencarian tampil, tekan Enter untuk merekam URL... ');

    const captured = new URL(page.url());

    if (!captured.pathname.includes('/marketplace/') || !captured.searchParams.has('query')) {
      throw new Error(
        'URL yang terekam bukan halaman hasil pencarian Marketplace.\n' +
          'Pastikan kamu benar-benar melakukan pencarian dulu, lalu ulangi "npm run login".',
      );
    }

    captured.searchParams.set('query', QUERY_PLACEHOLDER);

    const payload = {
      template: captured.toString(),
      capturedAt: new Date().toISOString(),
      locationHint: captured.pathname,
      radius: captured.searchParams.get('radius'),
    };

    fs.writeFileSync(TEMPLATE_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

    log.ok(`Template tersimpan di ${TEMPLATE_PATH}`);
    log.info(`Template: ${payload.template}`);
    log.info('Setup selesai. Jalankan "npm run scan" saat kamu butuh data.');
  } finally {
    await context.close().catch(() => undefined);
  }
}

main().catch((error: unknown) => {
  log.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
