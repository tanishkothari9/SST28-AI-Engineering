import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { createApp } from "./app.js";
import { createHelpdeskAgent } from "./agent.js";
import { createUniversityInformationTool } from "./tools.js";

const missing = ["GEMINI_API_KEY", "GEMINI_MODEL"].filter((name) => !process.env[name]?.trim());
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
  model: process.env.GEMINI_MODEL.trim(),
  apiKey: process.env.GEMINI_API_KEY.trim(),
  temperature: 0.2,
  maxRetries: 2,
});

const agent = createHelpdeskAgent({ model, tools: [createUniversityInformationTool()] });
const app = createApp({ agent });

const server = app.listen(port, () => {
  console.log(`University helpdesk listening on http://localhost:${server.address().port}`);
});

server.on("error", (err) => {
  console.error("Server failed to start:", err.message);
  process.exit(1);
});
