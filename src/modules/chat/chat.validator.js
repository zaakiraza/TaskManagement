import { AppError } from '../../shared/app-error.js';

export function validateChatMessage(req, _res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError(400, 'A JSON object is required.');
    }
    if (typeof body.message !== 'string' || !body.message.trim()) {
      throw new AppError(400, 'message is required.');
    }
    if (body.message.trim().length > 1500) {
      throw new AppError(400, 'message must be at most 1500 characters.');
    }

    const history = body.history ?? [];
    if (!Array.isArray(history) || history.length > 10) {
      throw new AppError(400, 'history must contain no more than 10 messages.');
    }
    for (const entry of history) {
      if (!entry || !['user', 'assistant'].includes(entry.role) ||
          typeof entry.content !== 'string' || !entry.content.trim() || entry.content.length > 1500) {
        throw new AppError(400, 'Each history item needs a user/assistant role and text up to 1500 characters.');
      }
    }

    req.body = { message: body.message.trim(), history };
    next();
  } catch (error) {
    next(error);
  }
}
