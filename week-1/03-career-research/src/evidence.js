import { contentToText } from "./messages.js";
import { SEARCH_TOOL_NAME } from "./searchTool.js";

const URL_PATTERN = /https?:\/\/[^\s<>()[\]{}"'`|]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?*_~]+$/;

export const SEARCH_FAILURE_NOTICE =
  "> **Search notice:** Live job-market search failed or returned no results for this request, " +
  "so the market requirements below are not backed by retrieved sources. " +
  "Treat them as general guidance and verify them independently.";

export const normalizeUrl = (url) => {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return url.trim().replace(/\/$/, "");
  }
};

const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const collectSearchEvidence = (messages) => {
  const urls = new Set();
  let attempted = 0;
  let succeeded = 0;

  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.type !== "tool" || message.name !== SEARCH_TOOL_NAME) continue;
    attempted += 1;

    const payload = parseJson(contentToText(message.content));
    if (payload?.status !== "ok" || !Array.isArray(payload.results)) continue;

    const found = payload.results
      .map((result) => result?.url)
      .filter((url) => typeof url === "string" && /^https?:\/\//.test(url));
    if (!found.length) continue;

    succeeded += 1;
    found.forEach((url) => urls.add(normalizeUrl(url)));
  }

  return { attempted, succeeded, urls: [...urls] };
};

export const extractUrls = (text) => {
  const matches = (text.match(URL_PATTERN) ?? []).map((url) => url.replace(TRAILING_PUNCTUATION, ""));
  return [...new Set(matches)];
};

export const findUnverifiedUrls = (text, verifiedUrls) => {
  const verified = new Set(verifiedUrls.map(normalizeUrl));
  return extractUrls(text).filter((url) => !verified.has(normalizeUrl(url)));
};

export const applyEvidenceGuards = (text, evidence) => {
  const unverified = findUnverifiedUrls(text, evidence.urls);
  let guarded = evidence.succeeded === 0 ? `${SEARCH_FAILURE_NOTICE}\n\n${text}` : text;

  if (unverified.length) {
    const list = unverified.map((url) => `> - ${url}`).join("\n");
    guarded +=
      "\n\n> **Source check:** the following links were not returned by search during this request " +
      `and could not be verified:\n${list}`;
  }

  return { text: guarded, unverified };
};
