import { db } from '../../config/database.js';

export const commentRepository = {
  async list(taskId) {
    const result = await db.execute({
      sql: `
        SELECT c.*, u.name AS author_name FROM comments c
        JOIN users u ON u.id = c.user_id
        WHERE c.task_id = ? ORDER BY c.created_at ASC, c.id ASC
      `,
      args: [taskId],
    });
    return result.rows;
  },
  async create(taskId, userId, body) {
    const result = await db.execute({
      sql: 'INSERT INTO comments (task_id, user_id, body) VALUES (?, ?, ?)',
      args: [taskId, userId, body],
    });
    return Number(result.lastInsertRowid);
  },
  async findById(id) {
    const result = await db.execute({
      sql: 'SELECT * FROM comments WHERE id = ?',
      args: [id],
    });
    return result.rows[0];
  },
  async delete(id) {
    const result = await db.execute({
      sql: 'DELETE FROM comments WHERE id = ?',
      args: [id],
    });
    return result.rowsAffected;
  },
};
