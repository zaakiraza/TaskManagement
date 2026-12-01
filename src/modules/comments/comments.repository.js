import { db } from '../../config/database.js';

export const commentRepository = {
  list(taskId) {
    return db.prepare(`
      SELECT c.*, u.name AS author_name FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.task_id = ? ORDER BY c.created_at ASC, c.id ASC
    `).all(taskId);
  },
  create(taskId, userId, body) {
    return db.prepare('INSERT INTO comments (task_id, user_id, body) VALUES (?, ?, ?)')
      .run(taskId, userId, body).lastInsertRowid;
  },
  findById(id) {
    return db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
  },
  delete(id) {
    return db.prepare('DELETE FROM comments WHERE id = ?').run(id).changes;
  },
};
