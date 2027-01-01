import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';

process.env.NODE_ENV = 'test';
const integrationEnabled = process.env.RUN_DB_INTEGRATION_TESTS === '1';
let app;
let server;
let baseUrl;
let bmeToken;
let secondBmeToken;
let adminToken;
let bmeUserId;
let adminUserId;
let testUserId;
let testUsername;
let testPassword;
let modalityIds = [];
let aePrefix;
let ipA;
let ipB;
let ipC;
let ipD;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const json = (value) => ({ 'Content-Type': 'application/json', ...value });

before(async () => {
  const db = await pool.query('SELECT current_database() AS name');
  assert.equal(db.rows[0].name, 'pacs_ip_dev', 'integration tests only run against pacs_ip_dev');
  assert.ok(process.env.JWT_SECRET, 'JWT_SECRET must be configured');
  const users = await pool.query(`SELECT u.id,r.role_name FROM users u JOIN roles r ON r.id=u.role_id
    WHERE r.role_name IN ('ADMIN','BME') ORDER BY r.role_name,u.id`);
  bmeUserId = users.rows.find((row) => row.role_name === 'BME')?.id;
  adminUserId = users.rows.find((row) => row.role_name === 'ADMIN')?.id;
  assert.ok(bmeUserId, 'BME account must exist after role migration');
  assert.ok(adminUserId, 'ADMIN account must exist');
  bmeToken = jwt.sign({ sub: bmeUserId, role: 'BME' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  adminToken = jwt.sign({ sub: adminUserId, role: 'ADMIN' }, process.env.JWT_SECRET, { expiresIn: '5m' });

  const role = await pool.query("SELECT id FROM roles WHERE role_name='BME'");
  testUsername = `__pacs_audit_${randomUUID()}`;
  testPassword = randomUUID();
  const passwordHash = await bcrypt.hash(testPassword, 4);
  const tempUser = await pool.query('INSERT INTO users (username,password_hash,role_id) VALUES ($1,$2,$3) RETURNING id', [testUsername, passwordHash, role.rows[0].id]);
  testUserId = tempUser.rows[0].id;
  secondBmeToken = jwt.sign({ sub: testUserId, role: 'BME' }, process.env.JWT_SECRET, { expiresIn: '5m' });

  const suffix = randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
  aePrefix = `AUDIT_${suffix}_`;
  const octet = Math.floor(Math.random() * 180) + 40;
  [ipA, ipB, ipC, ipD] = [10, 11, 30, 40].map((last) => `198.18.${octet}.${last}`);
  const fixtures = [
    [`${aePrefix}A`, ipA],
    [`${aePrefix}B`, ipB],
    [`${aePrefix}C`, ipA],
    [`${aePrefix}D`, ipD],
    [`${aePrefix.toLowerCase()}a`, ipB],
    [`${aePrefix}F`, `198.18.${octet}.50`],
    [`${aePrefix.toLowerCase()}f`, `198.18.${octet}.51`],
    [`${aePrefix}F_PROXY`, `198.18.${octet}.52`],
  ];
  for (const [ae, ip] of fixtures) {
    const result = await pool.query(`INSERT INTO pacs_modalities (ae_title,device_name,pacs_ip,description)
      VALUES ($1,$2,$3::inet,'integration fixture') RETURNING id`, [ae, `${ae}_DEVICE`, ip]);
    modalityIds.push(result.rows[0].id);
  }

  const { app: importedApp } = await import('../src/server.js');
  app = importedApp;
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}, { skip: !integrationEnabled });

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (modalityIds.length) {
    await pool.query('DELETE FROM user_ip_submission_history WHERE modality_id=ANY($1::bigint[])', [modalityIds]);
    await pool.query('DELETE FROM user_ip_submissions WHERE modality_id=ANY($1::bigint[])', [modalityIds]);
    await pool.query('DELETE FROM pacs_modalities WHERE id=ANY($1::bigint[])', [modalityIds]);
  }
  if (testUserId) await pool.query('DELETE FROM users WHERE id=$1', [testUserId]);
  await pool.end();
}, { skip: !integrationEnabled });

test('BME APIs enforce privacy and ADMIN-only API boundaries', { skip: !integrationEnabled }, async () => {
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: json({}), body: JSON.stringify({ username: testUsername, password: testPassword }),
  });
  const loginData = await login.json();
  assert.equal(login.status, 200);
  assert.equal(loginData.user.role, 'BME');
  const bmeResponse = await fetch(`${baseUrl}/api/user/modalities`, { headers: auth(bmeToken) });
  assert.equal(bmeResponse.status, 200);
  const legacyJwt = jwt.sign({ sub: bmeUserId, role: 'USER' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  const legacySessionResponse = await fetch(`${baseUrl}/api/user/modalities`, { headers: auth(legacyJwt) });
  assert.equal(legacySessionResponse.status, 200);
  const ownRows = (await bmeResponse.json()).modalities;
  assert.ok(ownRows.length > 0);
  assert.equal(Object.hasOwn(ownRows[0], 'pacs_ip'), false);
  assert.equal(Object.hasOwn(ownRows[0], 'submitted_by'), false);
  const denied = await fetch(`${baseUrl}/api/admin/modalities`, { headers: auth(bmeToken) });
  assert.equal(denied.status, 403);
  const maskedResponse = await fetch(`${baseUrl}/api/user/modalities`, { headers: auth(secondBmeToken) });
  const masked = (await maskedResponse.json()).modalities.find((row) => String(row.id) === String(modalityIds[0]));
  assert.equal(masked.submitted_ip, null);
  assert.equal(masked.location, null);
  const adminResponse = await fetch(`${baseUrl}/api/admin/modalities`, { headers: auth(adminToken) });
  assert.equal(adminResponse.status, 200);
});

