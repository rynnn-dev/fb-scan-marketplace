import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { EXPORT_DIR } from '../config/index.js';
import type { ListingRow } from '../store/db.js';
import { fileTimestamp } from '../util/format.js';
import { truncate } from '../normalize/index.js';

interface Column {
  key: 'no' | 'title' | 'price' | 'location' | 'category' | 'url';
  label: string;
  width: number;
}

const COLUMNS: Column[] = [
  { key: 'no', label: 'No', width: 28 },
  { key: 'title', label: 'Nama Produk', width: 210 },
  { key: 'price', label: 'Harga', width: 90 },
  { key: 'location', label: 'Lokasi', width: 110 },
  { key: 'category', label: 'Jenis', width: 95 },
  { key: 'url', label: 'URL', width: 188 },
];

const ROW_HEIGHT = 18;
const HEADER_HEIGHT = 22;
const MARGIN = 36;

/** Perkiraan kasar kapasitas karakter per kolom pada font 8pt. */
function fit(text: string, width: number): string {
  return truncate(text, Math.max(4, Math.floor(width / 4.2)));
}

export async function exportPdf(rows: ListingRow[]): Promise<string> {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });

  const filePath = path.join(EXPORT_DIR, `fb-marketplace-${fileTimestamp()}.pdf`);
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: MARGIN });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  const pageBottom = doc.page.height - MARGIN;
  let y = MARGIN;

  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .fillColor('#111827')
    .text('Facebook Marketplace — Barang Baru', MARGIN, y);
  y += 22;

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#4B5563')
    .text(`Total ${rows.length} item · dibuat ${new Date().toLocaleString('id-ID')}`, MARGIN, y);
  y += 20;

  const drawHeader = (): void => {
    let x = MARGIN;
    doc.rect(MARGIN, y, COLUMNS.reduce((sum, col) => sum + col.width, 0), HEADER_HEIGHT).fill('#1F3864');

    for (const column of COLUMNS) {
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor('#FFFFFF')
        .text(column.label, x + 4, y + 7, {
          width: column.width - 8,
          height: 12,
          lineBreak: false,
        });
      x += column.width;
    }
    y += HEADER_HEIGHT;
  };

  drawHeader();

  rows.forEach((row, index) => {
    if (y + ROW_HEIGHT > pageBottom) {
      doc.addPage();
      y = MARGIN;
      drawHeader();
    }

    const values: Record<Column['key'], string> = {
      no: String(index + 1),
      title: row.title,
      price: row.price || '-',
      location: row.location || '-',
      category: row.category || '-',
      url: row.url,
    };

    if (index % 2 === 1) {
      doc
        .rect(MARGIN, y, COLUMNS.reduce((sum, col) => sum + col.width, 0), ROW_HEIGHT)
        .fill('#F3F4F6');
    }

    let x = MARGIN;
    for (const column of COLUMNS) {
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(column.key === 'url' ? '#1D4ED8' : '#111827')
        .text(fit(values[column.key], column.width), x + 4, y + 5, {
          width: column.width - 8,
          height: 11,
          lineBreak: false,
        });
      x += column.width;
    }

    y += ROW_HEIGHT;
  });

  doc.end();

  await new Promise<void>((resolve, reject) => {
    stream.on('finish', () => resolve());
    stream.on('error', reject);
  });

  return filePath;
}
