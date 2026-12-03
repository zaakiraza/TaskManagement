import { commentsService } from './comments.service.js';

export const commentsController = {
  async list(req, res) {
    res.json({ comments: await commentsService.list(req.params.taskId, req.user) });
  },
  async create(req, res) {
    res.status(201).json({
      comment: await commentsService.create(req.params.taskId, req.user, req.body.body),
    });
  },
  async delete(req, res) {
    await commentsService.delete(req.params.commentId, req.user);
    res.status(204).end();
  },
};
