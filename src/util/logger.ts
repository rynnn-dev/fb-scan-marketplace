import fs from 'node:fs';
import { DATA_DIR, LOG_PATH } from '../config/index.js';

fs.mkdirSync(DATA_DIR, { recursive: true });

type Level = 'INFO' | 'WARN' | 'ERROR' | 'OK';

const COLOR: Record<Level, string> = {
  INFO: '\x1b[36m',
  WARN: '\x1b[33m',
  ERROR: '\x1b[31m',
  OK: '\x1b[32m',
};
const RESET = '\x1b[0m';

function write(level: Level, message: string): void {
  const line = `[${new Date().toISOString()}] ${level.padEnd(5)} ${message}`;
  console.log(`${COLOR[level]}${line}${RESET}`);
  try {
    fs.appendFileSync(LOG_PATH, `${line}\n`, 'utf8');
  } catch {
    // Logging ke file tidak boleh menggagalkan proses utama.
  }
}

export const log = {
  info: (m: string) => write('INFO', m),
  warn: (m: string) => write('WARN', m),
  error: (m: string) => write('ERROR', m),
  ok: (m: string) => write('OK', m),
};
