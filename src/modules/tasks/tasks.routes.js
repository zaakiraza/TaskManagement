import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/auth.js';
import { tasksController } from './tasks.controller.js';
import { validateCreateTask, validateStatus, validateUpdateTask } from './tasks.validator.js';

export const taskRoutes = Router();
taskRoutes.use(authenticate);
taskRoutes.get('/', tasksController.list);
taskRoutes.post('/', requireRole('admin'), validateCreateTask, tasksController.create);
taskRoutes.get('/:taskId', tasksController.get);
taskRoutes.patch('/:taskId/status', validateStatus, tasksController.updateStatus);
taskRoutes.patch('/:taskId', requireRole('admin'), validateUpdateTask, tasksController.update);
taskRoutes.delete('/:taskId', requireRole('admin'), tasksController.delete);
