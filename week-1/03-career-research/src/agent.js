import { createAgent, toolCallLimitMiddleware } from "langchain";
import { MAX_SEARCHES, SYSTEM_PROMPT } from "./prompt.js";
import { SEARCH_TOOL_NAME } from "./searchTool.js";

export const createCareerAgent = ({ model, searchTool }) =>
  createAgent({
    model,
    tools: [searchTool],
    systemPrompt: SYSTEM_PROMPT,
    middleware: [toolCallLimitMiddleware({ toolName: SEARCH_TOOL_NAME, runLimit: MAX_SEARCHES })],
  });
