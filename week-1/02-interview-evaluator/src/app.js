import express from "express";
import { validateEvaluationRequest } from "./validation.js";
import { buildMessages } from "./prompt.js";
import { extractText } from "./extractText.js";

export const createApp = ({ llm }) => {
  const app = express();
  app.use(express.json({ limit: "50kb" }));

  app.post("/interview/evaluate", async (req, res) => {
    const { error, value } = validateEvaluationRequest(req.body);
    if (error) return res.status(400).json({ error });

    let message;
    try {
      message = await llm.invoke(buildMessages(value));
    } catch (err) {
      console.error("Gemini evaluation call failed:", err);
      return res.status(502).json({ error: "AI service failed" });
    }

    const response = extractText(message);
    if (!response) {
      console.error("Gemini returned an empty evaluation");
      return res.status(502).json({ error: "AI service returned an empty response" });
    }

    return res.json({ response });
  });

  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }
    if (err.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large" });
    }
    console.error("Unhandled error:", err);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
};
