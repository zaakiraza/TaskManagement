import { db } from '../config/database.js';

export const oauthRepository = {
  async getClient(clientId) {
    const result = await db.execute({
      sql: 'SELECT client_data FROM oauth_clients WHERE client_id = ?',
      args: [clientId],
    });
    const row = result.rows[0];
    return row ? JSON.parse(row.client_data) : undefined;
  },
  async registerClient(client) {
    await db.execute({
      sql: 'INSERT INTO oauth_clients (client_id, client_data) VALUES (?, ?)',
      args: [client.client_id, JSON.stringify(client)],
    });
    return client;
  },
  async createPendingAuthorization(authorization) {
    await db.execute({
      sql: `
        INSERT INTO oauth_pending_authorizations
          (id, client_id, redirect_uri, state, code_challenge, resource, scope)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        authorization.id,
        authorization.clientId,
        authorization.redirectUri,
        authorization.state,
        authorization.codeChallenge,
        authorization.resource,
        authorization.scope,
      ],
    });
  },
  async consumePendingAuthorization(id) {
    const result = await db.execute({
      sql: `
        DELETE FROM oauth_pending_authorizations
        WHERE id = ? AND created_at >= datetime('now', '-10 minutes')
        RETURNING *
      `,
      args: [id],
    });
    return result.rows[0];
  },
  async createAuthorizationCode(code) {
    await db.execute({
      sql: `
        INSERT INTO oauth_authorization_codes
          (code_hash, client_id, user_id, redirect_uri, code_challenge, resource, scope, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        code.codeHash, code.clientId, code.userId, code.redirectUri,
        code.codeChallenge, code.resource, code.scope, code.expiresAt,
      ],
    });
  },
  async findAuthorizationCode(codeHash, clientId) {
    const result = await db.execute({
      sql: `
        SELECT * FROM oauth_authorization_codes
        WHERE code_hash = ? AND client_id = ? AND expires_at > ?
      `,
      args: [codeHash, clientId, Date.now()],
    });
    return result.rows[0];
  },
  async consumeAuthorizationCode(codeHash, clientId, redirectUri) {
    const result = await db.execute({
      sql: `
        DELETE FROM oauth_authorization_codes
        WHERE code_hash = ? AND client_id = ? AND redirect_uri = ? AND expires_at > ?
        RETURNING *
      `,
      args: [codeHash, clientId, redirectUri, Date.now()],
    });
    return result.rows[0];
  },
  async createAccessToken({ tokenId, clientId, userId, expiresAt }) {
    await db.execute({
      sql: `
        INSERT INTO oauth_access_tokens (token_id, client_id, user_id, expires_at)
        VALUES (?, ?, ?, ?)
      `,
      args: [tokenId, clientId, userId, expiresAt],
    });
  },
  async findAccessToken(tokenId) {
    const result = await db.execute({
      sql: `
        SELECT * FROM oauth_access_tokens
        WHERE token_id = ? AND revoked_at IS NULL AND expires_at > ?
      `,
      args: [tokenId, Date.now()],
    });
    return result.rows[0];
  },
  async revokeAccessToken(tokenId) {
    await db.execute({
      sql: 'UPDATE oauth_access_tokens SET revoked_at = ? WHERE token_id = ?',
      args: [Date.now(), tokenId],
    });
  },
  async createRefreshToken({ tokenHash, clientId, userId, resource, scope, expiresAt }) {
    await db.execute({
      sql: `
        INSERT INTO oauth_refresh_tokens
          (token_hash, client_id, user_id, resource, scope, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [tokenHash, clientId, userId, resource, scope, expiresAt],
    });
  },
  async consumeRefreshToken(tokenHash, clientId) {
    const result = await db.execute({
      sql: `
        UPDATE oauth_refresh_tokens SET revoked_at = ?
        WHERE token_hash = ? AND client_id = ? AND expires_at > ? AND revoked_at IS NULL
        RETURNING *
      `,
      args: [Date.now(), tokenHash, clientId, Date.now()],
    });
    return result.rows[0];
  },
  async revokeRefreshToken(tokenHash, clientId) {
    await db.execute({
      sql: `
        UPDATE oauth_refresh_tokens SET revoked_at = ?
        WHERE token_hash = ? AND client_id = ?
      `,
      args: [Date.now(), tokenHash, clientId],
    });
  },
};
