import { db } from '../../config/database.js';

export const userRepository = {
  findById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  findByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
  },
  findByVerificationToken(tokenHash) {
    return db.prepare('SELECT * FROM users WHERE verification_token_hash = ?').get(tokenHash);
  },
  list() {
    return db.prepare(
      'SELECT id, name, email, role, verified_at, created_at FROM users ORDER BY name COLLATE NOCASE',
    ).all();
  },
  create({ name, email, role, tokenHash, expiresAt }) {
    return db.prepare(`
      INSERT INTO users (name, email, role, verification_token_hash, verification_expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, email, role, tokenHash, expiresAt).lastInsertRowid;
  },
  updateVerification(id, passwordHash) {
    return db.prepare(`
      UPDATE users SET password_hash = ?, verified_at = datetime('now'),
        verification_token_hash = NULL, verification_expires_at = NULL
      WHERE id = ?
    `).run(passwordHash, id).changes;
  },
  setVerificationToken(id, tokenHash, expiresAt) {
    return db.prepare(`
      UPDATE users SET verification_token_hash = ?, verification_expires_at = ? WHERE id = ?
    `).run(tokenHash, expiresAt, id).changes;
  },
};
