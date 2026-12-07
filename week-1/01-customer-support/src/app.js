import express from "express";
import { validateSupportRequest } from "./validation.js";
import { buildSystemInstruction, buildUserContent } from "./prompt.js";

const SYSTEM_INSTRUCTION = buildSystemInstruction();

export const createApp = ({ ai, model }) => {
  const app = express();
  app.use(express.json({ limit: "10kb" }));

  app.post("/support/reply", async (req, res) => {
    const { error, value } = validateSupportRequest(req.body);
    if (error) return res.status(400).json({ error });

    let result;
    try {
      result = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: buildUserContent(value) }] }],
        config: { systemInstruction: SYSTEM_INSTRUCTION, temperature: 0.3 },
      });
    } catch (err) {
      console.error("Gemini call failed:", err);
      return res.status(502).json({ error: "AI service failed" });
    }

    const response = typeof result?.text === "string" ? result.text.trim() : "";
    if (!response) {
      console.error("Gemini returned an empty response:", JSON.stringify(result?.candidates?.[0]?.finishReason ?? null));
      return res.status(502).json({ error: "AI service returned an empty response" });
    }

    return res.status(200).json({ response });
  });

  app.use((req, res) => res.status(404).json({ error: "Not found" }));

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
