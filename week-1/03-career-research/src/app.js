import express from "express";
import { applyEvidenceGuards, collectSearchEvidence } from "./evidence.js";
import { extractFinalText } from "./messages.js";
import { buildUserMessage } from "./prompt.js";
import { validateCareerRequest } from "./validation.js";

export const RECURSION_LIMIT = 25;
export const DEFAULT_TIMEOUT_MS = 120_000;

const AI_FAILURE = { error: "AI service failed" };

export const createApp = ({ agent, logger = console, timeoutMs = DEFAULT_TIMEOUT_MS }) => {
  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.post("/career/analyze", async (req, res) => {
    const validation = validateCareerRequest(req.body);
    if (!validation.ok) return res.status(400).json({ error: validation.error });

    const profile = validation.value;
    logger.log(
      `[career] analyze | role="${profile.targetRole}" | level="${profile.experienceLevel}" | ` +
        `location="${profile.location}" | skills=${profile.currentSkills.length} | weeks=${profile.roadmapWeeks}`,
    );

    let result;
    try {
      result = await agent.invoke(
        { messages: [{ role: "user", content: buildUserMessage(profile) }] },
        { recursionLimit: RECURSION_LIMIT, signal: AbortSignal.timeout(timeoutMs) },
      );
    } catch (error) {
      logger.error("[career] agent invocation failed:", error);
      return res.status(502).json(AI_FAILURE);
    }

    const text = extractFinalText(result?.messages);
    if (!text) {
      logger.error("[career] agent returned no final text answer");
      return res.status(502).json({ error: "AI service returned an empty answer" });
    }

    const evidence = collectSearchEvidence(result.messages);
    logger.log(
      `[career] searches attempted=${evidence.attempted} succeeded=${evidence.succeeded} ` +
        `retrievedUrls=${evidence.urls.length}`,
    );

    if (evidence.attempted === 0) {
      logger.error("[career] agent answered without running any search; refusing an ungrounded answer");
      return res.status(502).json({ error: "AI service did not perform the required research" });
    }

    const guarded = applyEvidenceGuards(text, evidence);
    if (guarded.unverified.length) {
      logger.warn(`[career] answer cited ${guarded.unverified.length} URL(s) not returned by search`);
    }

    return res.json({ response: guarded.text });
  });

  app.use((error, req, res, next) => {
    if (error?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON" });
    }
    if (error?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large" });
    }
    logger.error("[career] unexpected error:", error);
    return res.status(500).json({ error: "Internal server error" });
  });

  return app;
};
