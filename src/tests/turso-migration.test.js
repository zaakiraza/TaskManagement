import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@libsql/client';

process.env.NODE_ENV = 'test';
process.env.TURSO_DATABASE_URL = 'file::memory:';

const [{ copyCoreTables }, { db, initializeDatabase }] = await Promise.all([
  import('../scripts/migrate-to-turso.js'),
  import('../config/database.js'),
]);

test('copies existing SQLite users, tasks, and comments into an empty Turso-compatible database', async (t) => {
  const source = createClient({ url: 'file::memory:' });
  const failedTarget = createClient({ url: 'file::memory:' });
  await initializeDatabase();
  t.after(() => {
    source.close();
    failedTarget.close();
    db.close();
  });

  await source.batch([
    {
      sql: `CREATE TABLE users (
        id INTEGER PRIMARY KEY, name TEXT, email TEXT, role TEXT, password_hash TEXT,
        verified_at TEXT, verification_token_hash TEXT, verification_expires_at TEXT, created_at TEXT
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE tasks (
        id INTEGER PRIMARY KEY, title TEXT, description TEXT, status TEXT, priority TEXT,
        due_date TEXT, assigned_user_id INTEGER, created_by_id INTEGER, created_at TEXT, updated_at TEXT
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE comments (
        id INTEGER PRIMARY KEY, task_id INTEGER, user_id INTEGER, body TEXT, created_at TEXT
      )`,
      args: [],
    },
    {
      sql: `INSERT INTO users (id,name,email,role,password_hash,verified_at,created_at)
        VALUES (7,'A User','a@example.test','user','hash','2026-01-01','2026-01-01')`,
      args: [],
    },
    {
      sql: `INSERT INTO tasks (id,title,description,status,priority,assigned_user_id,created_by_id,created_at,updated_at)
        VALUES (11,'A task','A description','todo','high',7,7,'2026-01-01','2026-01-01')`,
      args: [],
    },
    {
      sql: `INSERT INTO comments (id,task_id,user_id,body,created_at)
        VALUES (13,11,7,'A comment','2026-01-01')`,
      args: [],
    },
  ], 'write');

  const counts = await copyCoreTables(source, db);
  assert.deepEqual(counts, { users: 1, tasks: 1, comments: 1 });
  const task = await db.execute('SELECT id, title FROM tasks WHERE id = 11');
  assert.equal(task.rows[0].title, 'A task');
  const comment = await db.execute('SELECT body FROM comments WHERE id = 13');
  assert.equal(comment.rows[0].body, 'A comment');
  await assert.rejects(copyCoreTables(source, db), /is not empty/);

  await failedTarget.batch([
    {
      sql: `CREATE TABLE users (
        id INTEGER PRIMARY KEY, name TEXT, email TEXT, role TEXT, password_hash TEXT,
        verified_at TEXT, verification_token_hash TEXT, verification_expires_at TEXT, created_at TEXT
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE tasks (
        id INTEGER PRIMARY KEY, title TEXT, description TEXT, status TEXT, priority TEXT,
        due_date TEXT, assigned_user_id INTEGER, created_by_id INTEGER, created_at TEXT, updated_at TEXT
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE comments (
        id INTEGER PRIMARY KEY, task_id INTEGER, user_id INTEGER, body TEXT, created_at TEXT
      )`,
      args: [],
    },
    {
      sql: `CREATE TRIGGER reject_task BEFORE INSERT ON tasks
        BEGIN SELECT RAISE(FAIL, 'test migration failure'); END`,
      args: [],
    },
  ], 'write');
  await assert.rejects(copyCoreTables(source, failedTarget), /test migration failure/);
  const rolledBackUsers = await failedTarget.execute('SELECT COUNT(*) AS count FROM users');
  assert.equal(Number(rolledBackUsers.rows[0].count), 0);
});
