import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../config/database.js';

const email = "admin@example.com";
const name = "Taskboard Admin";
const password = "password."
const validEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

if (!validEmail || !name || !password || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
  console.error('Set a valid ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD (10-72 bytes) before seeding.');
  process.exitCode = 1;
} else if (db.prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'").get().total > 0) {
  console.error('An admin account already exists; refusing to create another bootstrap admin.');
  process.exitCode = 1;
} else {
  db.prepare(`
    INSERT INTO users (name, email, role, password_hash, verified_at)
    VALUES (?, ?, 'admin', ?, datetime('now'))
  `).run(name, email, await bcrypt.hash(password, 12));
  console.log(`Administrator created for ${email}.`);
}

db.close();
