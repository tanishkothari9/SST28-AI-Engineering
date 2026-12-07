import express from "express";
import { extractFinalText, summarizeToolCalls } from "./extract.js";

export const MAX_PROMPT_LENGTH = 2000;
const AGENT_RECURSION_LIMIT = 12;
const AGENT_TIMEOUT_MS = 60_000;

export const validatePrompt = (body) => {
  const prompt = body?.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) {
    return { error: "prompt must be a non-empty string" };
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return { error: `prompt must be at most ${MAX_PROMPT_LENGTH} characters` };
  }
  return { prompt: prompt.trim() };
};

export function createApp({ agent, log = console.log, logError = console.error }) {
  if (!agent || typeof agent.invoke !== "function") {
    throw new Error("createApp requires an agent with an invoke() method");
  }

  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.post("/helpdesk/chat", async (req, res) => {
    const { prompt, error } = validatePrompt(req.body);
    if (error) return res.status(400).json({ error });

    let result;
    try {
      result = await agent.invoke(
        { messages: [{ role: "user", content: prompt }] },
        { recursionLimit: AGENT_RECURSION_LIMIT, signal: AbortSignal.timeout(AGENT_TIMEOUT_MS) }
      );
    } catch (err) {
      logError("Agent invocation failed:", err);
      return res.status(502).json({ error: "AI service failed" });
    }

    const toolCalls = summarizeToolCalls(result);
    log(`[agent] tool calls requested: ${toolCalls.length ? toolCalls.join(", ") : "none"}`);

    const response = extractFinalText(result);
    if (!response) {
      logError("Agent returned an empty final answer");
      return res.status(502).json({ error: "AI service failed" });
    }

    return res.status(200).json({ response });
  });

  app.use((req, res) => res.status(404).json({ error: "Not found" }));

  app.use((err, req, res, next) => {
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large" });
    }
    logError("Unhandled error:", err);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
