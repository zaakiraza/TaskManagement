import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { AppError } from '../../shared/app-error.js';
import { userRepository } from '../users/users.repository.js';
import { toPublicUser } from '../users/users.model.js';

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export const authService = {
  async login({ email, password }) {
    const user = await userRepository.findByEmail(email.trim().toLowerCase());
    if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
      throw new AppError(401, 'Email or password is incorrect.');
    }
    if (!user.verified_at) throw new AppError(403, 'Verify your email before signing in.');
    return toPublicUser(user);
  },
  async verifyEmail({ token, password }) {
    const user = await userRepository.findByVerificationToken(hashToken(token));
    if (!user || !user.verification_expires_at || new Date(user.verification_expires_at) < new Date()) {
      throw new AppError(400, 'This verification link is invalid or expired. Ask an admin to resend it.');
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await userRepository.updateVerification(user.id, passwordHash);
    return toPublicUser(await userRepository.findById(user.id));
  },
};
