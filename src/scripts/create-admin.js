import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db, initializeDatabase } from '../config/database.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim();
const password = process.env.ADMIN_PASSWORD;
const validEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

try {
  await initializeDatabase();
  if (!validEmail || !name || !password || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set a valid ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD (10-72 bytes) before seeding.');
  }
  const result = await db.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'");
  if (Number(result.rows[0].total) > 0) {
    throw new Error('An admin account already exists; refusing to create another bootstrap admin.');
  }
  await db.execute({
    sql: `
      INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES (?, ?, 'admin', ?, datetime('now'))
    `,
    args: [name, email, await bcrypt.hash(password, 12)],
  });
  console.log(`Administrator created for ${email}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
