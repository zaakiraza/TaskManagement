import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { TaskboardApiClient } from '../mcp/taskboard-api.js';
import { registerTaskboardTools } from '../mcp/taskboard-tools.js';

test('Taskboard MCP exposes three read-only tools and delegates requests', async (t) => {
  const calls = [];
  const api = {
    async request(path, query) {
      calls.push({ path, query });
      if (path === '/tasks/99') throw new Error('You do not have access to this task.');
      return { tasks: [{ id: 1 }], pagination: { page: 1, total: 1 } };
    },
  };
  const server = new McpServer({ name: 'kanboard-test', version: '1.0.0' });
  registerTaskboardTools(server, api);
  const client = new Client({ name: 'kanboard-test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => {
    await client.close();
    await server.close();
  });

  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    ['get_task', 'list_task_comments', 'list_tasks'],
  );

  const result = await client.callTool({
    name: 'list_tasks',
    arguments: { status: 'todo', page: 2 },
  });
  assert.equal(result.isError, undefined);
  assert.deepEqual(calls[0], { path: '/tasks', query: { status: 'todo', page: 2 } });
  assert.match(result.content[0].text, /"id": 1/);

  const denied = await client.callTool({
    name: 'get_task',
    arguments: { taskId: 99 },
  });
  assert.equal(denied.isError, true);
  assert.match(denied.content[0].text, /do not have access/);
});

test('Taskboard MCP API client authenticates and forwards its session cookie', async () => {
  const requests = [];
  const fakeFetch = async (input, init) => {
    requests.push({ url: new URL(input), init });
    if (new URL(input).pathname.endsWith('/auth/login')) {
      return new Response(JSON.stringify({ user: { id: 7 } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'taskboard_session=test-session; HttpOnly; Path=/; SameSite=Strict',
        },
      });
    }
    return new Response(JSON.stringify({ tasks: [], pagination: { page: 1, total: 0 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const api = new TaskboardApiClient({
    baseUrl: 'http://127.0.0.1:8000/api',
    email: 'mcp-user@example.test',
    password: 'a-test-password',
    fetchImpl: fakeFetch,
  });

  const response = await api.request('/tasks', { status: 'todo' });
  assert.equal(response.pagination.total, 0);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url.pathname, '/api/auth/login');
  assert.equal(requests[1].url.pathname, '/api/tasks');
  assert.equal(requests[1].url.searchParams.get('status'), 'todo');
  assert.equal(requests[1].init.headers.cookie, 'taskboard_session=test-session');
});

test('Taskboard MCP refuses plaintext credentials for a remote API', () => {
  assert.throws(
    () => new TaskboardApiClient({ baseUrl: 'http://taskboard.example.com/api' }),
    /Use HTTPS/,
  );
});
