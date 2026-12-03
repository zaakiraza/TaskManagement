import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { commentsService } from '../modules/comments/comments.service.js';
import { tasksService } from '../modules/tasks/tasks.service.js';
import { registerTaskboardTools } from './taskboard-tools.js';

export function createTaskboardMcpServer(user) {
  const server = new McpServer({
    name: 'kanboard-backend',
    version: '1.0.0',
  }, {
    instructions: 'Use these read-only tools to query Kanboard. Results follow the signed-in user’s existing permissions.',
  });

  const api = {
    async request(path, query = {}) {
      if (path === '/tasks') return tasksService.list(user, query);

      const taskMatch = path.match(/^\/tasks\/(\d+)$/);
      if (taskMatch) return { task: await tasksService.get(taskMatch[1], user) };

      const commentsMatch = path.match(/^\/tasks\/(\d+)\/comments$/);
      if (commentsMatch) {
        return { comments: await commentsService.list(commentsMatch[1], user) };
      }

      throw new Error('Unsupported Kanboard MCP operation.');
    },
  };

  registerTaskboardTools(server, api);
  return server;
}
