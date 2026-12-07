import { Router } from 'express';
import { KEYWORDS_PATH, readKeywords, writeKeywords } from '../../src/config/keywords.js';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createKeywordsRouter(configPath: string = KEYWORDS_PATH): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    try {
      res.json({ keywords: readKeywords(configPath) });
    } catch (error) {
      res.status(500).json({ error: messageOf(error) });
    }
  });

  router.put('/', (req, res) => {
    try {
      const body = (req.body ?? {}) as { keywords?: unknown };
      const saved = writeKeywords(body.keywords, configPath);
      res.json({ keywords: saved });
    } catch (error) {
      // Semua kegagalan validasi adalah kesalahan input, bukan server.
      res.status(400).json({ error: messageOf(error) });
    }
  });

  return router;
}
