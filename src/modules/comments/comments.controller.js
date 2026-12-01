import { commentsService } from './comments.service.js';

export const commentsController = {
  list(req, res) {
    res.json({ comments: commentsService.list(req.params.taskId, req.user) });
  },
  create(req, res) {
    res.status(201).json({
      comment: commentsService.create(req.params.taskId, req.user, req.body.body),
    });
  },
  delete(req, res) {
    commentsService.delete(req.params.commentId, req.user);
    res.status(204).end();
  },
};
