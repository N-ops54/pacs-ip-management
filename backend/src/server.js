import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { pool } from './db.js';
import { authenticate, requireRole } from './auth.js';
import { buildDuplicateFlags, buildPacsMappingValidation, getDraftDuplicateFlags, getDuplicateStats } from './duplicateDetection.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'database_unavailable' }); }
});

app.post('/api/auth/login', async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
  const q = await pool.query(`SELECT u.id,u.username,u.password_hash,u.is_active,r.role_name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE LOWER(u.username)=LOWER($1)`, [username]);
  const user = q.rows[0];
  if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
});

app.get('/api/auth/me', authenticate, (req,res) => res.json({ user: req.user }));

// BME response deliberately excludes PACS IP, port, and other BME-owned submission data.
app.get('/api/user/modalities', authenticate, requireRole('BME'), async (req,res) => {
  const q = await pool.query(`SELECT m.id,m.ae_title,m.description,m.device_name,m.pacs_ip::text AS pacs_ip,
    s.submitted_ip::text AS submitted_ip,s.location,s.submitted_by,s.updated_at,
    CASE WHEN s.id IS NULL THEN 'PENDING' WHEN m.pacs_ip=s.submitted_ip THEN 'MATCH' ELSE 'MISMATCH' END AS validation_status
    FROM pacs_modalities m LEFT JOIN user_ip_submissions s ON s.modality_id=m.id ORDER BY m.ae_title`);
  const flagged = buildDuplicateFlags(q.rows);
  res.json({ modalities: flagged.map((row) => {
    const ownSubmission = String(row.submitted_by) === String(req.user.id);
    const { pacs_ip, submitted_by, ...safeRow } = row;
    return {
      ...safeRow,
      submitted_ip: ownSubmission ? row.submitted_ip : null,
      location: ownSubmission ? row.location : null,
      updated_at: ownSubmission ? row.updated_at : null,
      validation_status: ownSubmission ? row.validation_status : 'PENDING',
      submission_status: ownSubmission ? 'SUBMITTED' : 'PENDING',
    };
  }) });
});

app.post('/api/user/modalities/:id/duplicate-check', authenticate, requireRole('BME'), async (req,res) => {
  const id = Number(req.params.id);
  const ip = String(req.body?.ip ?? req.body?.submitted_ip ?? '').trim();
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid modality ID' });
  if (!ip) return res.status(400).json({ error: 'Submitted IP is required' });
  try {
    const q = await pool.query(`SELECT m.id,m.ae_title,m.pacs_ip::text AS pacs_ip,s.submitted_ip::text AS submitted_ip
      FROM pacs_modalities m LEFT JOIN user_ip_submissions s ON s.modality_id=m.id`);
    if (!q.rows.some((row) => String(row.id) === String(id))) return res.status(404).json({ error: 'Modality not found' });
    const normalized = await pool.query('SELECT host($1::inet) AS ip', [ip]);
    return res.json({ duplicate_flags: getDraftDuplicateFlags(q.rows, id, normalized.rows[0].ip) });
  } catch (e) {
    if (e.code === '22P02') return res.status(400).json({ error: 'Enter a valid IPv4 or IPv6 address' });
    console.error(e); return res.status(500).json({ error: 'Unable to check duplicate IP status' });
  }
});

