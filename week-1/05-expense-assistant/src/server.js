import dotenv from "dotenv";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { createAgent } from "langchain";
import { createApp } from "./app.js";
import { SYSTEM_PROMPT } from "./prompt.js";
import { createStore } from "./store.js";
import { createExpenseTools } from "./tools.js";

dotenv.config({ quiet: true });

const requireEnv = (name) => {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing required environment variable ${name}. Copy .env.example to .env and set it.`);
    process.exit(1);
  }
  return value;
};

const apiKey = requireEnv("GEMINI_API_KEY");
const modelName = requireEnv("GEMINI_MODEL");
const port = Number(process.env.PORT?.trim() || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error("PORT must be an integer between 0 and 65535.");
  process.exit(1);
}

const model = new ChatGoogleGenerativeAI({ model: modelName, apiKey, temperature: 0 });
const store = createStore();
const tools = createExpenseTools({ store });
const agent = createAgent({ model, tools, systemPrompt: SYSTEM_PROMPT });

const server = createApp({ agent }).listen(port, () => {
  console.log(`Expense assistant listening on http://localhost:${server.address().port} (model: ${modelName})`);
  console.log(`Tools: ${tools.map((t) => t.name).join(", ")}`);
  console.log("Note: expenses added with add_expense live in memory and reset on restart.");
});

server.on("error", (error) => {
  console.error("Server failed to start:", error.message);
  process.exit(1);
});
