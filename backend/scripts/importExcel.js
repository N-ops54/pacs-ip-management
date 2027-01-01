import XLSX from 'xlsx';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { pool } from '../src/db.js';
import { findDuplicateSourceAeTitles } from '../src/duplicateDetection.js';
const file = process.argv[2];
if (!file) { console.error('Usage: npm run import:excel -- ../PACS_AETitle_IP_Mapping_v2.xlsx'); process.exit(1); }
const workbook = XLSX.readFile(path.resolve(file));
const sheet = workbook.Sheets['AE Title - IP Mapping'] || workbook.Sheets[workbook.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
const headerIndex = rows.findIndex(r => String(r[1]).trim().toLowerCase() === 'ae title');
if (headerIndex < 0) throw new Error('Could not find AE Title header row');
const data = rows.slice(headerIndex + 1)
  .map((row, offset) => ({ row, sourceRow: headerIndex + offset + 2, ae_title: String(row[1]) }))
  .filter(record => record.ae_title.trim());
const duplicateRecords = findDuplicateSourceAeTitles(data);
for (const record of duplicateRecords) {
  console.warn(`Duplicate AE_TITLE in source row ${record.sourceRow}: ${record.ae_title}`);
}
const importable = data.filter(record => !duplicateRecords.has(record));
if (duplicateRecords.size) {
  console.warn(`Skipped ${duplicateRecords.size} source rows belonging to duplicate AE_TITLE groups; no upsert was run for those titles.`);
}
let count = 0;
for (const { row: r } of importable) {
  const [serial, ae, device, ip, port, description] = r;
  await pool.query(`INSERT INTO pacs_modalities (source_serial_no,ae_title,device_name,pacs_ip,port,description)
    VALUES ($1,$2,$3,$4::inet,$5,$6)
    ON CONFLICT (ae_title) DO UPDATE SET source_serial_no=EXCLUDED.source_serial_no,device_name=EXCLUDED.device_name,pacs_ip=EXCLUDED.pacs_ip,port=EXCLUDED.port,description=EXCLUDED.description,source_updated_at=NOW(),updated_at=NOW()`,
    [Number(serial) || null, String(ae), String(device).trim(), String(ip).trim(), Number(port) || null, String(description).trim()]);
  count++;
}
console.log(`Imported ${count} modality records from ${path.basename(file)}; skipped ${duplicateRecords.size} duplicate source rows.`);
await pool.end();
