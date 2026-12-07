import os from 'node:os';
import path from 'node:path';

/** Akar proyek, dipakai sebagai basis semua path relatif. */
export const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');

/**
 * Profil Chrome terpisah dari profil harian.
 * Alasan: Chrome mengunci direktori profil saat berjalan, dan sejak Chrome 136
 * remote debugging diabaikan pada profil default. Profil terpisah menghindari
 * kedua masalah sekaligus tanpa perlu menembus kontrol keamanan Chrome.
 */
export const PROFILE_DIR = path.join(os.homedir(), '.fb-scan-chrome');

export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const EXPORT_DIR = path.join(ROOT_DIR, 'exports');
export const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
export const DB_PATH = path.join(DATA_DIR, 'fb-scan.db');
export const TEMPLATE_PATH = path.join(DATA_DIR, 'search-template.json');
export const LOG_PATH = path.join(DATA_DIR, 'run.log');

/**
 * Template URL hasil rekaman saat setup. Placeholder diganti per keyword.
 */
export const QUERY_PLACEHOLDER = '__QUERY__';

export const FACEBOOK_ORIGIN = 'https://www.facebook.com';

/**
 * Semua jeda memakai rentang acak, bukan nilai tetap. Ritme yang presisi
 * adalah sinyal otomatis yang paling mudah dideteksi.
 */
export const TIMING = {
  betweenKeywordsMs: [20_000, 60_000] as [number, number],
  scrollPauseMs: [1_500, 3_500] as [number, number],
  navigationTimeoutMs: 45_000,
  cardWaitTimeoutMs: 20_000,
};

export const LIMITS = {
  maxScrollsPerKeyword: 5,
  maxHumanPauses: 3,
};
