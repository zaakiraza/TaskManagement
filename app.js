import 'dotenv/config';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { authRoutes } from './src/modules/auth/auth.routes.js';
import { commentRoutes } from './src/modules/comments/comments.routes.js';
import { taskRoutes } from './src/modules/tasks/tasks.routes.js';
import { userRoutes } from './src/modules/users/users.routes.js';
import { AppError } from './src/shared/app-error.js';

const app = express();
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:4200';

app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Taskboard API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/tasks/:taskId/comments', commentRoutes);

app.use((_req, _res, next) => {
  next(new AppError(404, 'The requested endpoint was not found.'));
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ message: 'Request body must be valid JSON.' });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  return res.status(status).json({
    message: status >= 500 ? 'An unexpected server error occurred.' : error.message,
  });
});

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT || 8000);
  app.listen(port, () => console.log(`Taskboard API listening on http://localhost:${port}`));
}

export default app;