test('location updates persist, append history, and do not alter IP validation', { skip: !integrationEnabled }, async () => {
  const first = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[0]}/ip`, {
    method: 'PUT', headers: json(auth(bmeToken)), body: JSON.stringify({ submitted_ip: ipA, location: 'Cathlab' }),
  });
  assert.equal(first.status, 200);
  assert.equal((await first.json()).validation_status, 'MATCH');
  const second = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[0]}/ip`, {
    method: 'PUT', headers: json(auth(bmeToken)), body: JSON.stringify({ ip: ipA, location: 'Cathlab East' }),
  });
  const saved = await second.json();
  assert.equal(second.status, 200);
  assert.equal(saved.location, 'Cathlab East');
  assert.equal(saved.validation_status, 'MATCH');
  const deniedUpdate = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[0]}/ip`, {
    method: 'PUT', headers: json(auth(secondBmeToken)), body: JSON.stringify({ ip: ipA, location: 'Unauthorized edit' }),
  });
  assert.equal(deniedUpdate.status, 403);
  const stored = await pool.query('SELECT submitted_ip::text AS ip,location FROM user_ip_submissions WHERE modality_id=$1', [modalityIds[0]]);
  assert.equal(stored.rows[0].location, 'Cathlab East');
  const history = await pool.query('SELECT location FROM user_ip_submission_history WHERE modality_id=$1 ORDER BY id', [modalityIds[0]]);
  assert.deepEqual(history.rows.map((row) => row.location), ['Cathlab', 'Cathlab East']);
  const adminRows = await fetch(`${baseUrl}/api/admin/modalities`, { headers: auth(adminToken) }).then((res) => res.json());
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[0])).location, 'Cathlab East');
  const historyApi = await fetch(`${baseUrl}/api/admin/modalities/${modalityIds[0]}/history`, { headers: auth(adminToken) }).then((res) => res.json());
  assert.equal(historyApi.history.length, 2);
});

test('duplicate PACS IP, submitted IP, and cross-reference flags recalculate after updates', { skip: !integrationEnabled }, async () => {
  const precheck = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[1]}/duplicate-check`, {
    method: 'POST', headers: json(auth(bmeToken)), body: JSON.stringify({ ip: ipA }),
  }).then((res) => res.json());
  assert.equal(precheck.duplicate_flags.submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(precheck.duplicate_flags.cross_reference_ip_conflict, 'DUPLICATE');

  const b = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[1]}/ip`, {
    method: 'PUT', headers: json(auth(bmeToken)), body: JSON.stringify({ ip: ipA, location: 'Imaging' }),
  });
  const saved = await b.json();
  assert.equal(saved.validation_status, 'MISMATCH');
  assert.equal(saved.duplicate_flags.submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(saved.duplicate_flags.cross_reference_ip_conflict, 'DUPLICATE');

  const d = await fetch(`${baseUrl}/api/user/modalities/${modalityIds[3]}/ip`, {
    method: 'PUT', headers: json(auth(bmeToken)), body: JSON.stringify({ ip: ipD, location: 'Ultrasound' }),
  });
  const ownMatch = await d.json();
  assert.equal(ownMatch.validation_status, 'MATCH');
  assert.equal(ownMatch.duplicate_flags.cross_reference_ip_conflict, 'UNIQUE');
  assert.equal(ownMatch.duplicate_flags.submitted_ip_duplicate, 'UNIQUE');

  const adminRows = await fetch(`${baseUrl}/api/admin/modalities`, { headers: auth(adminToken) }).then((res) => res.json());
  const a = adminRows.modalities.find((row) => String(row.id) === String(modalityIds[0]));
  const bRow = adminRows.modalities.find((row) => String(row.id) === String(modalityIds[1]));
  const cRow = adminRows.modalities.find((row) => String(row.id) === String(modalityIds[2]));
  assert.equal(a.pacs_ip_duplicate, 'DUPLICATE');
  assert.equal(bRow.pacs_ip_duplicate, 'DUPLICATE');
  assert.equal(cRow.pacs_ip_duplicate, 'DUPLICATE');
  assert.equal(a.submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(bRow.submitted_ip_duplicate, 'DUPLICATE');
  assert.equal(bRow.cross_reference_ip_conflict, 'DUPLICATE');
  assert.equal(a.mapping_validation_status, 'MULTIPLE_ISSUES');
  assert.equal(bRow.mapping_validation_status, 'DUPLICATE_IP');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[2])).mapping_validation_status, 'DUPLICATE_IP');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[3])).mapping_validation_status, 'UNIQUE');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[4])).mapping_validation_status, 'MULTIPLE_ISSUES');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[5])).mapping_validation_status, 'DUPLICATE_AE_TITLE');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[6])).mapping_validation_status, 'DUPLICATE_AE_TITLE');
  assert.equal(adminRows.modalities.find((row) => String(row.id) === String(modalityIds[7])).mapping_validation_status, 'UNIQUE');
  const dashboard = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: auth(adminToken) }).then((res) => res.json());
  assert.ok(dashboard.duplicate_ip_address >= 3);
});

test('migrated role is BME while existing ADMIN access remains', { skip: !integrationEnabled }, async () => {
  const roles = await pool.query('SELECT role_name FROM roles ORDER BY role_name');
  assert.deepEqual(roles.rows.map((row) => row.role_name), ['ADMIN', 'BME']);
  const adminResponse = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: auth(adminToken) });
  assert.equal(adminResponse.status, 200);
  const bmeResponse = await fetch(`${baseUrl}/api/user/modalities`, { headers: auth(bmeToken) });
  assert.equal(bmeResponse.status, 200);
});
