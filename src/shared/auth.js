import jwt from 'jsonwebtoken';
import { AppError } from './app-error.js';
import { jwtSecret } from './jwt-config.js';
import { userRepository } from '../modules/users/users.repository.js';

const cookieName = 'taskboard_session';

function sessionCookieOptions() {
  const secure = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'strict',
    path: '/',
  };
}

export function setSessionCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '8h' });
  res.cookie(cookieName, token, {
    ...sessionCookieOptions(),
    maxAge: 8 * 60 * 60 * 1000,
  });
  return token;
}

export function clearSessionCookie(res) {
  res.clearCookie(cookieName, sessionCookieOptions());
}

export async function authenticate(req, _res, next) {
  try {
    const authorization = req.get('authorization');
    const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    const token = bearerToken || req.cookies[cookieName];
    if (!token) throw new AppError(401, 'Please sign in to continue.');
    const payload = jwt.verify(token, jwtSecret);
    const user = await userRepository.findById(Number(payload.sub));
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
