import { db } from '../../config/database.js';

function firstRow(result) {
  return result.rows[0];
}

export const userRepository = {
  async findById(id) {
    return firstRow(await db.execute({
      sql: 'SELECT * FROM users WHERE id = ?',
      args: [id],
    }));
  },
  async findByEmail(email) {
    return firstRow(await db.execute({
      sql: 'SELECT * FROM users WHERE email = ? COLLATE NOCASE',
      args: [email],
    }));
  },
  async findByVerificationToken(tokenHash) {
    return firstRow(await db.execute({
      sql: 'SELECT * FROM users WHERE verification_token_hash = ?',
      args: [tokenHash],
    }));
  },
  async list() {
    const result = await db.execute(`
      SELECT id, name, email, role, verified_at, created_at
      FROM users ORDER BY name COLLATE NOCASE
    `);
    return result.rows;
  },
  async create({ name, email, role, tokenHash, expiresAt }) {
    const result = await db.execute({
      sql: `
        INSERT INTO users (name, email, role, verification_token_hash, verification_expires_at)
        VALUES (?, ?, ?, ?, ?)
      `,
      args: [name, email, role, tokenHash, expiresAt],
    });
    return Number(result.lastInsertRowid);
  },
  async updateVerification(id, passwordHash) {
    const result = await db.execute({
      sql: `
        UPDATE users SET password_hash = ?, verified_at = datetime('now'),
          verification_token_hash = NULL, verification_expires_at = NULL
        WHERE id = ?
      `,
      args: [passwordHash, id],
    });
    return result.rowsAffected;
  },
  async setVerificationToken(id, tokenHash, expiresAt) {
    const result = await db.execute({
      sql: 'UPDATE users SET verification_token_hash = ?, verification_expires_at = ? WHERE id = ?',
      args: [tokenHash, expiresAt, id],
    });
    return result.rowsAffected;
  },
};
