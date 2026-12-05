import { chatService } from './chat.service.js';

export const chatController = {
  async reply(req, res) {
    const reply = await chatService.reply({
      user: req.user,
      message: req.body.message,
      history: req.body.history,
    });
    res.json({ reply });
  },
};
