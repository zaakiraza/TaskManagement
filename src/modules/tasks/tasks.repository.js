import { db } from '../../config/database.js';

const taskSelect = `
  SELECT t.*, u.name AS assigned_name, u.email AS assigned_email
  FROM tasks t JOIN users u ON u.id = t.assigned_user_id
`;

export const taskRepository = {
  async findById(id) {
    const result = await db.execute({
      sql: `${taskSelect} WHERE t.id = ?`,
      args: [id],
    });
    return result.rows[0];
  },
  async list({ status, priority, assigneeId, search, limit, offset }) {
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
    const [rows, count] = await Promise.all([
      db.execute({
        sql: `
          ${taskSelect} ${where}
          ORDER BY CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
            CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
            t.due_date IS NULL, t.due_date ASC, t.updated_at DESC
          LIMIT ? OFFSET ?
        `,
        args: [...params, limit, offset],
      }),
      db.execute({
        sql: `SELECT COUNT(*) AS total FROM tasks t ${where}`,
        args: params,
      }),
    ]);
    return { rows: rows.rows, total: Number(count.rows[0].total) };
  },
  async create({ title, description, status, priority, dueDate, assignedUserId, createdById }) {
    const result = await db.execute({
      sql: `
        INSERT INTO tasks (title, description, status, priority, due_date, assigned_user_id, created_by_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [title, description, status, priority, dueDate, assignedUserId, createdById],
    });
    return Number(result.lastInsertRowid);
  },
  async update(id, { title, description, status, priority, dueDate, assignedUserId }) {
    const result = await db.execute({
      sql: `
        UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?,
          assigned_user_id = ?, updated_at = datetime('now')
        WHERE id = ?
      `,
      args: [title, description, status, priority, dueDate, assignedUserId, id],
    });
    return result.rowsAffected;
  },
  async updateStatus(id, status) {
    const result = await db.execute({
      sql: 'UPDATE tasks SET status = ?, updated_at = datetime(\'now\') WHERE id = ?',
      args: [status, id],
    });
    return result.rowsAffected;
  },
  async delete(id) {
    const result = await db.execute({
      sql: 'DELETE FROM tasks WHERE id = ?',
      args: [id],
    });
    return result.rowsAffected;
  },
};
