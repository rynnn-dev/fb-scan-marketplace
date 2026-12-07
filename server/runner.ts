import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import type { Request, Response } from 'express';
import { ROOT_DIR, TEMPLATE_PATH } from '../src/config/index.js';

export interface LogEntry {
  at: string;
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
}

export interface ScanStatus {
  running: boolean;
  /** True saat scan berhenti menunggu pengguna menyelesaikan verifikasi di Chrome. */
  waiting: boolean;
  startedAt: string | null;
  selected: string[];
  pdf: boolean;
  exitCode: number | null;
  error: string | null;
  progress: { current: number; total: number; keyword: string } | null;
  templateExists: boolean;
}

export interface StartResult {
  ok: boolean;
  status: number;
  error?: string;
}

const MAX_LOG_LINES = 500;
const KILL_GRACE_MS = 10_000;
const HEARTBEAT_MS = 20_000;
const ANSI_RE = /\x1b\[[0-9;]*m/g;
const PROGRESS_RE = /── Keyword (\d+)\/(\d+): "(.+?)"/;

function stripAnsi(value: string): string {
  return value.replace(ANSI_RE, '');
}

/**
 * Menjalankan scanner sebagai proses anak, bukan in-process.
 *
 * Alasan: `run.ts` membuka Chrome dan bisa memakan waktu belasan menit.
 * Kalau dijalankan in-process, satu error tak tertangkap akan mematikan UI,
 * dan tidak ada cara bersih untuk menghentikannya di tengah jalan.
 */
export class ScanRunner {
  private child: ChildProcess | null = null;
  private readonly ring: LogEntry[] = [];
  private readonly clients = new Set<Response>();
  private readonly buffers: Record<'stdout' | 'stderr', string> = { stdout: '', stderr: '' };
  private readonly heartbeat: NodeJS.Timeout;
  private running = false;
  private waiting = false;
  private startedAt: string | null = null;
  private selected: string[] = [];
  private pdf = false;
  private exitCode: number | null = null;
  private error: string | null = null;
  private progress: ScanStatus['progress'] = null;

  constructor() {
    this.heartbeat = setInterval(() => this.broadcast(': ping\n\n'), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  getStatus(): ScanStatus {
    return {
      running: this.running,
      waiting: this.waiting,
      startedAt: this.startedAt,
      selected: [...this.selected],
      pdf: this.pdf,
      exitCode: this.exitCode,
      error: this.error,
      progress: this.progress,
      templateExists: fs.existsSync(TEMPLATE_PATH),
    };
  }

  start(keywords: string[], pdf: boolean): StartResult {
    if (this.running) {
      return { ok: false, status: 409, error: 'Scan lain sedang berjalan.' };
    }
    if (!fs.existsSync(TEMPLATE_PATH)) {
      return {
        ok: false,
        status: 412,
        error: 'Template pencarian belum ada. Jalankan "npm run login" terlebih dahulu.',
      };
    }

    const args = ['--disable-warning=ExperimentalWarning', '--import', 'tsx', 'src/run.ts'];
    if (pdf) args.push('--pdf');
    for (const keyword of keywords) args.push(`--only=${keyword}`);

    this.ring.length = 0;
    this.buffers.stdout = '';
    this.buffers.stderr = '';
    this.running = true;
    this.startedAt = new Date().toISOString();
    this.selected = [...keywords];
    this.pdf = pdf;
    this.exitCode = null;
    this.error = null;
    this.progress = null;
    this.waiting = false;

    this.push('system', `Run dimulai · ${keywords.length} keyword · PDF ${pdf ? 'aktif' : 'nonaktif'}`);
    this.broadcast(`event: state\ndata: ${JSON.stringify(this.getStatus())}\n\n`);

    try {
      const child = spawn(process.execPath, args, {
        cwd: ROOT_DIR,
        env: { ...process.env, FB_SCAN_NONINTERACTIVE: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      this.child = child;
      child.stdout?.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout?.on('data', (chunk: string) => this.consume(chunk, 'stdout'));
      child.stderr?.on('data', (chunk: string) => this.consume(chunk, 'stderr'));

      child.on('error', (spawnError: Error) => {
        this.error = `Gagal menjalankan proses: ${spawnError.message}`;
        this.push('system', this.error);
        this.finish(null);
      });

      child.on('exit', (code, signal) => {
        this.push('system', `Proses selesai · exit ${code ?? '-'}${signal ? ` · ${signal}` : ''}`);
        if (code !== 0 && !this.error) {
          this.error = signal ? `Dihentikan (${signal}).` : `Proses keluar dengan kode ${code}.`;
        }
        this.finish(code);
      });

      return { ok: true, status: 202 };
    } catch (spawnError) {
      const message = spawnError instanceof Error ? spawnError.message : String(spawnError);
      this.error = message;
      this.running = false;
      this.child = null;
      this.push('system', `Gagal memulai: ${message}`);
      return { ok: false, status: 500, error: message };
    }
  }

  stop(): boolean {
    if (!this.child || !this.running) return false;

    this.push('system', 'Permintaan stop diterima. Menunggu proses berhenti...');
    this.child.kill('SIGINT');

    const target = this.child;
    const timer = setTimeout(() => {
      if (this.child === target) {
        this.push('system', 'Proses tidak berhenti dalam 10 detik, memaksa SIGKILL.');
        target.kill('SIGKILL');
      }
    }, KILL_GRACE_MS);
    timer.unref();

    return true;
  }

  attach(req: Request, res: Response): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(': connected\n\n');
    for (const entry of this.ring) {
      res.write(`data: ${JSON.stringify(entry)}\n\n`);
    }

    this.clients.add(res);
    req.on('close', () => {
      this.clients.delete(res);
    });
  }

  shutdown(): void {
    clearInterval(this.heartbeat);
    this.child?.kill('SIGINT');
    this.child = null;
    this.running = false;
    for (const client of this.clients) {
      try {
        client.end();
      } catch {
        // koneksi mungkin sudah tertutup
      }
    }
    this.clients.clear();
  }

  private consume(chunk: string, stream: 'stdout' | 'stderr'): void {
    const combined = this.buffers[stream] + chunk;
    const lines = combined.split('\n');
    this.buffers[stream] = lines.pop() ?? '';

    for (const line of lines) {
      this.push(stream, line);
    }
  }

  private push(stream: LogEntry['stream'], rawLine: string): void {
    const line = stripAnsi(rawLine).replace(/\r$/, '');
    if (line.length === 0) return;

    // Penanda internal dari guard: mengubah status tanpa mengotori panel log.
    if (line.includes('[STATE] verification_waiting')) {
      this.waiting = true;
      this.broadcast(`event: state\ndata: ${JSON.stringify(this.getStatus())}\n\n`);
      return;
    }
    if (line.includes('[STATE] verification_resumed')) {
      this.waiting = false;
      this.broadcast(`event: state\ndata: ${JSON.stringify(this.getStatus())}\n\n`);
      return;
    }

    const entry: LogEntry = { at: new Date().toISOString(), stream, line };
    this.ring.push(entry);
    if (this.ring.length > MAX_LOG_LINES) this.ring.shift();

    const progress = PROGRESS_RE.exec(line);
    if (progress) {
      this.progress = {
        current: Number(progress[1]),
        total: Number(progress[2]),
        keyword: progress[3] ?? '',
      };
    }

    this.broadcast(`data: ${JSON.stringify(entry)}\n\n`);
  }

  private finish(code: number | null): void {
    this.running = false;
    this.waiting = false;
    this.exitCode = code;
    this.child = null;
    this.progress = null;

    this.broadcast(
      `event: end\ndata: ${JSON.stringify({
        exitCode: code,
        error: this.error,
      })}\n\n`,
    );
    this.broadcast(`event: state\ndata: ${JSON.stringify(this.getStatus())}\n\n`);
  }

  private broadcast(payload: string): void {
    for (const client of this.clients) {
      if (client.writableEnded) {
        this.clients.delete(client);
        continue;
      }
      try {
        client.write(payload);
      } catch {
        this.clients.delete(client);
      }
    }
  }
}
