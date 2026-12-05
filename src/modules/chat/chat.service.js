import { GoogleGenAI } from '@google/genai';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AppError } from '../../shared/app-error.js';
import { createTaskboardMcpServer } from '../../mcp/create-server.js';

const modelName = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

export async function generateTaskAssistantReply({ user, message, history = [] }, options = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!options.modelClient && !apiKey) {
    throw new AppError(503, 'The task assistant is not configured. Set GEMINI_API_KEY on the backend.');
  }

  const modelClient = options.modelClient || new GoogleGenAI({ apiKey });
  const mcpServer = createTaskboardMcpServer(user);
  const mcpClient = new Client({ name: 'kanboard-chat', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  let serverConnected = false;
  let clientConnected = false;

  try {
    await mcpServer.connect(serverTransport);
    serverConnected = true;
    await mcpClient.connect(clientTransport);
    clientConnected = true;

    const { tools } = await mcpClient.listTools();
    const contents = history.map(({ role, content }) => ({
      role: role === 'assistant' ? 'model' : 'user',
      parts: [{ text: content }],
    }));
    contents.push({ role: 'user', parts: [{ text: message }] });

    for (let turn = 0; turn < 4; turn += 1) {
      const response = await modelClient.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction: 'You are the Kanboard task assistant. Use the provided read-only MCP tools for task-specific facts. Never claim to change data. Respect tool access errors and only report information returned by the tools. Keep answers concise.',
          temperature: 0.2,
          maxOutputTokens: 700,
          tools: [{
            functionDeclarations: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              parametersJsonSchema: tool.inputSchema,
            })),
          }],
        },
      });

      const functionCalls = response.functionCalls || [];
      if (functionCalls.length === 0) {
        const answer = response.text?.trim();
        if (!answer) throw new AppError(502, 'The assistant returned an empty response. Please try again.');
        return answer;
      }

      const modelContent = response.candidates?.[0]?.content;
      if (!modelContent) throw new AppError(502, 'The assistant returned an invalid tool request.');
      contents.push(modelContent);

      const functionResponses = await Promise.all(functionCalls.map(async (call) => {
        if (!call.name) throw new AppError(502, 'The assistant returned an unnamed tool request.');
        const result = await mcpClient.callTool({
          name: call.name,
          arguments: call.args || {},
        });
        const toolText = (result.content || [])
          .filter((item) => item.type === 'text')
          .map((item) => item.text)
          .join('\n');

        return {
          functionResponse: {
            name: call.name,
            response: result.isError ? { error: toolText } : { result: toolText },
            ...(call.id ? { id: call.id } : {}),
          },
        };
      }));
      contents.push({ role: 'user', parts: functionResponses });
    }

    throw new AppError(502, 'The assistant reached its tool-call limit. Please try a more specific question.');
  } finally {
    if (clientConnected) await mcpClient.close();
    if (serverConnected) await mcpServer.close();
  }
}

export const chatService = {
  reply: generateTaskAssistantReply,
};
