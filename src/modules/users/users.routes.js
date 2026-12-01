import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/auth.js';
import { usersController } from './users.controller.js';
import { validateCreateUser } from './users.validator.js';

export const userRoutes = Router();
userRoutes.use(authenticate, requireRole('admin'));
userRoutes.get('/', usersController.list);
userRoutes.post('/', validateCreateUser, usersController.create);
userRoutes.post('/:userId/resend-verification', usersController.resendVerification);
