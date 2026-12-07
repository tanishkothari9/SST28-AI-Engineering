import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { TavilySearch } from "@langchain/tavily";
import { createCareerAgent } from "./agent.js";
import { createApp } from "./app.js";
import { createSearchTool } from "./searchTool.js";

const REQUIRED_ENV = ["GEMINI_API_KEY", "GEMINI_MODEL", "TAVILY_API_KEY"];

const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(
    `Missing required environment variable(s): ${missing.join(", ")}. ` +
      "Copy .env.example to .env and fill in real values.",
  );
  process.exit(1);
}

const model = new ChatGoogleGenerativeAI({
  model: process.env.GEMINI_MODEL,
  apiKey: process.env.GEMINI_API_KEY,
  temperature: 0.2,
  maxOutputTokens: 8192,
  maxRetries: 2,
});

const tavily = new TavilySearch({
  tavilyApiKey: process.env.TAVILY_API_KEY,
  maxResults: 5,
  topic: "general",
  searchDepth: "basic",
  timeRange: "year",
});

const agent = createCareerAgent({ model, searchTool: createSearchTool({ tavily }) });
const port = Number(process.env.PORT) || 3003;

const server = createApp({ agent }).listen(port, () => {
  console.log(`Career research assistant listening on http://localhost:${port} (model: ${process.env.GEMINI_MODEL})`);
});

server.on("error", (error) => {
  console.error("Server failed to start:", error.message);
  process.exit(1);
});
