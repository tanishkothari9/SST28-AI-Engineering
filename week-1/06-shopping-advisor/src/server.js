import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { TavilySearch } from "@langchain/tavily";
import { createAgent } from "langchain";
import { createApp } from "./app.js";
import { SYSTEM_PROMPT } from "./prompt.js";
import { createStoreTools, createWebSearchTool } from "./tools.js";

const REQUIRED_ENV = ["GEMINI_API_KEY", "GEMINI_MODEL", "TAVILY_API_KEY"];

const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(", ")}. See .env.example.`);
  process.exit(1);
}

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Invalid PORT: ${process.env.PORT}`);
  process.exit(1);
}

const model = new ChatGoogleGenerativeAI({
  model: process.env.GEMINI_MODEL,
  apiKey: process.env.GEMINI_API_KEY,
  temperature: 0.2,
  maxOutputTokens: 2048,
  maxRetries: 2,
});

const webSearch = createWebSearchTool(
  new TavilySearch({ maxResults: 5, topic: "general", tavilyApiKey: process.env.TAVILY_API_KEY })
);

const agent = createAgent({
  model,
  tools: [...Object.values(createStoreTools()), webSearch],
  systemPrompt: SYSTEM_PROMPT,
});

const server = createApp({ agent }).listen(port, () => {
  console.log(`Shopping advisor listening on http://localhost:${server.address().port}`);
});

server.on("error", (error) => {
  console.error("Server failed to start:", error);
  process.exit(1);
});
