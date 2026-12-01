import { Router } from 'express';
import { authenticate } from '../../shared/auth.js';
import { commentsController } from './comments.controller.js';
import { validateComment } from './comments.validator.js';

export const commentRoutes = Router({ mergeParams: true });
commentRoutes.use(authenticate);
commentRoutes.get('/', commentsController.list);
commentRoutes.post('/', validateComment, commentsController.create);
commentRoutes.delete('/:commentId', commentsController.delete);
