import "dotenv/config";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { createApp } from "./app.js";

const missing = ["GEMINI_API_KEY", "GEMINI_MODEL"].filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error(`Missing required environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and fill them in.`);
  process.exit(1);
}

const llm = new ChatGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
  temperature: 0.2,
  maxRetries: 2,
});

const PORT = Number(process.env.PORT) || 3000;

createApp({ llm })
  .listen(PORT, () => {
    console.log(`Interview evaluator running on http://localhost:${PORT} (model: ${process.env.GEMINI_MODEL})`);
  })
  .on("error", (err) => {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  });
