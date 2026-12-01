import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { TaskboardApiClient } from './taskboard-api.js';
import { registerTaskboardTools } from './taskboard-tools.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const server = new McpServer({
  name: 'kanboard-backend',
  version: '1.0.0',
}, {
  instructions: 'Use these read-only tools to query Kanboard. Results follow the configured account’s existing permissions.',
});

registerTaskboardTools(server, new TaskboardApiClient());

server.connect(new StdioServerTransport()).catch((error) => {
  console.error('Kanboard MCP server failed:', error);
  process.exitCode = 1;
});
