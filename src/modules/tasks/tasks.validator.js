import { AppError, requireFields } from '../../shared/app-error.js';
import { taskPriorities, taskStatuses } from './tasks.model.js';

function validateTaskFields(body, partial = false) {
  requireFields(body, {
    title: { required: !partial, type: 'string', max: 140 },
    description: { type: 'string', max: 4000 },
    status: { values: taskStatuses },
    priority: { values: taskPriorities },
    assignedUserId: { type: 'number' },
  });
  if (!partial && !Number.isInteger(Number(body.assignedUserId))) {
    throw new AppError(400, 'assignedUserId must be a valid user ID.');
  }
  if (body.dueDate !== undefined && body.dueDate !== null && body.dueDate !== '') {
    const parsedDate = typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
      ? new Date(`${body.dueDate}T00:00:00Z`)
      : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== body.dueDate) {
      throw new AppError(400, 'dueDate must be a valid date in YYYY-MM-DD format.');
    }
  }
}

export function validateCreateTask(req, _res, next) {
  try {
    validateTaskFields(req.body);
    next();
  } catch (error) {
    next(error);
  }
}

export function validateUpdateTask(req, _res, next) {
  try {
    validateTaskFields(req.body, true);
    if (!Object.keys(req.body || {}).length) throw new AppError(400, 'Provide at least one field to update.');
    next();
  } catch (error) {
    next(error);
  }
}

export function validateStatus(req, _res, next) {
  try {
    requireFields(req.body, { status: { required: true, values: taskStatuses } });
    next();
  } catch (error) {
    next(error);
  }
}
