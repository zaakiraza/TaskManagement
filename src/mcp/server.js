import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createTaskboardMcpServer } from './create-server.js';
import { TaskboardApiClient } from './taskboard-api.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const server = createTaskboardMcpServer(new TaskboardApiClient());

server.connect(new StdioServerTransport()).catch((error) => {
  console.error('Kanboard MCP server failed:', error);
  process.exitCode = 1;
});
