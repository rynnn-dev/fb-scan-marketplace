import { Router } from 'express';
import { KEYWORDS_PATH, readKeywords } from '../../src/config/keywords.js';
import type { ScanRunner } from '../runner.js';

export function createScanRouter(runner: ScanRunner, configPath: string = KEYWORDS_PATH): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json(runner.getStatus());
  });

  router.get('/log', (req, res) => {
    runner.attach(req, res);
  });

  router.post('/', (req, res) => {
    const body = (req.body ?? {}) as { keywords?: unknown; pdf?: unknown };

    let selected: string[];
    const available = readKeywords(configPath).map((entry) => entry.keyword);

    if (body.keywords === undefined || body.keywords === null) {
      selected = available;
    } else if (!Array.isArray(body.keywords)) {
      res.status(400).json({ error: 'Field "keywords" harus berupa array.' });
      return;
    } else {
      const requested = body.keywords.filter((value): value is string => typeof value === 'string');
      if (requested.length !== body.keywords.length) {
        res.status(400).json({ error: 'Setiap item pada "keywords" harus berupa teks.' });
        return;
      }
      if (requested.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu keyword.' });
        return;
      }

      const unknown = requested.filter((keyword) => !available.includes(keyword));
      if (unknown.length > 0) {
        res.status(400).json({
          error: `Keyword tidak terdaftar: ${unknown.join(', ')}. Simpan ulang daftar keyword.`,
        });
        return;
      }

      // Pertahankan urutan daftar, bukan urutan centang di UI — karena urutan
      // menentukan keyword mana yang selesai lebih dulu.
      selected = available.filter((keyword) => requested.includes(keyword));
    }

    if (selected.length === 0) {
      res.status(400).json({ error: 'Tidak ada keyword untuk diproses.' });
      return;
    }

    const result = runner.start(selected, body.pdf === true);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(202).json({ started: true, keywords: selected });
  });

  router.post('/stop', (_req, res) => {
    const stopped = runner.stop();
    if (!stopped) {
      res.status(409).json({ error: 'Tidak ada scan yang sedang berjalan.' });
      return;
    }
    res.json({ stopping: true });
  });

  return router;
}
