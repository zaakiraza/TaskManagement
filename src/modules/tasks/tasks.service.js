import { AppError, parseId } from '../../shared/app-error.js';
import { userRepository } from '../users/users.repository.js';
import { taskPriorities, taskStatuses, toPublicTask } from './tasks.model.js';
import { taskRepository } from './tasks.repository.js';

async function ensureAssignee(id) {
  const assignee = await userRepository.findById(parseId(id, 'assignedUserId'));
  if (!assignee || assignee.role !== 'user' || !assignee.verified_at) {
    throw new AppError(400, 'Choose an existing, verified user to assign this task to.');
  }
}

async function getTaskForUser(id, user) {
  const task = await taskRepository.findById(id);
  if (!task) throw new AppError(404, 'Task not found.');
  if (user.role !== 'admin' && task.assigned_user_id !== user.id) {
    throw new AppError(403, 'You do not have access to this task.');
  }
  return task;
}

function normalizedTask(body, existing) {
  return {
    title: body.title === undefined ? existing?.title : body.title.trim(),
    description: body.description === undefined ? existing?.description : body.description.trim(),
    status: body.status === undefined ? existing?.status || 'todo' : body.status,
    priority: body.priority === undefined ? existing?.priority || 'medium' : body.priority,
    dueDate: body.dueDate === undefined ? existing?.due_date || null : body.dueDate || null,
    assignedUserId: body.assignedUserId === undefined
      ? existing?.assigned_user_id
      : parseId(body.assignedUserId, 'assignedUserId'),
  };
}

function positiveInteger(value, field, fallback) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new AppError(400, `${field} must be a positive whole number.`);
  }
  return parsed;
}

export const tasksService = {
  async list(user, query) {
    const status = query.status || undefined;
    const priority = query.priority || undefined;
    if (status && !taskStatuses.includes(status)) throw new AppError(400, 'Invalid status filter.');
    if (priority && !taskPriorities.includes(priority)) throw new AppError(400, 'Invalid priority filter.');
    const limit = Math.min(positiveInteger(query.limit, 'limit', 20), 100);
    const page = positiveInteger(query.page, 'page', 1);
    const assigneeId = user.role === 'admin' && query.assigneeId
      ? parseId(query.assigneeId, 'assigneeId')
      : undefined;
    const result = await taskRepository.list({
      status, priority, assigneeId,
      search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '',
      limit, offset: (page - 1) * limit,
    });
    return {
      tasks: result.rows.map((row) => toPublicTask(row, { includeAssigneeEmail: false })),
      pagination: { page, limit, total: result.total, pages: Math.ceil(result.total / limit) },
    };
  },
  async get(id, user) {
    return toPublicTask(await getTaskForUser(parseId(id, 'taskId'), user));
  },
  async create(body, user) {
    const task = normalizedTask(body);
    await ensureAssignee(task.assignedUserId);
    const id = await taskRepository.create({ ...task, createdById: user.id });
    return toPublicTask(await taskRepository.findById(id));
  },
  async update(id, body) {
    const existing = await getTaskForUser(parseId(id, 'taskId'), { role: 'admin' });
    const task = normalizedTask(body, existing);
    if (!task.title) throw new AppError(400, 'title cannot be empty.');
    await ensureAssignee(task.assignedUserId);
    await taskRepository.update(id, task);
    return toPublicTask(await taskRepository.findById(id));
  },
  async updateStatus(id, status, user) {
    const taskId = parseId(id, 'taskId');
    await getTaskForUser(taskId, user);
    await taskRepository.updateStatus(taskId, status);
    return toPublicTask(await taskRepository.findById(taskId));
  },
  async delete(id) {
    const taskId = parseId(id, 'taskId');
    await getTaskForUser(taskId, { role: 'admin' });
    await taskRepository.delete(taskId);
  },
  async assertCanAccess(id, user) {
    return getTaskForUser(parseId(id, 'taskId'), user);
  },
};