app.put('/api/user/modalities/:id/ip', authenticate, requireRole('BME'), async (req,res) => {
  const id = Number(req.params.id);
  const payloadId = req.body?.modality_id == null ? id : Number(req.body.modality_id);
  const ip = String(req.body?.ip ?? req.body?.submitted_ip ?? '').trim();
  const locationProvided = Object.prototype.hasOwnProperty.call(req.body || {}, 'location');
  const location = req.body?.location == null || String(req.body.location).trim() === '' ? null : String(req.body.location).trim();
  if (!Number.isSafeInteger(id) || id < 1 || payloadId !== id) return res.status(400).json({ error: 'Invalid modality ID' });
  if (location !== null && location.length > 255) return res.status(400).json({ error: 'Location must be 255 characters or fewer' });
  // PostgreSQL INET cast validates the submitted IPv4/IPv6 address.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const exists = await client.query('SELECT id FROM pacs_modalities WHERE id=$1', [id]);
    if (!exists.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Modality not found' }); }
    const previous = await client.query('SELECT id,submitted_by FROM user_ip_submissions WHERE modality_id=$1 FOR UPDATE', [id]);
    if (previous.rowCount && String(previous.rows[0].submitted_by) !== String(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'This modality has a submission owned by another BME account' });
    }
    const action = previous.rowCount ? 'UPDATE' : 'INSERT';
    const saved = await client.query(`INSERT INTO user_ip_submissions (modality_id,submitted_ip,submitted_by,location) VALUES ($1,$2::inet,$3,$4)
      ON CONFLICT (modality_id) DO UPDATE SET submitted_ip=EXCLUDED.submitted_ip,submitted_by=EXCLUDED.submitted_by,
        location=CASE WHEN $5 THEN EXCLUDED.location ELSE user_ip_submissions.location END,updated_at=NOW()
      RETURNING location`, [id,ip,req.user.id,location,locationProvided]);
    const savedLocation = saved.rows[0].location;
    await client.query(`INSERT INTO user_ip_submission_history (modality_id,submitted_ip,submitted_by,action,location) VALUES ($1,$2::inet,$3,$4,$5)`, [id,ip,req.user.id,action,savedLocation]);
    const status = await client.query(`SELECT CASE WHEN m.pacs_ip=$2::inet THEN 'MATCH' ELSE 'MISMATCH' END AS validation_status FROM pacs_modalities m WHERE m.id=$1`, [id,ip]);
    await client.query('COMMIT');
    const flagsQuery = await client.query(`SELECT m.id,m.ae_title,m.pacs_ip::text AS pacs_ip,s.submitted_ip::text AS submitted_ip
      FROM pacs_modalities m LEFT JOIN user_ip_submissions s ON s.modality_id=m.id`);
    const duplicateFlags = buildDuplicateFlags(flagsQuery.rows).find((row) => String(row.id) === String(id));
    res.json({ message: 'IP saved', modality_id: id, submitted_ip: ip, location: savedLocation,
      validation_status: status.rows[0].validation_status,
      duplicate_flags: {
        ae_title_duplicate: duplicateFlags.ae_title_duplicate,
        pacs_ip_duplicate: duplicateFlags.pacs_ip_duplicate,
        submitted_ip_duplicate: duplicateFlags.submitted_ip_duplicate,
        cross_reference_ip_conflict: duplicateFlags.cross_reference_ip_conflict,
      } });
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '22P02') return res.status(400).json({ error: 'Enter a valid IPv4 or IPv6 address' });
    console.error(e); res.status(500).json({ error: 'Unable to save IP' });
  } finally { client.release(); }
});

app.get('/api/admin/dashboard', authenticate, requireRole('ADMIN'), async (_req,res) => {
  const q = await pool.query(`SELECT m.id,m.ae_title,m.pacs_ip::text AS pacs_ip,s.submitted_ip::text AS submitted_ip,
    CASE WHEN s.id IS NULL THEN 'PENDING' WHEN m.pacs_ip=s.submitted_ip THEN 'MATCH' ELSE 'MISMATCH' END AS validation_status
    FROM pacs_modalities m LEFT JOIN user_ip_submissions s ON s.modality_id=m.id`);
  const rows = buildDuplicateFlags(q.rows);
  const duplicateStats = getDuplicateStats(rows);
  res.json({
    total: rows.length,
    matched: rows.filter((row) => row.validation_status === 'MATCH').length,
    mismatched: rows.filter((row) => row.validation_status === 'MISMATCH').length,
    pending: rows.filter((row) => row.validation_status === 'PENDING').length,
    ...duplicateStats,
  });
});
app.get('/api/admin/modalities', authenticate, requireRole('ADMIN'), async (_req,res) => {
  const q = await pool.query(`SELECT v.*,s.location FROM admin_modality_ip_status v
    LEFT JOIN user_ip_submissions s ON s.modality_id=v.id ORDER BY
    CASE v.validation_status WHEN 'MISMATCH' THEN 1 WHEN 'PENDING' THEN 2 ELSE 3 END,v.ae_title`);
  res.json({ modalities: buildPacsMappingValidation(buildDuplicateFlags(q.rows)) });
});
app.get('/api/admin/modalities/:id/history', authenticate, requireRole('ADMIN'), async (req,res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid modality ID' });
  const q = await pool.query(`SELECT h.id,h.submitted_ip::text AS submitted_ip,h.location,h.action,h.created_at,
    u.username AS submitted_by FROM user_ip_submission_history h JOIN users u ON u.id=h.submitted_by
    WHERE h.modality_id=$1 ORDER BY h.created_at DESC,h.id DESC`, [id]);
  res.json({ history: q.rows });
});

app.use((err,_req,res,_next) => { console.error(err); res.status(500).json({ error: 'Unexpected server error' }); });
const port = Number(process.env.PORT || 4000);
// Default to localhost only: reachable through nginx, not directly from the network.
const host = process.env.HOST || '127.0.0.1';
if (process.env.NODE_ENV !== 'test') {
  app.listen(port, host, () => console.log(`PACS IP API listening on http://${host}:${port}`));
}

export { app };
