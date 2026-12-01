import { z } from 'zod';

function jsonResult(value) {
  return {
    content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
  };
}

export function registerTaskboardTools(server, api) {
  server.registerTool('list_tasks', {
    title: 'List tasks',
    description: 'List tasks visible to the configured Kanboard user. Supports filters and pagination.',
    inputSchema: {
      status: z.enum(['todo', 'in_progress', 'done']).optional(),
      priority: z.enum(['low', 'medium', 'high']).optional(),
      assigneeId: z.number().int().positive().optional(),
      search: z.string().max(100).optional(),
      page: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    annotations: { readOnlyHint: true, destructiveHint: false },
  }, async (filters) => jsonResult(await api.request('/tasks', filters)));

  server.registerTool('get_task', {
    title: 'Get task details',
    description: 'Get a task the configured Kanboard user is allowed to open.',
    inputSchema: {
      taskId: z.number().int().positive(),
    },
    annotations: { readOnlyHint: true, destructiveHint: false },
  }, async ({ taskId }) => jsonResult(await api.request(`/tasks/${taskId}`)));

  server.registerTool('list_task_comments', {
    title: 'List task comments',
    description: 'List comments for a task the configured Kanboard user is allowed to open.',
    inputSchema: {
      taskId: z.number().int().positive(),
    },
    annotations: { readOnlyHint: true, destructiveHint: false },
  }, async ({ taskId }) => jsonResult(await api.request(`/tasks/${taskId}/comments`)));
}
