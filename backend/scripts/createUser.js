import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import 'dotenv/config';
import { pool } from '../src/db.js';
const [username, roleArg] = process.argv.slice(2);
const role = String(roleArg || '').toUpperCase();
if (!username || !['ADMIN','USER'].includes(role)) { console.error('Usage: npm run user:create -- <username> <ADMIN|USER>'); process.exit(1); }
const rl = readline.createInterface({ input, output });
const password = await rl.question('Password (input will be visible): ');
rl.close();
if (password.length < 12) { console.error('Use a password of at least 12 characters.'); process.exit(1); }
const hash = await bcrypt.hash(password, 12);
await pool.query(`INSERT INTO users (username,password_hash,role_id) SELECT $1,$2,id FROM roles WHERE role_name=$3 ON CONFLICT (username) DO UPDATE SET password_hash=EXCLUDED.password_hash,role_id=EXCLUDED.role_id,is_active=TRUE,updated_at=NOW()`, [username,hash,role]);
console.log(`Created/updated ${role} account: ${username}`);
await pool.end();
