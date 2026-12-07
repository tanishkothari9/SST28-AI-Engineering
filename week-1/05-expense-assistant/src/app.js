import express from "express";
import { extractFinalText } from "./extract.js";

export const MAX_PROMPT_LENGTH = 2000;
export const MAX_AGENT_STEPS = 20;

export const validateChatBody = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object." };
  }
  const { prompt, confirmAddExpense } = body;
  if (typeof prompt !== "string" || !prompt.trim()) {
    return { error: "prompt is required and must be a non-empty string." };
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return { error: `prompt must be at most ${MAX_PROMPT_LENGTH} characters.` };
  }
  if (confirmAddExpense !== undefined && typeof confirmAddExpense !== "boolean") {
    return { error: "confirmAddExpense must be a boolean when provided." };
  }
  return { value: { prompt: prompt.trim(), confirmAddExpense: confirmAddExpense === true } };
};

export const createApp = ({ agent }) => {
  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.post("/expenses/chat", async (req, res) => {
    const { error, value } = validateChatBody(req.body);
    if (error) return res.status(400).json({ error });

    try {
      const result = await agent.invoke(
        { messages: [{ role: "user", content: value.prompt }] },
        { context: { confirmAddExpense: value.confirmAddExpense }, recursionLimit: MAX_AGENT_STEPS },
      );
      const response = extractFinalText(result);
      if (!response) {
        console.error("Agent returned no final text response.");
        return res.status(502).json({ error: "AI service failed" });
      }
      return res.status(200).json({ response });
    } catch (err) {
      console.error("Agent invocation failed:", err);
      return res.status(502).json({ error: "AI service failed" });
    }
  });

  app.use((req, res) => res.status(404).json({ error: "Not found" }));

  app.use((err, req, res, next) => {
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must be valid JSON." });
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large." });
    console.error("Unhandled error:", err);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
};
