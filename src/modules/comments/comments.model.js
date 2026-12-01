export function toPublicComment(row) {
  return {
    id: row.id,
    taskId: row.task_id,
    body: row.body,
    createdAt: row.created_at,
    author: { id: row.user_id, name: row.author_name },
  };
}
