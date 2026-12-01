export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireFields(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'A JSON object is required.');
  }
  for (const [field, rules] of Object.entries(fields)) {
    const value = body[field];
    if (rules.required && (typeof value !== 'string' || value.trim().length === 0)) {
      throw new AppError(400, `${field} is required.`);
    }
    if (value !== undefined && rules.type === 'string') {
      if (typeof value !== 'string') throw new AppError(400, `${field} must be text.`);
      if (rules.max && value.trim().length > rules.max) {
        throw new AppError(400, `${field} must be at most ${rules.max} characters.`);
      }
    }
    if (value !== undefined && rules.type === 'number' && !Number.isInteger(Number(value))) {
      throw new AppError(400, `${field} must be a whole number.`);
    }
    if (value !== undefined && rules.values && !rules.values.includes(value)) {
      throw new AppError(400, `${field} has an invalid value.`);
    }
  }
}

export function parseId(value, label = 'id') {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, `${label} must be a valid ID.`);
  return id;
}
