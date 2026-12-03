import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { db, initializeDatabase } from '../config/database.js';

const tables = [
  {
    name: 'users',
    columns: [
      'id', 'name', 'email', 'role', 'password_hash', 'verified_at',
      'verification_token_hash', 'verification_expires_at', 'created_at',
    ],
  },
  {
    name: 'tasks',
    columns: [
      'id', 'title', 'description', 'status', 'priority', 'due_date',
      'assigned_user_id', 'created_by_id', 'created_at', 'updated_at',
    ],
  },
  {
    name: 'comments',
    columns: ['id', 'task_id', 'user_id', 'body', 'created_at'],
  },
];

export async function copyCoreTables(source, target) {
  for (const table of tables) {
    const result = await target.execute(`SELECT COUNT(*) AS count FROM ${table.name}`);
    if (Number(result.rows[0].count) > 0) {
      throw new Error(`Turso table "${table.name}" is not empty; migration stopped without copying data.`);
    }
  }

  const statements = [];
  const counts = {};
  for (const table of tables) {
    const columns = table.columns.join(', ');
    const sourceRows = await source.execute(`SELECT ${columns} FROM ${table.name} ORDER BY id`);
    const placeholders = table.columns.map(() => '?').join(', ');
    statements.push(...sourceRows.rows.map((row) => ({
      sql: `INSERT INTO ${table.name} (${columns}) VALUES (${placeholders})`,
      args: table.columns.map((column) => row[column]),
    })));
    counts[table.name] = sourceRows.rows.length;
  }

  const transaction = await target.transaction('write');
  try {
    for (let start = 0; start < statements.length; start += 100) {
      await transaction.batch(statements.slice(start, start + 100));
    }
    await transaction.commit();
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'Migration failed and its transaction could not be rolled back.');
    }
    throw error;
  }
  return counts;
}

async function main() {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before migrating.');
  }
  const sourceFile = path.resolve(process.env.DATABASE_FILE || './data/taskboard.sqlite');
  const source = createClient({ url: pathToFileURL(sourceFile).href });
  try {
    await initializeDatabase();
    const counts = await copyCoreTables(source, db);
    console.log(`Migrated users: ${counts.users}, tasks: ${counts.tasks}, comments: ${counts.comments}.`);
  } finally {
    source.close();
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
