import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { EXPORT_DIR, PUBLIC_DIR } from '../src/config/index.js';
import { KEYWORDS_PATH } from '../src/config/keywords.js';
import { ListingStore, type ScanRunRow } from '../src/store/db.js';
import { ScanRunner } from './runner.js';
import { securityMiddleware } from './security.js';
import { createExportsRouter } from './routes/exports.js';
import { createKeywordsRouter } from './routes/keywords.js';
import { createScanRouter } from './routes/scan.js';

export interface AppOptions {
  configPath?: string;
  exportDir?: string;
  /** Diinjeksi pada pengujian agar tidak menyentuh database asli. */
  runsProvider?: () => ScanRunRow[];
}

function defaultRunsProvider(): ScanRunRow[] {
  try {
    const store = new ListingStore();
    const runs = store.listRuns();
    store.close();
    return runs;
  } catch {
    return [];
  }
}

export function createApp(options: AppOptions = {}): Express {
  const configPath = options.configPath ?? KEYWORDS_PATH;
  const exportDir = options.exportDir ?? EXPORT_DIR;
  const runsProvider = options.runsProvider ?? defaultRunsProvider;
  const runner = new ScanRunner();

  const app = express();
  app.disable('x-powered-by');
  app.locals['runner'] = runner;

  app.use(securityMiddleware);
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/keywords', createKeywordsRouter(configPath));
  app.use('/api/scan', createScanRouter(runner, configPath));
  app.use('/api/exports', createExportsRouter(exportDir, runsProvider));

  app.use(express.static(PUBLIC_DIR, { index: 'index.html', dotfiles: 'deny' }));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : String(error);
    res.status(400).json({ error: message });
  });

  return app;
}
