import fs from 'node:fs';
import { chromium, type BrowserContext } from 'playwright-core';
import { PROFILE_DIR } from '../config/index.js';

/**
 * Membuka Chrome asli (bukan Chromium bawaan Playwright) dengan profil
 * terpisah. Tidak ada flag stealth, tidak ada penyembunyian otomatis —
 * apa yang dijalankan adalah browser biasa dengan sesi login biasa.
 */
export async function launchProfile(): Promise<BrowserContext> {
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  try {
    return await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: 'chrome',
      headless: false,
      viewport: null,
      locale: 'id-ID',
      args: ['--start-maximized'],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (/SingletonLock|ProcessSingleton|profile.*(in use|locked)/i.test(message)) {
      throw new Error(
        `Profil Chrome di ${PROFILE_DIR} masih dipakai proses lain.\n` +
          'Tutup semua jendela Chrome hasil scan sebelumnya, lalu jalankan ulang.',
      );
    }

    if (/channel.*chrome|Executable doesn't exist|chrome.*not found/i.test(message)) {
      throw new Error(
        'Google Chrome tidak ditemukan. Script ini memakai Chrome asli, bukan Chromium bawaan Playwright.\n' +
          'Install Chrome terlebih dahulu, lalu jalankan ulang.',
      );
    }

    throw error;
  }
}
