import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../shared/auth.js';
import { authController } from './auth.controller.js';
import { validateLogin, validateVerification } from './auth.validator.js';

export const authRoutes = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

authRoutes.post('/login', authLimiter, validateLogin, authController.login);
authRoutes.post('/verify-email', authLimiter, validateVerification, authController.verifyEmail);
authRoutes.get('/me', authenticate, authController.me);
authRoutes.post('/logout', authenticate, authController.logout);
