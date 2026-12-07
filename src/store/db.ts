import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR, DB_PATH } from '../config/index.js';

export interface ListingRow {
  itemId: string;
  title: string;
  price: string;
  location: string;
  category: string;
  url: string;
  keyword: string;
  firstSeen: string;
  lastSeen: string;
}

export interface NewListingInput {
  itemId: string;
  title: string;
  price: string;
  location: string;
  category: string;
  url: string;
  keyword: string;
  rawText: string;
}

export interface ScanRunRow {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  keywordsScanned: number;
  itemsSeen: number;
  newItems: number;
  exportedFile: string | null;
  status: string;
  note: string | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS listings (
  item_id    TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  price      TEXT,
  location   TEXT,
  category   TEXT,
  url        TEXT NOT NULL,
  keyword    TEXT,
  raw_text   TEXT,
  first_seen TEXT NOT NULL,
  last_seen  TEXT NOT NULL,
  exported   INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_listings_exported ON listings (exported);
CREATE INDEX IF NOT EXISTS idx_listings_first_seen ON listings (first_seen);

CREATE TABLE IF NOT EXISTS scan_runs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at       TEXT NOT NULL,
  finished_at      TEXT,
  keywords_scanned INTEGER NOT NULL DEFAULT 0,
  items_seen       INTEGER NOT NULL DEFAULT 0,
  new_items        INTEGER NOT NULL DEFAULT 0,
  exported_file    TEXT,
  status           TEXT NOT NULL,
  note             TEXT
);
`;

/**
 * SQLite dipakai sebagai sumber kebenaran, bukan file Excel. Alasannya:
 * penulisan Excel tidak transaksional dan tidak cocok untuk append berkala.
 * Flag `exported` memastikan item hanya dianggap "sudah dilaporkan" setelah
 * file benar-benar berhasil ditulis.
 */
export class ListingStore {
  private readonly db: DatabaseSync;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.db = new DatabaseSync(DB_PATH);
    this.db.exec('PRAGMA journal_mode = WAL;');
    // Server UI membuka koneksi baca bersamaan dengan proses scan yang menulis.
    // Tanpa busy_timeout, salah satu akan gagal dengan SQLITE_BUSY.
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
  }

  /** Mengembalikan true jika item belum pernah terlihat sebelumnya. */
  upsert(input: NewListingInput): boolean {
    const now = new Date().toISOString();

    const inserted = this.db
      .prepare(
        `INSERT OR IGNORE INTO listings
           (item_id, title, price, location, category, url, keyword, raw_text, first_seen, last_seen, exported)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        input.itemId,
        input.title,
        input.price,
        input.location,
        input.category,
        input.url,
        input.keyword,
        input.rawText,
        now,
        now,
      );

    const isNew = Number(inserted.changes) === 1;

    if (!isNew) {
      this.db
        .prepare(
          `UPDATE listings
              SET last_seen = ?, price = ?, title = ?, location = ?
            WHERE item_id = ?`,
        )
        .run(now, input.price, input.title, input.location, input.itemId);
    }

    return isNew;
  }

  getUnexported(): ListingRow[] {
    const rows = this.db
      .prepare(
        `SELECT item_id, title, price, location, category, url, keyword, first_seen, last_seen
           FROM listings
          WHERE exported = 0
       ORDER BY first_seen ASC`,
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      itemId: String(row['item_id'] ?? ''),
      title: String(row['title'] ?? ''),
      price: String(row['price'] ?? ''),
      location: String(row['location'] ?? ''),
      category: String(row['category'] ?? ''),
      url: String(row['url'] ?? ''),
      keyword: String(row['keyword'] ?? ''),
      firstSeen: String(row['first_seen'] ?? ''),
      lastSeen: String(row['last_seen'] ?? ''),
    }));
  }

  markExported(itemIds: string[]): void {
    if (itemIds.length === 0) return;

    const statement = this.db.prepare('UPDATE listings SET exported = 1 WHERE item_id = ?');
    this.db.exec('BEGIN');
    try {
      for (const itemId of itemIds) statement.run(itemId);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  startRun(): number {
    const result = this.db
      .prepare(`INSERT INTO scan_runs (started_at, status) VALUES (?, 'running')`)
      .run(new Date().toISOString());
    return Number(result.lastInsertRowid);
  }

  finishRun(
    runId: number,
    patch: {
      keywordsScanned: number;
      itemsSeen: number;
      newItems: number;
      exportedFile: string | null;
      status: 'success' | 'failed';
      note?: string | null;
    },
  ): void {
    this.db
      .prepare(
        `UPDATE scan_runs
            SET finished_at = ?, keywords_scanned = ?, items_seen = ?,
                new_items = ?, exported_file = ?, status = ?, note = ?
          WHERE id = ?`,
      )
      .run(
        new Date().toISOString(),
        patch.keywordsScanned,
        patch.itemsSeen,
        patch.newItems,
        patch.exportedFile,
        patch.status,
        patch.note ?? null,
        runId,
      );
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS total FROM listings').get() as
      | Record<string, unknown>
      | undefined;
    return Number(row?.['total'] ?? 0);
  }

  listRuns(limit = 200): ScanRunRow[] {
    const rows = this.db
      .prepare(
        `SELECT id, started_at, finished_at, keywords_scanned, items_seen,
                new_items, exported_file, status, note
           FROM scan_runs
       ORDER BY id DESC
          LIMIT ?`,
      )
      .all(limit) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: Number(row['id'] ?? 0),
      startedAt: String(row['started_at'] ?? ''),
      finishedAt: row['finished_at'] ? String(row['finished_at']) : null,
      keywordsScanned: Number(row['keywords_scanned'] ?? 0),
      itemsSeen: Number(row['items_seen'] ?? 0),
      newItems: Number(row['new_items'] ?? 0),
      exportedFile: row['exported_file'] ? String(row['exported_file']) : null,
      status: String(row['status'] ?? ''),
      note: row['note'] ? String(row['note']) : null,
    }));
  }

  close(): void {
    this.db.close();
  }
}
