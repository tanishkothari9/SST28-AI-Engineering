import { createAgent } from "langchain";
import { SYSTEM_PROMPT } from "./prompt.js";

export const createHelpdeskAgent = ({ model, tools }) =>
  createAgent({ model, tools, systemPrompt: SYSTEM_PROMPT });
