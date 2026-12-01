import jwt from 'jsonwebtoken';
import { AppError } from './app-error.js';
import { userRepository } from '../modules/users/users.repository.js';

const cookieName = 'taskboard_session';
const jwtSecret = process.env.JWT_SECRET ||
  (process.env.NODE_ENV === 'production' ? '' : 'local-development-secret-change-before-deploy');

if (!jwtSecret) throw new Error('JWT_SECRET must be set in production.');

export function setSessionCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '8h' });
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(cookieName, { httpOnly: true, sameSite: 'strict', path: '/' });
}

export function authenticate(req, _res, next) {
  try {
    const token = req.cookies[cookieName];
    if (!token) throw new AppError(401, 'Please sign in to continue.');
    const payload = jwt.verify(token, jwtSecret);
    const user = userRepository.findById(Number(payload.sub));
    if (!user || !user.verified_at) throw new AppError(401, 'Your session is no longer valid.');
    req.user = user;
    next();
  } catch (error) {
    next(error instanceof AppError ? error : new AppError(401, 'Please sign in to continue.'));
  }
}

export function requireRole(role) {
  return (req, _res, next) => {
    if (req.user?.role !== role) return next(new AppError(403, 'You do not have permission to do that.'));
    next();
  };
}
