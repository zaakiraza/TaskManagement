import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { InvalidGrantError, InvalidScopeError, InvalidTargetError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { AppError } from '../shared/app-error.js';
import { jwtSecret } from '../shared/jwt-config.js';
import { authService } from '../modules/auth/auth.service.js';
import { userRepository } from '../modules/users/users.repository.js';
import { oauthRepository } from './oauth.repository.js';

const ACCESS_TOKEN_SECONDS = 15 * 60;
const REFRESH_TOKEN_SECONDS = 30 * 24 * 60 * 60;
const supportedScope = 'tasks:read';

export const publicBaseUrl = new URL(
  process.env.PUBLIC_BASE_URL
    ? `${process.env.PUBLIC_BASE_URL.replace(/\/+$/, '')}/`
    : process.env.NODE_ENV === 'production'
      ? (() => { throw new Error('PUBLIC_BASE_URL must be configured in production.'); })()
      : 'http://localhost:8000/',
);
export const resourceUrl = new URL('/api/mcp', publicBaseUrl);
export const resourceMetadataUrl = new URL(
  `/.well-known/oauth-protected-resource${resourceUrl.pathname}`,
  publicBaseUrl,
).href;

const hash = (value) => createHash('sha256').update(value).digest('hex');
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function createLoginPage({ requestId, clientName, scope, errorMessage = '' }) {
  const error = errorMessage
    ? `<p role="alert" style="color:#a63e4b">${escapeHtml(errorMessage)}</p>`
    : '';
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Authorize Kanboard MCP</title>
<body style="font:16px system-ui;max-width:440px;margin:10vh auto;padding:24px;color:#20233a">
<h1>Authorize Kanboard</h1>
<p><strong>${escapeHtml(clientName || 'An MCP client')}</strong> is requesting read-only access to your tasks and comments.</p>
<p>Requested permission: ${escapeHtml(scope || supportedScope)}</p>
${error}
<form method="post" action="${escapeHtml(new URL('/oauth/approve', publicBaseUrl).pathname)}">
<input type="hidden" name="requestId" value="${escapeHtml(requestId)}">
<p><label>Email<br><input name="email" type="email" required autocomplete="username" style="width:100%;padding:10px"></label></p>
<p><label>Kanboard password<br><input name="password" type="password" required autocomplete="current-password" style="width:100%;padding:10px"></label></p>
<button type="submit" style="padding:11px 16px">Sign in and authorize</button>
</form></body></html>`;
}

export const oauthProvider = {
  clientsStore: {
    getClient: (clientId) => oauthRepository.getClient(clientId),
    registerClient: (client) => oauthRepository.registerClient(client),
  },

  async authorize(client, params, res) {
    const scopes = params.scopes?.length ? params.scopes : [supportedScope];
    if (scopes.some((scope) => scope !== supportedScope)) {
      throw new InvalidScopeError('This MCP server supports only the tasks:read scope.');
    }
    if (params.resource && params.resource.href !== resourceUrl.href) {
      throw new InvalidTargetError('The requested OAuth resource is not supported.');
    }

    const requestId = randomBytes(32).toString('hex');
    await oauthRepository.createPendingAuthorization({
      id: requestId,
      clientId: client.client_id,
      redirectUri: params.redirectUri,
      state: params.state || null,
      codeChallenge: params.codeChallenge,
      resource: resourceUrl.href,
      scope: scopes.join(' '),
    });

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; form-action 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
    res.type('html').send(createLoginPage({
      requestId,
      clientName: client.client_name,
      scope: scopes.join(' '),
    }));
  },

  async challengeForAuthorizationCode(client, authorizationCode) {
    const record = await oauthRepository.findAuthorizationCode(hash(authorizationCode), client.client_id);
    if (!record) throw new InvalidGrantError('Authorization code is invalid or expired.');
    return record.code_challenge;
  },

  async exchangeAuthorizationCode(client, authorizationCode, _codeVerifier, redirectUri, resource) {
    const expectedResource = resource?.href || resourceUrl.href;
    const record = await oauthRepository.consumeAuthorizationCode(
      hash(authorizationCode),
      client.client_id,
      redirectUri,
    );
    if (!record || record.resource !== expectedResource) {
      throw new InvalidGrantError('Authorization code is invalid, expired, or bound to another resource.');
    }
    return issueTokens({
      clientId: record.client_id,
      userId: Number(record.user_id),
      resource: record.resource,
      scope: record.scope,
    });
  },

  async exchangeRefreshToken(client, refreshToken, scopes, resource) {
    const record = await oauthRepository.consumeRefreshToken(hash(refreshToken), client.client_id);
    if (!record) throw new InvalidGrantError('Refresh token is invalid, expired, or already used.');
    const requestedScopes = scopes?.length ? scopes : record.scope.split(' ');
    if (requestedScopes.some((scope) => !record.scope.split(' ').includes(scope))) {
      throw new InvalidScopeError('The requested scope exceeds the original authorization.');
    }
    if ((resource?.href || record.resource) !== record.resource) {
      throw new InvalidTargetError('Refresh token is bound to another resource.');
    }
    const user = await userRepository.findById(Number(record.user_id));
    if (!user?.verified_at) throw new InvalidGrantError('The Kanboard account is no longer available.');
    return issueTokens({
      clientId: record.client_id,
      userId: Number(record.user_id),
      resource: record.resource,
      scope: requestedScopes.join(' '),
    });
  },

  async verifyAccessToken(token) {
    const payload = jwt.verify(token, jwtSecret, {
      algorithms: ['HS256'],
      audience: resourceUrl.href,
      issuer: publicBaseUrl.href,
    });
    if (typeof payload === 'string' || typeof payload.jti !== 'string' ||
      typeof payload.sub !== 'string' || typeof payload.client_id !== 'string' ||
      typeof payload.scope !== 'string') {
      throw new Error('Access token has invalid claims.');
    }
    const record = await oauthRepository.findAccessToken(payload.jti);
    if (!record || record.client_id !== payload.client_id ||
      Number(record.user_id) !== Number(payload.sub)) {
      throw new Error('Access token has been revoked.');
    }
    return {
      token,
      clientId: payload.client_id,
      scopes: payload.scope.split(' ').filter(Boolean),
      expiresAt: payload.exp,
      resource: resourceUrl,
      extra: { userId: Number(payload.sub) },
    };
  },

  async revokeToken(client, request) {
    if (request.token_type_hint === 'refresh_token') {
      await oauthRepository.revokeRefreshToken(hash(request.token), client.client_id);
      return;
    }
    try {
      const payload = jwt.verify(request.token, jwtSecret, {
        algorithms: ['HS256'],
        audience: resourceUrl.href,
        issuer: publicBaseUrl.href,
      });
      if (typeof payload !== 'string' && typeof payload.jti === 'string' &&
        payload.client_id === client.client_id) {
        await oauthRepository.revokeAccessToken(payload.jti);
      }
    } catch {
      return;
    }
  },
};

async function issueTokens({ clientId, userId, resource, scope }) {
  const user = await userRepository.findById(userId);
  if (!user?.verified_at) throw new InvalidGrantError('The Kanboard account is no longer available.');

  const now = Math.floor(Date.now() / 1000);
  const tokenId = randomUUID();
  const accessExpiresAt = now + ACCESS_TOKEN_SECONDS;
  const accessToken = jwt.sign({
    client_id: clientId,
    scope,
  }, jwtSecret, {
    algorithm: 'HS256',
    audience: resource,
    issuer: publicBaseUrl.href,
    subject: String(userId),
    jwtid: tokenId,
    expiresIn: ACCESS_TOKEN_SECONDS,
  });

  const refreshToken = randomBytes(48).toString('base64url');
  await Promise.all([
    oauthRepository.createAccessToken({
      tokenId,
      clientId,
      userId,
      expiresAt: accessExpiresAt * 1000,
    }),
    oauthRepository.createRefreshToken({
      tokenHash: hash(refreshToken),
      clientId,
      userId,
      resource,
      scope,
      expiresAt: (now + REFRESH_TOKEN_SECONDS) * 1000,
    }),
  ]);
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: ACCESS_TOKEN_SECONDS,
    refresh_token: refreshToken,
    scope,
  };
}

export async function approveAuthorization(req, res, next) {
  try {
    const requestId = req.body.requestId;
    const email = req.body.email;
    const password = req.body.password;
    if (typeof requestId !== 'string' || typeof email !== 'string' ||
      typeof password !== 'string' || requestId.length !== 64 ||
      email.length > 254 || password.length > 72) {
      res.status(400).type('text').send('Invalid authorization request.');
      return;
    }

    let user;
    try {
      user = await authService.login({ email, password });
    } catch (error) {
      if (!(error instanceof AppError) || ![401, 403].includes(error.status)) throw error;
      res.status(401).type('html').send(createLoginPage({
        requestId,
        clientName: 'The MCP client',
        errorMessage: 'Sign-in failed. Check your account and try again.',
      }));
      return;
    }

    const authorization = await oauthRepository.consumePendingAuthorization(requestId);
    if (!authorization) {
      res.status(400).type('text').send('This authorization request expired. Reconnect your MCP client and try again.');
      return;
    }

    const code = randomBytes(32).toString('base64url');
    await oauthRepository.createAuthorizationCode({
      codeHash: hash(code),
      clientId: authorization.client_id,
      userId: user.id,
      redirectUri: authorization.redirect_uri,
      codeChallenge: authorization.code_challenge,
      resource: authorization.resource || resourceUrl.href,
      scope: authorization.scope || supportedScope,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    const redirect = new URL(authorization.redirect_uri);
    redirect.searchParams.set('code', code);
    if (authorization.state) redirect.searchParams.set('state', authorization.state);
    res.redirect(302, redirect.href);
  } catch (error) {
    next(error);
  }
}
