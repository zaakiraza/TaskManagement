import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.TURSO_DATABASE_URL = 'file::memory:';
process.env.JWT_SECRET = 'test-secret-for-api-tests';
process.env.FRONTEND_ORIGIN = 'http://localhost:4200';

const [{ default: app }, { db, initializeDatabase }, bcryptModule] = await Promise.all([
  import('../../app.js'),
  import('../config/database.js'),
  import('bcryptjs'),
]);
const bcrypt = bcryptModule.default;

test('production session cookies support the deployed cross-origin frontend', async () => {
  const { setSessionCookie, clearSessionCookie } = await import('../shared/auth.js');
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  let setOptions;
  let clearOptions;
  try {
    setSessionCookie({ cookie: (_name, _token, options) => { setOptions = options; } }, 1);
    clearSessionCookie({ clearCookie: (_name, options) => { clearOptions = options; } });
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
  }

  assert.equal(setOptions.sameSite, 'none');
  assert.equal(setOptions.secure, true);
  assert.equal(clearOptions.sameSite, 'none');
  assert.equal(clearOptions.secure, true);
});

test('admin invite, email verification, task assignment, comments and status workflow', async (t) => {
  await initializeDatabase();
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    db.close();
  }));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const api = `http://127.0.0.1:${address.port}/api`;
  const adminInsert = await db.execute({
    sql: `
      INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES ('Admin', 'admin@example.test', 'admin', ?, datetime('now'))
    `,
    args: [await bcrypt.hash('admin-password-123', 4)],
  });
  const adminId = Number(adminInsert.lastInsertRowid);
  assert.ok(adminId);

  const login = async (email, password) => fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const adminLogin = await login('admin@example.test', 'admin-password-123');
  assert.equal(adminLogin.status, 200);
  const adminLoginBody = await adminLogin.json();
  assert.ok(adminLoginBody.token, 'login should return a bearer token for the Angular client');
  const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];
  const bearerMe = await fetch(`${api}/auth/me`, {
    headers: { authorization: `Bearer ${adminLoginBody.token}` },
  });
  assert.equal(bearerMe.status, 200);

  const unauthenticated = await fetch(`${api}/users`);
  assert.equal(unauthenticated.status, 401);

  let emailOutput = '';
  const originalInfo = console.info;
  console.info = (message) => { emailOutput = message; };
  let invite;
  try {
    invite = await fetch(`${api}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ name: 'Jordan User', email: 'jordan@example.test' }),
    });
  } finally {
    console.info = originalInfo;
  }
  assert.equal(invite.status, 201);
  const inviteBody = await invite.json();
  assert.equal(inviteBody.user.verified, false);
  const token = emailOutput.match(/[?&]token=([a-f0-9]+)/)?.[1];
  assert.ok(token, 'development mail should include a verification link');
  assert.equal((await login('jordan@example.test', 'some-password-123')).status, 401);

  const verification = await fetch(`${api}/auth/verify-email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, password: 'jordan-password-123' }),
  });
  assert.equal(verification.status, 200);
  const userLogin = await login('jordan@example.test', 'jordan-password-123');
  assert.equal(userLogin.status, 200);
  const userCookie = userLogin.headers.get('set-cookie').split(';')[0];

  const forbiddenCreate = await fetch(`${api}/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ title: 'Should be denied', assignedUserId: inviteBody.user.id }),
  });
  assert.equal(forbiddenCreate.status, 403);

  const createdTask = await fetch(`${api}/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: adminCookie },
    body: JSON.stringify({
      title: 'Review Angular forms',
      description: 'Check the reactive form flow.',
      status: 'todo',
      priority: 'high',
      dueDate: null,
      assignedUserId: inviteBody.user.id,
    }),
  });
  assert.equal(createdTask.status, 201);
  const task = (await createdTask.json()).task;
  const otherUserInsert = await db.execute({
    sql: `
      INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES ('Taylor User', 'taylor@example.test', 'user', ?, datetime('now'))
    `,
    args: [await bcrypt.hash('taylor-password-123', 4)],
  });
  const otherUserId = Number(otherUserInsert.lastInsertRowid);
  const otherTaskResponse = await fetch(`${api}/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: adminCookie },
    body: JSON.stringify({
      title: 'Prepare Angular slides',
      description: 'Draft a short overview.',
      status: 'todo',
      priority: 'medium',
      dueDate: null,
      assignedUserId: otherUserId,
    }),
  });
  assert.equal(otherTaskResponse.status, 201);
  const otherTask = (await otherTaskResponse.json()).task;

  const userTasks = await fetch(`${api}/tasks?status=todo&search=Angular`, { headers: { cookie: userCookie } });
  assert.equal(userTasks.status, 200);
  const visibleTasks = (await userTasks.json()).tasks;
  assert.equal(visibleTasks.length, 2);
  assert.ok(visibleTasks.some((item) => item.id === task.id));
  const otherVisibleTask = visibleTasks.find((item) => item.id === otherTask.id);
  assert.ok(otherVisibleTask, 'users can see tasks assigned to other users');
  assert.equal(otherVisibleTask.assignedUser.name, 'Taylor User');
  assert.equal('email' in otherVisibleTask.assignedUser, false, 'board task listings do not expose assignee email');

  const forbiddenOtherTask = await fetch(`${api}/tasks/${otherTask.id}`, {
    headers: { cookie: userCookie },
  });
  assert.equal(forbiddenOtherTask.status, 403);

  const forbiddenOtherEdit = await fetch(`${api}/tasks/${otherTask.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ title: 'Edited by another user' }),
  });
  assert.equal(forbiddenOtherEdit.status, 403);

  const forbiddenOtherStatus = await fetch(`${api}/tasks/${otherTask.id}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ status: 'in_progress' }),
  });
  assert.equal(forbiddenOtherStatus.status, 403);

  const forbiddenOtherComment = await fetch(`${api}/tasks/${otherTask.id}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ body: 'I should not be able to comment here.' }),
  });
  assert.equal(forbiddenOtherComment.status, 403);

  const postedComment = await fetch(`${api}/tasks/${task.id}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ body: 'I have started this task.' }),
  });
  assert.equal(postedComment.status, 201);
  assert.equal((await postedComment.json()).comment.body, 'I have started this task.');

  const updatedStatus = await fetch(`${api}/tasks/${task.id}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: userCookie },
    body: JSON.stringify({ status: 'in_progress' }),
  });
  assert.equal(updatedStatus.status, 200);
  assert.equal((await updatedStatus.json()).task.status, 'in_progress');

  const adminDelete = await fetch(`${api}/tasks/${task.id}`, {
    method: 'DELETE',
    headers: { cookie: adminCookie },
  });
  assert.equal(adminDelete.status, 204);
});
