import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import type { Page } from 'playwright-core';
import { LIMITS } from '../config/index.js';
import { log } from '../util/logger.js';

export type BlockReason = 'login' | 'checkpoint' | 'captcha' | 'suspended' | 'unavailable';

export interface GuardState {
  pausesUsed: number;
}

const LABEL: Record<BlockReason, string> = {
  login: 'sesi login tidak valid / dinding login',
  checkpoint: 'checkpoint keamanan Facebook',
  captcha: 'CAPTCHA',
  suspended: 'akun dibatasi atau ditangguhkan',
  unavailable: 'halaman gagal dimuat',
};

export async function waitForEnter(prompt: string): Promise<void> {
  const rl = readline.createInterface({ input, output });
  try {
    await rl.question(prompt);
  } finally {
    rl.close();
  }
}

async function safeCount(page: Page, selector: string): Promise<number> {
  try {
    return await page.locator(selector).count();
  } catch {
    return 0;
  }
}

/**
 * Mendeteksi kondisi yang berarti halaman tidak bisa diproses.
 * Sengaja TIDAK mencoba melewati apa pun — hanya melaporkan.
 */
export async function detectBlock(page: Page): Promise<BlockReason | null> {
  const url = page.url();

  if (url.includes('/checkpoint')) return 'checkpoint';
  if (/\/(login|recover)(\/|\?|$)/.test(url)) return 'login';
  if ((await safeCount(page, '#login_form')) > 0) return 'login';
  if ((await safeCount(page, 'iframe[src*="captcha"], div[data-testid="captcha"]')) > 0) {
    return 'captcha';
  }

  const body = await page
    .locator('body')
    .innerText({ timeout: 3_000 })
    .catch(() => '');

  // Batas panjang membuat pengecekan ini tidak salah tuduh pada halaman hasil
  // pencarian yang panjang (judul listing bisa memuat kata apa saja).
  if (body.length > 0 && body.length < 5_000) {
    if (/your account (has been )?suspended|akun anda (telah )?dinonaktifkan|ditangguhkan/i.test(body)) {
      return 'suspended';
    }
    if (/something went wrong|coba lagi nanti|tidak dapat memuat/i.test(body)) {
      return 'unavailable';
    }
  }

  return null;
}

/**
 * Menjeda eksekusi dan menyerahkan penyelesaian ke manusia.
 * Ini bukan bypass: script tidak pernah mencoba menembus verifikasi.
 */
export async function ensureHealthy(page: Page, state: GuardState): Promise<void> {
  let reason = await detectBlock(page);

  while (reason) {
    if (state.pausesUsed >= LIMITS.maxHumanPauses) {
      throw new Error(
        `Terdeteksi ${LABEL[reason]} dan batas jeda manual ` +
          `(${LIMITS.maxHumanPauses}x) sudah tercapai. Run dihentikan agar tidak memicu pembatasan.`,
      );
    }

    state.pausesUsed += 1;
    log.warn(`Terdeteksi ${LABEL[reason]}.`);
    log.warn('Script tidak akan mencoba melewati ini. Selesaikan manual di jendela Chrome.');

    await waitForEnter('  Setelah selesai, tekan Enter untuk melanjutkan... ');
    await page.waitForTimeout(2_500);

    reason = await detectBlock(page);
  }
}
