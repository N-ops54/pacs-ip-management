import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDuplicateFlags,
  buildPacsMappingValidation,
  findDuplicateSourceAeTitles,
  getDraftDuplicateFlags,
  getDuplicateStats,
  normalizeIp,
} from '../src/duplicateDetection.js';

const rows = [
  { id: 1, ae_title: 'CTROOM01', pacs_ip: '192.0.2.1', submitted_ip: '192.0.2.1' },
  { id: 2, ae_title: ' ctroom01 ', pacs_ip: '192.0.2.1', submitted_ip: '192.0.2.1' },
  { id: 3, ae_title: 'MRIROOM01', pacs_ip: '192.0.2.3', submitted_ip: '192.0.2.1' },
  { id: 4, ae_title: 'XRAY01', pacs_ip: '192.0.2.4', submitted_ip: null },
  { id: 5, ae_title: 'US01', pacs_ip: '2001:db8::5', submitted_ip: '2001:db8::5' },
];

test('normalizes IP text and masks before duplicate comparisons', () => {
  assert.equal(normalizeIp(' 192.0.2.1/32 '), '192.0.2.1');
  assert.equal(normalizeIp('2001:DB8::5'), '2001:db8::5');
});

test('flags every case-insensitive trimmed duplicate AE_TITLE', () => {
  const result = buildDuplicateFlags(rows);
  assert.equal(result[0].ae_title_duplicate, 'DUPLICATE');
  assert.equal(result[1].ae_title_duplicate, 'DUPLICATE');
  assert.equal(result[2].ae_title_duplicate, 'UNIQUE');
});

test('flags duplicate PACS IP and submitted IP independently', () => {
  const result = buildDuplicateFlags(rows);
  assert.equal(result[0].pacs_ip_duplicate, 'DUPLICATE');
  assert.equal(result[1].pacs_ip_duplicate, 'DUPLICATE');
  assert.equal(result[0].submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(result[2].submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(result[3].submitted_ip_duplicate, 'PENDING');
});

test('flags submitted IPs matching another modality PACS IP but ignores an isolated self-match', () => {
  const result = buildDuplicateFlags(rows);
  assert.equal(result[2].cross_reference_ip_conflict, 'DUPLICATE');
  assert.equal(result[4].cross_reference_ip_conflict, 'UNIQUE');
});

test('recalculates draft duplicate flags after an IP change', () => {
  const result = getDraftDuplicateFlags(rows, 4, '192.0.2.1');
  assert.equal(result.submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(result.cross_reference_ip_conflict, 'DUPLICATE');
  assert.equal(getDraftDuplicateFlags(rows, 5, '2001:db8::5').cross_reference_ip_conflict, 'UNIQUE');
});

test('counts affected duplicate modalities for Admin dashboard statistics', () => {
  const stats = getDuplicateStats(buildDuplicateFlags(rows));
  assert.equal(stats.duplicate_ae_title, 2);
  assert.equal(stats.duplicate_ip_address, 3);
});

test('finds all duplicate AE_TITLE source rows before Excel import upserts', () => {
  const first = { ae_title: 'MriRoom01', sourceRow: 4 };
  const second = { ae_title: ' mriroom01 ', sourceRow: 9 };
  const unique = { ae_title: 'CTROOM01', sourceRow: 11 };
  const result = findDuplicateSourceAeTitles([first, second, unique]);
  assert.equal(result.has(first), true);
  assert.equal(result.has(second), true);
  assert.equal(result.has(unique), false);
});

test('validates PACS mapping duplicates across the actual workbook plus temporary edge cases', async () => {
  const XLSX = (await import('xlsx')).default;
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { randomUUID } = await import('node:crypto');
  const testDirectory = path.dirname(fileURLToPath(import.meta.url));
  const workbook = XLSX.readFile(path.resolve(testDirectory, '../../PACS_AETitle_IP_Mapping_v2.xlsx'));
  const sheet = workbook.Sheets['AE Title - IP Mapping'] || workbook.Sheets[workbook.SheetNames[0]];
  const sourceRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const headerIndex = sourceRows.findIndex((row) => String(row[1]).trim().toLowerCase() === 'ae title');
  assert.ok(headerIndex >= 0, 'existing PACS workbook has an AE Title header');
  const records = sourceRows.slice(headerIndex + 1)
    .filter((row) => String(row[1]).trim())
    .map((row, index) => ({ id: `workbook-${index}`, ae_title: String(row[1]), pacs_ip: String(row[3] ?? '') }));

  const marker = `AUDIT_${randomUUID().replaceAll('-', '').slice(0, 10)}`;
  const temporary = [
    { id: 'ae-first', ae_title: ` ${marker}_AE `, pacs_ip: '2001:db8:fff0::1' },
    { id: 'ae-second', ae_title: `${marker.toLowerCase()}_ae`, pacs_ip: '2001:db8:fff0::2' },
    { id: 'ip-first', ae_title: `${marker}_IP_A`, pacs_ip: '2001:DB8:FFF1::1' },
    { id: 'ip-second', ae_title: `${marker}_IP_B`, pacs_ip: ' 2001:db8:fff1::1 ' },
    { id: 'both-first', ae_title: `${marker}_BOTH`, pacs_ip: '2001:db8:fff2::1' },
    { id: 'both-second', ae_title: `${marker.toLowerCase()}_both`, pacs_ip: '2001:DB8:FFF2::1' },
    { id: 'lookalike-a', ae_title: `${marker}_BRAINLAB`, pacs_ip: '2001:db8:fff3::1' },
    { id: 'lookalike-b', ae_title: `${marker}_BRAINLAB_PROXY`, pacs_ip: '2001:db8:fff3::2' },
    { id: 'aida-a', ae_title: `${marker}_Aida`, pacs_ip: null },
    { id: 'aida-b', ae_title: `${marker}_Aida2`, pacs_ip: '   ' },
  ];
  const checked = new Map(buildPacsMappingValidation([...records, ...temporary]).map((row) => [row.id, row]));

  for (const id of ['ae-first', 'ae-second']) assert.equal(checked.get(id).mapping_validation_status, 'DUPLICATE_AE_TITLE');
  for (const id of ['ip-first', 'ip-second']) {
    assert.equal(checked.get(id).ip_duplicate, 'DUPLICATE');
    assert.equal(checked.get(id).mapping_validation_status, 'DUPLICATE_IP');
  }
  for (const id of ['both-first', 'both-second']) {
    assert.equal(checked.get(id).ae_title_duplicate, 'DUPLICATE');
    assert.equal(checked.get(id).ip_duplicate, 'DUPLICATE');
    assert.equal(checked.get(id).mapping_validation_status, 'MULTIPLE_ISSUES');
  }
  for (const id of ['lookalike-a', 'lookalike-b', 'aida-a', 'aida-b']) {
    assert.equal(checked.get(id).mapping_validation_status, 'UNIQUE');
  }
  assert.equal(checked.get('ae-first').ae_title, temporary[0].ae_title, 'original AE_TITLE text is preserved');
  assert.equal(checked.get('ip-second').pacs_ip, temporary[3].pacs_ip, 'original IP_ADDRESS text is preserved');
});
