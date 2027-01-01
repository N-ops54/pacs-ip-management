export function normalizeAeTitle(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function normalizeIp(value) {
  return String(value ?? '').trim().split('/')[0].toLowerCase();
}

function normalizePacsMappingValue(value) {
  return String(value ?? '').trim().toLowerCase();
}

function exactDuplicateCounts(values) {
  const counts = new Map();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}

export function buildPacsMappingValidation(rows) {
  const aeCounts = exactDuplicateCounts(rows.map((row) => normalizePacsMappingValue(row.ae_title)));
  const ipCounts = exactDuplicateCounts(rows.map((row) => normalizePacsMappingValue(row.pacs_ip)));

  return rows.map((row) => {
    const aeTitleDuplicate = aeCounts.get(normalizePacsMappingValue(row.ae_title)) > 1;
    const ipDuplicate = ipCounts.get(normalizePacsMappingValue(row.pacs_ip)) > 1;
    const mappingValidationStatus = aeTitleDuplicate && ipDuplicate
      ? 'MULTIPLE_ISSUES'
      : aeTitleDuplicate
        ? 'DUPLICATE_AE_TITLE'
        : ipDuplicate
          ? 'DUPLICATE_IP'
          : 'UNIQUE';
    return {
      ...row,
      ae_title_duplicate: aeTitleDuplicate ? 'DUPLICATE' : 'UNIQUE',
      ip_duplicate: ipDuplicate ? 'DUPLICATE' : 'UNIQUE',
      mapping_validation_status: mappingValidationStatus,
    };
  });
}

function duplicateCounts(values) {
  const counts = new Map();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}

export function buildDuplicateFlags(rows) {
  const aeCounts = duplicateCounts(rows.map((row) => normalizeAeTitle(row.ae_title)));
  const pacsCounts = duplicateCounts(rows.map((row) => normalizeIp(row.pacs_ip)));
  const submittedCounts = duplicateCounts(rows.map((row) => normalizeIp(row.submitted_ip)));
  const pacsIpOwners = new Map();
  for (const row of rows) {
    const ip = normalizeIp(row.pacs_ip);
    if (ip) pacsIpOwners.set(ip, [...(pacsIpOwners.get(ip) || []), String(row.id)]);
  }

  return rows.map((row) => {
    const aeTitle = normalizeAeTitle(row.ae_title);
    const pacsIp = normalizeIp(row.pacs_ip);
    const submittedIp = normalizeIp(row.submitted_ip);
    const crossReference = submittedIp
      ? (pacsIpOwners.get(submittedIp) || []).some((ownerId) => ownerId !== String(row.id))
      : false;
    return {
      ...row,
      ae_title_duplicate: aeCounts.get(aeTitle) > 1 ? 'DUPLICATE' : 'UNIQUE',
      pacs_ip_duplicate: pacsCounts.get(pacsIp) > 1 ? 'DUPLICATE' : 'UNIQUE',
      submitted_ip_duplicate: submittedIp
        ? (submittedCounts.get(submittedIp) > 1 ? 'DUPLICATE' : 'UNIQUE')
        : 'PENDING',
      cross_reference_ip_conflict: submittedIp ? (crossReference ? 'DUPLICATE' : 'UNIQUE') : 'PENDING',
    };
  });
}

export function getDraftDuplicateFlags(rows, modalityId, submittedIp) {
  const target = rows.find((row) => String(row.id) === String(modalityId));
  if (!target) return null;
  const normalizedIp = normalizeIp(submittedIp);
  const duplicateRows = rows.filter((row) => String(row.id) !== String(modalityId));
  return {
    ae_title_duplicate: normalizeAeTitle(target.ae_title) === ''
      ? 'UNIQUE'
      : rows.filter((row) => normalizeAeTitle(row.ae_title) === normalizeAeTitle(target.ae_title)).length > 1
        ? 'DUPLICATE'
        : 'UNIQUE',
    pacs_ip_duplicate: rows.filter((row) => normalizeIp(row.pacs_ip) === normalizeIp(target.pacs_ip)).length > 1
      ? 'DUPLICATE'
      : 'UNIQUE',
    submitted_ip_duplicate: normalizedIp
      ? (duplicateRows.some((row) => normalizeIp(row.submitted_ip) === normalizedIp) ? 'DUPLICATE' : 'UNIQUE')
      : 'PENDING',
    cross_reference_ip_conflict: normalizedIp
      ? (duplicateRows.some((row) => normalizeIp(row.pacs_ip) === normalizedIp) ? 'DUPLICATE' : 'UNIQUE')
      : 'PENDING',
  };
}

export function getDuplicateStats(rows) {
  return {
    duplicate_ae_title: rows.filter((row) => row.ae_title_duplicate === 'DUPLICATE').length,
    duplicate_ip_address: rows.filter((row) =>
      row.pacs_ip_duplicate === 'DUPLICATE' ||
      row.submitted_ip_duplicate === 'DUPLICATE' ||
      row.cross_reference_ip_conflict === 'DUPLICATE'
    ).length,
  };
}

export function findDuplicateSourceAeTitles(records) {
  const counts = duplicateCounts(records.map((record) => normalizeAeTitle(record.ae_title)));
  return new Set(records.filter((record) => counts.get(normalizeAeTitle(record.ae_title)) > 1));
}
