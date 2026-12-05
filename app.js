import 'dotenv/config';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { initializeDatabase } from './src/config/database.js';
import { userRepository } from './src/modules/users/users.repository.js';
import { authRoutes } from './src/modules/auth/auth.routes.js';
import { chatRoutes } from './src/modules/chat/chat.routes.js';
import { commentRoutes } from './src/modules/comments/comments.routes.js';
import { taskRoutes } from './src/modules/tasks/tasks.routes.js';
import { userRoutes } from './src/modules/users/users.routes.js';
import { AppError } from './src/shared/app-error.js';
import { approveAuthorization, oauthProvider, publicBaseUrl, resourceMetadataUrl, resourceUrl } from './src/mcp/oauth-provider.js';
import { createTaskboardMcpServer } from './src/mcp/create-server.js';

const app = express();

app.use(cors({ origin: ["http://localhost:4200", "https://task-management-backend-pearl-chi.vercel.app"], credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(cookieParser());
app.use(async (_req, _res, next) => {
  try {
    await initializeDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

app.use(mcpAuthRouter({
  provider: oauthProvider,
  issuerUrl: publicBaseUrl,
  baseUrl: publicBaseUrl,
  resourceServerUrl: resourceUrl,
  scopesSupported: ['tasks:read'],
  resourceName: 'Kanboard read-only task tools',
}));
app.post('/oauth/approve', approveAuthorization);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Taskboard API is running' });
});

const requireMcpBearer = requireBearerAuth({
  verifier: oauthProvider,
  requiredScopes: ['tasks:read'],
  resourceMetadataUrl,
  expectedResource: resourceUrl,
});

app.post('/api/mcp', requireMcpBearer, async (req, res, next) => {
  try {
    const userId = Number(req.auth?.extra?.userId);
    const user = Number.isSafeInteger(userId) ? await userRepository.findById(userId) : null;
    if (!user || !user.verified_at) {
      res.status(401).json({ message: 'The Kanboard account for this token is no longer available.' });
      return;
    }

    const server = createTaskboardMcpServer(user);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
  } catch (error) {
    next(error);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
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

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  const port = Number(process.env.PORT || 8000);
  app.listen(port, () => console.log(`Taskboard API listening on http://localhost:${port}`));
}

export default app;
