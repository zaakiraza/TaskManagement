import { tasksService } from './tasks.service.js';

export const tasksController = {
  list(req, res) {
    res.json(tasksService.list(req.user, req.query));
  },
  get(req, res) {
    res.json({ task: tasksService.get(req.params.taskId, req.user) });
  },
  create(req, res) {
    res.status(201).json({ task: tasksService.create(req.body, req.user) });
  },
  update(req, res) {
    res.json({ task: tasksService.update(req.params.taskId, req.body) });
  },
  updateStatus(req, res) {
    res.json({ task: tasksService.updateStatus(req.params.taskId, req.body.status, req.user) });
  },
  delete(req, res) {
    tasksService.delete(req.params.taskId);
    res.status(204).end();
  },
};
