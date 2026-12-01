import { db } from '../../config/database.js';

const taskSelect = `
  SELECT t.*, u.name AS assigned_name, u.email AS assigned_email
  FROM tasks t JOIN users u ON u.id = t.assigned_user_id
`;

export const taskRepository = {
  findById(id) {
    return db.prepare(`${taskSelect} WHERE t.id = ?`).get(id);
  },
  list({ status, priority, assigneeId, search, limit, offset }) {
    const conditions = [];
    const params = [];
    if (assigneeId) {
      conditions.push('t.assigned_user_id = ?');
      params.push(assigneeId);
    }
    if (status) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (priority) {
      conditions.push('t.priority = ?');
      params.push(priority);
    }
    if (search) {
      conditions.push('(t.title LIKE ? OR t.description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      ${taskSelect} ${where}
      ORDER BY CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
        CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
        t.due_date IS NULL, t.due_date ASC, t.updated_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    const count = db.prepare(`SELECT COUNT(*) AS total FROM tasks t ${where}`).get(...params).total;
    return { rows, total: count };
  },
  create({ title, description, status, priority, dueDate, assignedUserId, createdById }) {
    return db.prepare(`
      INSERT INTO tasks (title, description, status, priority, due_date, assigned_user_id, created_by_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(title, description, status, priority, dueDate, assignedUserId, createdById).lastInsertRowid;
  },
  update(id, { title, description, status, priority, dueDate, assignedUserId }) {
    return db.prepare(`
      UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?,
        assigned_user_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(title, description, status, priority, dueDate, assignedUserId, id).changes;
  },
  updateStatus(id, status) {
    return db.prepare(`
      UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?
    `).run(status, id).changes;
  },
  delete(id) {
    return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes;
  },
};
