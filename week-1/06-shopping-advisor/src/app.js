import express from "express";
import { extractFinalText } from "./extract.js";

export const MAX_PROMPT_LENGTH = 2000;
const AGENT_RECURSION_LIMIT = 20;
const AGENT_TIMEOUT_MS = 60_000;

const validatePrompt = (body) => {
  const prompt = body?.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) {
    return "prompt must be a non-empty string";
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return `prompt must be at most ${MAX_PROMPT_LENGTH} characters`;
  }
  return null;
};

export const createApp = ({ agent }) => {
  const app = express();
  app.use(express.json({ limit: "10kb" }));

  app.post("/shopping/chat", async (req, res) => {
    const validationError = validatePrompt(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    try {
      const result = await agent.invoke(
        { messages: [{ role: "user", content: req.body.prompt.trim() }] },
        { recursionLimit: AGENT_RECURSION_LIMIT, signal: AbortSignal.timeout(AGENT_TIMEOUT_MS) }
      );
      const response = extractFinalText(result);
      if (!response) {
        console.error("Agent returned no final text");
        return res.status(502).json({ error: "AI service failed" });
      }
      return res.status(200).json({ response });
    } catch (error) {
      console.error("Agent invocation failed:", error);
      return res.status(502).json({ error: "AI service failed" });
    }
  });

  app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((error, req, res, next) => {
    if (error?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }
    if (error?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body too large" });
    }
    console.error("Unexpected server error:", error);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
};
