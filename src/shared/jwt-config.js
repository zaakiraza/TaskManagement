export const jwtSecret = process.env.JWT_SECRET ||
  (process.env.NODE_ENV === 'production' ? '' : 'local-development-secret-change-before-deploy');

if (!jwtSecret) throw new Error('JWT_SECRET must be set in production.');
