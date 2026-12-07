import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import ExcelJS from 'exceljs';
import type { ScanRunRow } from '../../src/store/db.js';

const FILE_RE = /^fb-marketplace-\d{8}-\d{4}\.(xlsx|pdf)$/;
const PREVIEW_ROW_LIMIT = 200;

interface ExportEntry {
  file: string;
  type: 'xlsx' | 'pdf';
  size: number;
  modifiedAt: string;
  newItems: number | null;
  keywordsScanned: number | null;
  status: string | null;
  runId: number | null;
}

/**
 * Nama file divalidasi dengan pola, bukan hanya di-encode. Ini menutup
 * path traversal seperti `..%2F..%2Fetc%2Fpasswd` sebelum menyentuh filesystem.
 */
function resolveExportFile(exportDir: string, name: string): string | null {
  const base = path.basename(name);
  if (base !== name) return null;
  if (!FILE_RE.test(base)) return null;
  const full = path.join(exportDir, base);
  return fs.existsSync(full) ? full : null;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record['text'] === 'string') return record['text'];
    if (Array.isArray(record['richText'])) {
      return (record['richText'] as Array<{ text?: unknown }>)
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('');
    }
    if ('result' in record) return cellText(record['result']);
  }
  return '';
}

export function createExportsRouter(
  exportDir: string,
  runsProvider: () => ScanRunRow[],
): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    try {
      const names = fs.existsSync(exportDir) ? fs.readdirSync(exportDir) : [];
      const runsByFile = new Map<string, ScanRunRow>();

      for (const run of runsProvider()) {
        if (!run.exportedFile) continue;
        const base = path.basename(run.exportedFile);
        if (!runsByFile.has(base)) runsByFile.set(base, run);
      }

      const entries: ExportEntry[] = names
        .filter((name) => FILE_RE.test(name))
        .map((file): ExportEntry => {
          const stats = fs.statSync(path.join(exportDir, file));
          const run = runsByFile.get(file);
          return {
            file,
            type: file.endsWith('.pdf') ? 'pdf' : 'xlsx',
            size: stats.size,
            modifiedAt: stats.mtime.toISOString(),
            newItems: run ? run.newItems : null,
            keywordsScanned: run ? run.keywordsScanned : null,
            status: run ? run.status : null,
            runId: run ? run.id : null,
          };
        })
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));

      res.json({ exports: entries });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  router.get('/:file/download', (req, res) => {
    const name = req.params['file'] ?? '';
    const full = resolveExportFile(exportDir, name);

    if (!full) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }

    // PDF preview memakai viewer bawaan browser, jadi butuh inline.
    if (req.query['inline'] === '1') {
      const contentType = name.endsWith('.pdf')
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${name}"`);
      res.sendFile(full);
      return;
    }

    res.download(full, name);
  });

  router.get('/:file/preview', async (req, res) => {
    const name = req.params['file'] ?? '';
    const full = resolveExportFile(exportDir, name);

    if (!full) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }

    if (name.endsWith('.pdf')) {
      res.json({
        type: 'pdf',
        url: `/api/exports/${encodeURIComponent(name)}/download?inline=1`,
      });
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(full);
      const worksheet = workbook.worksheets[0];

      if (!worksheet) {
        res.status(422).json({ error: 'File Excel tidak memiliki worksheet.' });
        return;
      }

      const headers = (worksheet.getRow(1).values as unknown[]).slice(1).map(cellText);
      const totalRows = Math.max(0, worksheet.rowCount - 1);
      const limit = Math.min(totalRows, PREVIEW_ROW_LIMIT);

      const rows: string[][] = [];
      for (let index = 0; index < limit; index += 1) {
        const values = worksheet.getRow(index + 2).values as unknown[];
        rows.push(values.slice(1).map(cellText));
      }

      res.json({
        type: 'xlsx',
        headers,
        rows,
        totalRows,
        truncated: totalRows > limit,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : String(error) });
    }
  });

  return router;
}
