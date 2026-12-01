import { AppError, requireFields } from '../../shared/app-error.js';

export function validateLogin(req, _res, next) {
  try {
    requireFields(req.body, {
      email: { required: true, type: 'string', max: 254 },
      password: { required: true, type: 'string', max: 72 },
    });
    if (Buffer.byteLength(req.body.password, 'utf8') > 72) {
      throw new AppError(400, 'Password must be no more than 72 bytes.');
    }
    next();
  } catch (error) {
    next(error);
  }
}

export function validateVerification(req, _res, next) {
  try {
    requireFields(req.body, {
      token: { required: true, type: 'string', max: 128 },
      password: { required: true, type: 'string', max: 72 },
    });
    if (req.body.password.length < 10 || Buffer.byteLength(req.body.password, 'utf8') > 72) {
      throw new AppError(400, 'Password must be at least 10 characters and no more than 72 bytes.');
    }
    next();
  } catch (error) {
    next(error);
  }
}
