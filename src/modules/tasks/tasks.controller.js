import { tasksService } from './tasks.service.js';

export const tasksController = {
  async list(req, res) {
    res.json(await tasksService.list(req.user, req.query));
  },
  async get(req, res) {
    res.json({ task: await tasksService.get(req.params.taskId, req.user) });
  },
  async create(req, res) {
    res.status(201).json({ task: await tasksService.create(req.body, req.user) });
  },
  async update(req, res) {
    res.json({ task: await tasksService.update(req.params.taskId, req.body) });
  },
  async updateStatus(req, res) {
    res.json({ task: await tasksService.updateStatus(req.params.taskId, req.body.status, req.user) });
  },
  async delete(req, res) {
    await tasksService.delete(req.params.taskId);
    res.status(204).end();
  },
};
