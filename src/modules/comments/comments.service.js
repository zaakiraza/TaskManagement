import { AppError, parseId } from '../../shared/app-error.js';
import { tasksService } from '../tasks/tasks.service.js';
import { toPublicComment } from './comments.model.js';
import { commentRepository } from './comments.repository.js';

export const commentsService = {
  async list(taskId, user) {
    const id = parseId(taskId, 'taskId');
    await tasksService.assertCanAccess(id, user);
    return (await commentRepository.list(id)).map(toPublicComment);
  },
  async create(taskId, user, body) {
    const id = parseId(taskId, 'taskId');
    await tasksService.assertCanAccess(id, user);
    const commentId = await commentRepository.create(id, user.id, body.trim());
    return toPublicComment(await commentRepository.findById(commentId));
  },
  async delete(commentId, user) {
    const id = parseId(commentId, 'commentId');
    const comment = await commentRepository.findById(id);
    if (!comment) throw new AppError(404, 'Comment not found.');
    await tasksService.assertCanAccess(comment.task_id, user);
    if (user.role !== 'admin' && comment.user_id !== user.id) {
      throw new AppError(403, 'You can only delete your own comments.');
    }
    await commentRepository.delete(id);
  },
};
