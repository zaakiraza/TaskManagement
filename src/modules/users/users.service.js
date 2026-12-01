import { randomBytes, createHash } from 'node:crypto';
import { AppError } from '../../shared/app-error.js';
import { sendVerificationEmail } from '../auth/email.service.js';
import { toPublicUser } from './users.model.js';
import { userRepository } from './users.repository.js';

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function verificationUrl(token) {
  const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:4200';
  return `${origin}/auth/verify?token=${encodeURIComponent(token)}`;
}

export const usersService = {
  list() {
    return userRepository.list().map(toPublicUser);
  },
  async create({ name, email }) {
    const normalizedEmail = email.trim().toLowerCase();
    if (userRepository.findByEmail(normalizedEmail)) {
      throw new AppError(409, 'An account with that email already exists.');
    }
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const id = userRepository.create({
      name: name.trim(),
      email: normalizedEmail,
      role: 'user',
      tokenHash: hashToken(token),
      expiresAt,
    });
    await sendVerificationEmail({ email: normalizedEmail, name: name.trim(), url: verificationUrl(token) });
    return toPublicUser(userRepository.findById(id));
  },
  async resendVerification(id) {
    const user = userRepository.findById(id);
    if (!user) throw new AppError(404, 'User not found.');
    if (user.verified_at) throw new AppError(409, 'This account is already verified.');
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    userRepository.setVerificationToken(id, hashToken(token), expiresAt);
    await sendVerificationEmail({
      email: user.email,
      name: user.name,
      url: verificationUrl(token),
    });
  },
};
