import jwt from 'jsonwebtoken';
import { pool } from './db.js';
export async function authenticate(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query(`SELECT u.id, u.username, r.role_name AS role FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=$1 AND u.is_active=TRUE`, [payload.sub]);
    if (!result.rowCount) return res.status(401).json({ error: 'User is inactive or unavailable' });
    req.user = result.rows[0]; next();
  } catch { return res.status(401).json({ error: 'Invalid or expired token' }); }
}
export function requireRole(role) {
  return (req, res, next) => req.user?.role === role ? next() : res.status(403).json({ error: 'Forbidden' });
}
