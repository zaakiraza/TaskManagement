import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.NODE_ENV = 'test';
process.env.TURSO_DATABASE_URL = 'file::memory:';
process.env.JWT_SECRET = 'chat-test-signing-secret';

const [{ generateTaskAssistantReply }, { db, initializeDatabase }, { userRepository }] = await Promise.all([
  import('../modules/chat/chat.service.js'),
  import('../config/database.js'),
  import('../modules/users/users.repository.js'),
]);

test('task assistant executes only the signed-in user MCP tools and returns the model response', async (t) => {
  await initializeDatabase();
  t.after(() => db.close());

  const userInsert = await db.execute({
    sql: `INSERT INTO users (name, email, role, password_hash, verified_at)
      VALUES ('Chat User', 'chat@example.test', 'user', 'hash', datetime('now'))`,
    args: [],
  });
  const user = await userRepository.findById(Number(userInsert.lastInsertRowid));
  await db.execute({
    sql: `INSERT INTO tasks (title, description, status, priority, assigned_user_id, created_by_id)
      VALUES ('Review chatbot flow', 'Check the MCP integration.', 'todo', 'high', ?, ?)`,
    args: [user.id, user.id],
  });

  const requests = [];
  let generation = 0;
  const modelClient = {
    models: {
      async generateContent(request) {
        requests.push(request);
        generation += 1;
        if (generation === 1) {
          return {
            functionCalls: [{ name: 'list_tasks', args: { status: 'todo' }, id: 'tool-call-1' }],
            candidates: [{
              content: {
                role: 'model',
                parts: [{ functionCall: { name: 'list_tasks', args: { status: 'todo' }, id: 'tool-call-1' } }],
              },
            }],
          };
        }
        return { text: 'You have one to-do task: Review chatbot flow.' };
      },
    },
  };

  const reply = await generateTaskAssistantReply({
    user,
    message: 'What task should I work on?',
    history: [],
  }, { modelClient });

  assert.equal(reply, 'You have one to-do task: Review chatbot flow.');
  assert.equal(requests.length, 2);
  const toolNames = requests[0].config.tools[0].functionDeclarations.map((tool) => tool.name);
  assert.deepEqual(toolNames, ['list_tasks', 'get_task', 'list_task_comments']);
  const toolReply = requests[1].contents.at(-1).parts[0].functionResponse.response.result;
  assert.match(toolReply, /Review chatbot flow/);
});
