import { createApp } from './app.js';
import type { ScanRunner } from './runner.js';

const port = Number(process.env['PORT'] ?? 8787);
const app = createApp();
const runner = app.locals['runner'] as ScanRunner;

const server = app.listen(port, '127.0.0.1', () => {
  console.log('');
  console.log('  fb-scan-marketplace — UI lokal');
  console.log(`  http://127.0.0.1:${port}`);
  console.log('');
  console.log('  Tekan Ctrl+C untuk berhenti.');
  console.log('');
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} sudah dipakai. Hentikan proses lain atau jalankan dengan PORT=8788 npm run ui`,
    );
  } else {
    console.error(error.message);
  }
  process.exit(1);
});

let closing = false;

function shutdown(signal: string): void {
  if (closing) return;
  closing = true;
  console.log(`\nMenerima ${signal}, menutup server...`);
  runner.shutdown();
  server.close(() => process.exit(0));
  // Jangan menggantung kalau ada koneksi SSE yang belum tertutup.
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
