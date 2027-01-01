import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { pool } from './db.js';
import { authenticate, requireRole } from './auth.js';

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

// User endpoint deliberately excludes PACS IP, port, and all other-user information.
app.get('/api/user/modalities', authenticate, requireRole('USER'), async (_req,res) => {
  const q = await pool.query(`SELECT m.id,m.ae_title,m.description,m.device_name,s.submitted_ip::text AS submitted_ip,s.updated_at FROM pacs_modalities m LEFT JOIN user_ip_submissions s ON s.modality_id=m.id ORDER BY m.ae_title`);
  res.json({ modalities: q.rows });
});

app.put('/api/user/modalities/:id/ip', authenticate, requireRole('USER'), async (req,res) => {
  const id = Number(req.params.id);
  const ip = String(req.body?.ip || '').trim();
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid modality ID' });
  // PostgreSQL INET cast validates the submitted IPv4/IPv6 address.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const exists = await client.query('SELECT id FROM pacs_modalities WHERE id=$1', [id]);
    if (!exists.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Modality not found' }); }
    const previous = await client.query('SELECT id FROM user_ip_submissions WHERE modality_id=$1 FOR UPDATE', [id]);
    const action = previous.rowCount ? 'UPDATE' : 'INSERT';
    await client.query(`INSERT INTO user_ip_submissions (modality_id,submitted_ip,submitted_by) VALUES ($1,$2::inet,$3)
      ON CONFLICT (modality_id) DO UPDATE SET submitted_ip=EXCLUDED.submitted_ip,submitted_by=EXCLUDED.submitted_by,updated_at=NOW()`, [id,ip,req.user.id]);
    await client.query(`INSERT INTO user_ip_submission_history (modality_id,submitted_ip,submitted_by,action) VALUES ($1,$2::inet,$3,$4)`, [id,ip,req.user.id,action]);
    const status = await client.query(`SELECT CASE WHEN m.pacs_ip=$2::inet THEN 'MATCH' ELSE 'MISMATCH' END AS validation_status FROM pacs_modalities m WHERE m.id=$1`, [id,ip]);
    await client.query('COMMIT');
    res.json({ message: 'IP saved', validation_status: status.rows[0].validation_status });
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '22P02') return res.status(400).json({ error: 'Enter a valid IPv4 or IPv6 address' });
    console.error(e); res.status(500).json({ error: 'Unable to save IP' });
  } finally { client.release(); }
});

app.get('/api/admin/dashboard', authenticate, requireRole('ADMIN'), async (_req,res) => {
  const q = await pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE validation_status='MATCH')::int AS matched, COUNT(*) FILTER (WHERE validation_status='MISMATCH')::int AS mismatched, COUNT(*) FILTER (WHERE validation_status='PENDING')::int AS pending FROM admin_modality_ip_status`);
  res.json(q.rows[0]);
});
app.get('/api/admin/modalities', authenticate, requireRole('ADMIN'), async (_req,res) => {
  const q = await pool.query(`SELECT * FROM admin_modality_ip_status ORDER BY CASE validation_status WHEN 'MISMATCH' THEN 1 WHEN 'PENDING' THEN 2 ELSE 3 END, ae_title`);
  res.json({ modalities: q.rows });
});

app.use((err,_req,res,_next) => { console.error(err); res.status(500).json({ error: 'Unexpected server error' }); });
const port = Number(process.env.PORT || 4000);
// Default to localhost only: reachable through nginx, not directly from the network.
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => console.log(`PACS IP API listening on http://${host}:${port}`));
