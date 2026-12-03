import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

process.env.NODE_ENV = 'test';
process.env.TURSO_DATABASE_URL = 'file::memory:';
process.env.JWT_SECRET = 'oauth-test-signing-secret';
process.env.PUBLIC_BASE_URL = 'http://localhost:8000';

const [{ default: app }, { db, initializeDatabase }, bcryptModule] = await Promise.all([
  import('../../app.js'),
  import('../config/database.js'),
  import('bcryptjs'),
]);
const bcrypt = bcryptModule.default;

test('OAuth PKCE signs in a Kanboard user and authorizes HTTP MCP calls', async (t) => {
  await initializeDatabase();
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    db.close();
  }));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;

  await db.execute({
    sql: `
      INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES ('MCP User', 'mcp@example.test', 'user', ?, datetime('now'))
    `,
    args: [await bcrypt.hash('mcp-password-123', 4)],
  });
  const userResult = await db.execute({
    sql: 'SELECT id FROM users WHERE email = ?',
    args: ['mcp@example.test'],
  });
  const userId = Number(userResult.rows[0].id);
  const otherUserResult = await db.execute({
    sql: `
      INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES ('Other User', 'other@example.test', 'user', ?, datetime('now'))
    `,
    args: [await bcrypt.hash('other-password-123', 4)],
  });
  const otherUserId = Number(otherUserResult.lastInsertRowid);
  await db.execute({
    sql: `
      INSERT INTO tasks (title, description, status, priority, assigned_user_id, created_by_id)
      VALUES ('Visible task', 'Assigned to this user', 'todo', 'high', ?, ?)
    `,
    args: [userId, userId],
  });
  await db.execute({
    sql: `
      INSERT INTO tasks (title, description, status, priority, assigned_user_id, created_by_id)
      VALUES ('Another user task', 'Not assigned to this user', 'todo', 'high', ?, ?)
    `,
    args: [otherUserId, otherUserId],
  });

  const redirectUri = 'http://127.0.0.1:49152/callback';
  const registered = await fetch(`${origin}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Kanboard MCP OAuth test',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  assert.equal(registered.status, 201);
  const client = await registered.json();

  const verifier = Buffer.from('oauth-pkce-test-verifier-with-at-least-43-characters').toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const authorizationUrl = new URL(`${origin}/authorize`);
  authorizationUrl.search = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    scope: 'tasks:read',
    state: 'test-state-value',
    resource: 'http://localhost:8000/api/mcp',
  });
  const authorizationPage = await fetch(authorizationUrl);
  assert.equal(authorizationPage.status, 200);
  const page = await authorizationPage.text();
  const requestId = page.match(/name="requestId" value="([a-f0-9]{64})"/)?.[1];
  assert.ok(requestId, 'authorization should render a one-time sign-in form');

  const approval = await fetch(`${origin}/oauth/approve`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      requestId,
      email: 'mcp@example.test',
      password: 'mcp-password-123',
    }),
    redirect: 'manual',
  });
  assert.equal(approval.status, 302);
  const callback = new URL(approval.headers.get('location'));
  assert.equal(callback.origin, new URL(redirectUri).origin);
  assert.equal(callback.searchParams.get('state'), 'test-state-value');
  const authorizationCode = callback.searchParams.get('code');
  assert.ok(authorizationCode);

  const tokenResponse = await fetch(`${origin}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code: authorizationCode,
      code_verifier: verifier,
      resource: 'http://localhost:8000/api/mcp',
    }),
  });
  const tokenBody = await tokenResponse.text();
  assert.equal(tokenResponse.status, 200, tokenBody);
  const tokens = JSON.parse(tokenBody);
  assert.equal(tokens.token_type, 'bearer');
  assert.ok(tokens.access_token);
  assert.ok(tokens.refresh_token);

  const unauthenticated = await fetch(`${origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  assert.equal(unauthenticated.status, 401);

  const mcpClient = new Client({ name: 'oauth-test-client', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${origin}/api/mcp`), {
    fetch: (input, init = {}) => {
      const headers = new Headers(init.headers);
      headers.set('authorization', `Bearer ${tokens.access_token}`);
      return fetch(input, { ...init, headers });
    },
  });
  await mcpClient.connect(transport);
  t.after(() => mcpClient.close());
  const listedTools = await mcpClient.listTools();
  assert.ok(listedTools.tools.some((tool) => tool.name === 'list_tasks'));
  const toolResult = await mcpClient.callTool({
    name: 'list_tasks',
    arguments: { priority: 'high' },
  });
  assert.equal(toolResult.isError, undefined);
  assert.match(toolResult.content[0].text, /Visible task/);
  assert.match(toolResult.content[0].text, /Another user task/);

  const deniedTask = await mcpClient.callTool({
    name: 'get_task',
    arguments: { taskId: 2 },
  });
  assert.equal(deniedTask.isError, true);
  assert.match(deniedTask.content[0].text, /do not have access/);

  const refreshedResponse = await fetch(`${origin}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: tokens.refresh_token,
      resource: 'http://localhost:8000/api/mcp',
    }),
  });
  assert.equal(refreshedResponse.status, 200);
  const refreshedTokens = await refreshedResponse.json();
  assert.ok(refreshedTokens.access_token);
  assert.notEqual(refreshedTokens.refresh_token, tokens.refresh_token);

  const reusedRefreshResponse = await fetch(`${origin}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: client.client_id,
      refresh_token: tokens.refresh_token,
      resource: 'http://localhost:8000/api/mcp',
    }),
  });
  assert.equal(reusedRefreshResponse.status, 400, 'refresh tokens must rotate on use');

  const replay = await fetch(`${origin}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code: authorizationCode,
      code_verifier: verifier,
      resource: 'http://localhost:8000/api/mcp',
    }),
  });
  assert.equal(replay.status, 400, 'authorization code must be one-time use');
});
