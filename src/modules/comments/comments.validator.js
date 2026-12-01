import { requireFields } from '../../shared/app-error.js';

export function validateComment(req, _res, next) {
  try {
    requireFields(req.body, { body: { required: true, type: 'string', max: 2000 } });
    next();
  } catch (error) {
    next(error);
  }
}
