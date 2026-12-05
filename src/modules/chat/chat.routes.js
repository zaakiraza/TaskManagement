import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../shared/auth.js';
import { chatController } from './chat.controller.js';
import { validateChatMessage } from './chat.validator.js';

export const chatRoutes = Router();
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

chatRoutes.use(authenticate);
chatRoutes.post('/', chatLimiter, validateChatMessage, chatController.reply);
