import fs from 'node:fs';
import type { BrowserContext } from 'playwright-core';
import { QUERY_PLACEHOLDER, TEMPLATE_PATH, TIMING } from './config/index.js';
import { DEFAULT_CATEGORY, KEYWORDS } from './config/keywords.js';
import { selectTargets } from './config/selection.js';
import { ensureHealthy, type GuardState } from './browser/guard.js';
import { launchProfile } from './browser/session.js';
import { exportPdf } from './export/pdf.js';
import { exportNewItems } from './export/xlsx.js';
import { scanKeyword } from './scraper/search.js';
import { ListingStore } from './store/db.js';
import { log } from './util/logger.js';
import { randomSleep } from './util/sleep.js';

interface SearchTemplate {
  template: string;
  capturedAt: string;
  locationHint?: string;
  radius?: string | null;
}

/**
 * Stop dari UI dikirim sebagai SIGINT. Yang kita lakukan hanya menutup Chrome;
 * proses utama lalu gagal secara wajar dan tetap mencatat status run ke DB.
 */
let stopRequested = false;
let activeContext: BrowserContext | null = null;

function requestStop(signal: NodeJS.Signals): void {
  if (stopRequested) return;
  stopRequested = true;
  log.warn(`Menerima ${signal} — menutup Chrome dan menghentikan scan.`);
  void activeContext?.close().catch(() => undefined);
}

process.on('SIGINT', () => requestStop('SIGINT'));
process.on('SIGTERM', () => requestStop('SIGTERM'));

function loadTemplate(): SearchTemplate {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(
      `Template pencarian belum ada di ${TEMPLATE_PATH}.\n` +
        'Jalankan "npm run login" terlebih dahulu untuk login dan merekam URL pencarian.',
    );
  }

  const parsed = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8')) as Partial<SearchTemplate>;

  if (!parsed.template || !parsed.template.includes(QUERY_PLACEHOLDER)) {
    throw new Error(
      'Template pencarian tidak valid atau tidak memuat placeholder query. ' +
        'Jalankan ulang "npm run login".',
    );
  }

  return {
    template: parsed.template,
    capturedAt: parsed.capturedAt ?? 'tidak diketahui',
    locationHint: parsed.locationHint,
    radius: parsed.radius ?? null,
  };
}

function parseArgs(argv: string[]): { wantPdf: boolean; only: string[] } {
  let wantPdf = false;
  const only: string[] = [];

  for (const arg of argv) {
    if (arg === '--pdf') {
      wantPdf = true;
      continue;
    }
    if (arg.startsWith('--only=')) {
      const value = arg.slice('--only='.length).trim();
      if (value.length > 0) only.push(value);
    }
  }

  return { wantPdf, only };
}

async function main(): Promise<void> {
  const { wantPdf, only } = parseArgs(process.argv.slice(2));
  const targets = selectTargets(KEYWORDS, only);

  if (targets.length === 0) {
    throw new Error(
      `Tidak ada keyword yang cocok dengan "${only.join(', ')}".\n` +
        `Keyword tersedia: ${KEYWORDS.map((entry) => entry.keyword).join(', ')}`,
    );
  }

  const template = loadTemplate();
  const store = new ListingStore();
  const runId = store.startRun();
  const startedAt = Date.now();

  let keywordsScanned = 0;
  let itemsSeen = 0;
  let newItems = 0;
  let exportedFile: string | null = null;

  log.info(`Template pencarian direkam: ${template.capturedAt}`);
  log.info(`Keyword yang akan diproses: ${targets.length}`);

  try {
    activeContext = await launchProfile();
    const context = activeContext;
    const page = context.pages()[0] ?? (await context.newPage());
    const guardState: GuardState = { pausesUsed: 0 };

    for (const [index, entry] of targets.entries()) {
      if (stopRequested) throw new Error('Dihentikan oleh pengguna.');

      const category = entry.category ?? DEFAULT_CATEGORY;
      log.info(`── Keyword ${index + 1}/${targets.length}: "${entry.keyword}" (${category})`);

      const listings = await scanKeyword(page, template.template, entry.keyword, guardState);
      keywordsScanned += 1;
      itemsSeen += listings.length;

      let freshForKeyword = 0;
      for (const listing of listings) {
        const isNew = store.upsert({
          itemId: listing.itemId,
          title: listing.title,
          price: listing.price,
          location: listing.location,
          category,
          url: listing.url,
          keyword: entry.keyword,
          rawText: listing.rawText,
        });
        if (isNew) {
          newItems += 1;
          freshForKeyword += 1;
        }
      }

      log.info(`   ${listings.length} listing · ${freshForKeyword} baru · total baru ${newItems}`);

      if (stopRequested) throw new Error('Dihentikan oleh pengguna.');

      if (index < targets.length - 1) {
        await randomSleep(TIMING.betweenKeywordsMs);
      }
    }

    // Item ditandai "sudah dilaporkan" hanya setelah file berhasil ditulis.
    // Kalau export gagal, item tetap pending dan muncul di run berikutnya.
    const pending = store.getUnexported();

    if (pending.length > 0) {
      exportedFile = await exportNewItems(pending);
      store.markExported(pending.map((row) => row.itemId));
      log.ok(`Excel ditulis: ${exportedFile}`);

      if (wantPdf) {
        const pdfPath = await exportPdf(pending);
        log.ok(`PDF ditulis: ${pdfPath}`);
      }
    } else {
      log.info('Tidak ada item baru. File export tidak dibuat.');
    }

    store.finishRun(runId, {
      keywordsScanned,
      itemsSeen,
      newItems,
      exportedFile,
      status: 'success',
    });

    const seconds = Math.round((Date.now() - startedAt) / 1000);
    log.ok(
      `Selesai dalam ${seconds} detik · ${keywordsScanned} keyword · ` +
        `${itemsSeen} listing dipindai · ${newItems} item baru · total di database: ${store.countAll()}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(message);
    store.finishRun(runId, {
      keywordsScanned,
      itemsSeen,
      newItems,
      exportedFile,
      status: 'failed',
      note: message,
    });
    process.exitCode = 1;
  } finally {
    await activeContext?.close().catch(() => undefined);
    activeContext = null;
    store.close();
  }
}

main().catch((error: unknown) => {
  log.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
