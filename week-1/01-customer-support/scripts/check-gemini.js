import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { loadConfig } from "../src/config.js";

const { apiKey, model } = loadConfig(process.env);
const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 30_000 } });

try {
  const result = await ai.models.generateContent({ model, contents: "Reply with the single word: ready" });
  console.log(`Connected to ${model}. Model said: ${result.text?.trim() || "(empty response)"}`);
} catch (err) {
  console.error("Connectivity check failed:", err.message);
  process.exit(1);
}
