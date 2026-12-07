import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error(`Configuration error: ${err.message}`);
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: config.apiKey, httpOptions: { timeout: 30_000 } });
console.log(`Gemini client initialized (model: ${config.model}); API key is configured`);

const app = createApp({ ai, model: config.model });

app.listen(config.port, (err) => {
  if (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
  console.log(`Customer support assistant listening on http://localhost:${config.port}`);
});
