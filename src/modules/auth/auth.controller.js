import { authService } from './auth.service.js';
import { clearSessionCookie, setSessionCookie } from '../../shared/auth.js';
import { toPublicUser } from '../users/users.model.js';

export const authController = {
  async login(req, res) {
    const user = await authService.login(req.body);
    const token = setSessionCookie(res, user.id);
    res.json({ user, token });
  },
  async verifyEmail(req, res) {
    const user = await authService.verifyEmail(req.body);
    res.json({ user, message: 'Email verified. You can now sign in.' });
  },
  me(req, res) {
    res.json({ user: toPublicUser(req.user) });
  },
  logout(_req, res) {
    clearSessionCookie(res);
    res.status(204).end();
  },
};
