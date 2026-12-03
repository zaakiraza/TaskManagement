import { parseId } from '../../shared/app-error.js';
import { usersService } from './users.service.js';

export const usersController = {
  async list(_req, res) {
    res.json({ users: await usersService.list() });
  },
  async create(req, res) {
    const user = await usersService.create(req.body);
    res.status(201).json({ user, message: 'Invitation sent. The user must verify their email before signing in.' });
  },
  async resendVerification(req, res) {
    await usersService.resendVerification(parseId(req.params.userId, 'userId'));
    res.json({ message: 'A new verification email has been sent.' });
  },
};
