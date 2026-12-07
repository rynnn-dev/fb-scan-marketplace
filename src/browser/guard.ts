import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import type { Page } from 'playwright-core';
import { LIMITS } from '../config/index.js';
import { log } from '../util/logger.js';
import { sleep } from '../util/sleep.js';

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

/** Timeout total menunggu manusia menyelesaikan verifikasi di mode non-interaktif. */
const WAIT_TIMEOUT_MS = 5 * 60 * 1_000;
const WAIT_POLL_MS = 5_000;

export async function waitForEnter(prompt: string): Promise<void> {
  const rl = readline.createInterface({ input, output });
  try {
    await rl.question(prompt);
  } finally {
    rl.close();
  }
}

export function isNonInteractive(): boolean {
  return process.env['FB_SCAN_NONINTERACTIVE'] === '1';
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

function assertPauseBudget(state: GuardState, reason: BlockReason): void {
  if (state.pausesUsed >= LIMITS.maxHumanPauses) {
    throw new Error(
      `Terdeteksi ${LABEL[reason]} dan batas jeda manual ` +
        `(${LIMITS.maxHumanPauses}x) sudah tercapai. Run dihentikan agar tidak memicu pembatasan.`,
    );
  }
  state.pausesUsed += 1;
}

/**
 * Mode UI: proses tidak punya stdin untuk menekan Enter, jadi kita memantau
 * halaman sampai manusia menyelesaikan verifikasi di jendela Chrome.
 * Tetap bukan bypass — tidak ada upaya menembus apa pun.
 */
async function waitForUnblock(page: Page, state: GuardState, reason: BlockReason): Promise<void> {
  assertPauseBudget(state, reason);

  // Penanda mesin: dibaca runner untuk menyalakan indikator di UI.
  // Tidak ditampilkan ke pengguna karena difilter oleh runner.
  log.info('[STATE] verification_waiting');
  log.warn(`Terdeteksi ${LABEL[reason]}.`);
  log.warn('Selesaikan verifikasi di jendela Chrome. Script menunggu (maks 5 menit).');

  let waited = 0;
  let current: BlockReason | null = reason;

  while (current) {
    if (waited >= WAIT_TIMEOUT_MS) {
      throw new Error(
        `Terdeteksi ${LABEL[current]} dan tidak terselesaikan dalam 5 menit. Run dihentikan.`,
      );
    }

    await sleep(WAIT_POLL_MS);
    waited += WAIT_POLL_MS;

    try {
      current = await detectBlock(page);
    } catch {
      throw new Error('Halaman ditutup saat menunggu verifikasi. Run dihentikan.');
    }
  }

  log.info('[STATE] verification_resumed');
  log.ok('Verifikasi selesai, melanjutkan scan.');
}

export async function ensureHealthy(page: Page, state: GuardState): Promise<void> {
  const reason = await detectBlock(page);
  if (!reason) return;

  if (isNonInteractive()) {
    await waitForUnblock(page, state, reason);
    return;
  }

  let current: BlockReason | null = reason;

  while (current) {
    assertPauseBudget(state, current);
    log.info('[STATE] verification_waiting');
    log.warn(`Terdeteksi ${LABEL[current]}.`);
    log.warn('Script tidak akan mencoba melewati ini. Selesaikan manual di jendela Chrome.');

    await waitForEnter('  Setelah selesai, tekan Enter untuk melanjutkan... ');
    await page.waitForTimeout(2_500);

    current = await detectBlock(page);
  }

  log.info('[STATE] verification_resumed');
}
