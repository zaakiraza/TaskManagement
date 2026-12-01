export const taskStatuses = ['todo', 'in_progress', 'done'];
export const taskPriorities = ['low', 'medium', 'high'];

export function toPublicTask(row, { includeAssigneeEmail = true } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    assignedUser: {
      id: row.assigned_user_id,
      name: row.assigned_name,
      ...(includeAssigneeEmail ? { email: row.assigned_email } : {}),
    },
    createdById: row.created_by_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
