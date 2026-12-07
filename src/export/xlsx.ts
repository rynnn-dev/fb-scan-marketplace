import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { EXPORT_DIR } from '../config/index.js';
import type { ListingRow } from '../store/db.js';
import { fileTimestamp, formatDateTime } from '../util/format.js';

const HEADER_FILL = 'FF1F3864';
const HEADER_TEXT = 'FFFFFFFF';
const BORDER_COLOR = 'FFD1D5DB';
const LINK_COLOR = 'FF1D4ED8';

export async function exportNewItems(rows: ListingRow[]): Promise<string> {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'fb-scan-marketplace';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Barang Baru', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Nama Produk', key: 'title', width: 48 },
    { header: 'Harga', key: 'price', width: 18 },
    { header: 'Lokasi', key: 'location', width: 24 },
    { header: 'Jenis Produk', key: 'category', width: 22 },
    { header: 'URL / Link FB', key: 'url', width: 62 },
    { header: 'Pertama Terlihat', key: 'firstSeen', width: 18 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 11, color: { argb: HEADER_TEXT } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: BORDER_COLOR } },
      left: { style: 'thin', color: { argb: BORDER_COLOR } },
      bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
      right: { style: 'thin', color: { argb: BORDER_COLOR } },
    };
  });

  rows.forEach((row, index) => {
    const sheetRow = sheet.addRow({
      no: index + 1,
      title: row.title,
      price: row.price,
      location: row.location,
      category: row.category,
      firstSeen: formatDateTime(row.firstSeen),
    });

    const urlCell = sheetRow.getCell('url');
    urlCell.value = { text: row.url, hyperlink: row.url };
    urlCell.font = { color: { argb: LINK_COLOR }, underline: true };

    sheetRow.eachCell({ includeEmpty: true }, (cell) => {
      // `cell.col` bertipe string pada definisi ExcelJS, jadi indeks kolom
      // diturunkan dari alamat sel (mis. "F2" → "F").
      const columnLetter = cell.address.replace(/\d+$/, '');
      cell.alignment = {
        vertical: 'middle',
        horizontal: columnLetter === 'A' ? 'center' : 'left',
        wrapText: columnLetter !== 'F',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: BORDER_COLOR } },
        left: { style: 'thin', color: { argb: BORDER_COLOR } },
        bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
        right: { style: 'thin', color: { argb: BORDER_COLOR } },
      };
    });
  });

  sheet.autoFilter = { from: 'A1', to: 'G1' };

  const filePath = path.join(EXPORT_DIR, `fb-marketplace-${fileTimestamp()}.xlsx`);
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}
