import { AppError, requireFields } from '../../shared/app-error.js';

export function validateCreateUser(req, _res, next) {
  try {
    requireFields(req.body, {
      name: { required: true, type: 'string', max: 80 },
      email: { required: true, type: 'string', max: 254 },
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email.trim())) {
      throw new AppError(400, 'Enter a valid email address.');
    }
    next();
  } catch (error) {
    next(error);
  }
}
