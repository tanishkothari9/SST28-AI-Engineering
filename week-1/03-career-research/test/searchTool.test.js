import { test } from "node:test";
import assert from "node:assert/strict";
import { TavilySearch } from "@langchain/tavily";
import { SEARCH_TOOL_NAME, createSearchTool } from "../src/searchTool.js";

const recordingLogger = () => {
  const lines = { log: [], error: [] };
  return {
    lines,
    log: (...args) => lines.log.push(args.join(" ")),
    warn: (...args) => lines.log.push(args.join(" ")),
    error: (...args) => lines.error.push(args.map(String).join(" ")),
  };
};

const tavilyWith = (rawResults) => new TavilySearch({ maxResults: 5, apiWrapper: { rawResults } });

test("logs the query and returns trimmed ok results from Tavily", async () => {
  const logger = recordingLogger();
  const tavily = tavilyWith(async ({ query }) => ({
    query,
    results: [
      { title: "Backend jobs", url: "https://jobs.example.com/1", content: "x".repeat(2000), published_date: "2026-11-01" },
      { title: "No URL", content: "dropped" },
    ],
  }));
  const searchTool = createSearchTool({ tavily, logger });

  assert.equal(searchTool.name, SEARCH_TOOL_NAME);
  const payload = JSON.parse(await searchTool.invoke({ query: "backend developer India" }));

  assert.equal(payload.status, "ok");
  assert.equal(payload.results.length, 1);
  assert.equal(payload.results[0].url, "https://jobs.example.com/1");
  assert.equal(payload.results[0].snippet.length, 700);
  assert.ok(logger.lines.log.some((line) => line.includes('query="backend developer India"')));
});

test("returns an explicit error result and logs when Tavily fails", async () => {
  const logger = recordingLogger();
  const tavily = tavilyWith(async () => {
    throw new Error("Error 401: Unauthorized");
  });
  const payload = JSON.parse(await createSearchTool({ tavily, logger }).invoke({ query: "frontend jobs Berlin" }));

  assert.equal(payload.status, "error");
  assert.deepEqual(payload.results, []);
  assert.equal(logger.lines.error.length, 1);
  assert.match(logger.lines.error[0], /failed/);
});

test("returns an explicit error result when the Tavily client itself throws", async () => {
  const logger = recordingLogger();
  const tavily = { invoke: async () => { throw new Error("network down"); } };
  const payload = JSON.parse(await createSearchTool({ tavily, logger }).invoke({ query: "ai engineer jobs" }));
  assert.equal(payload.status, "error");
});

test("returns an empty result when Tavily finds nothing", async () => {
  const logger = recordingLogger();
  const tavily = tavilyWith(async () => ({ results: [] }));
  const payload = JSON.parse(await createSearchTool({ tavily, logger }).invoke({ query: "obscure role Antarctica" }));
  assert.equal(payload.status, "empty");
  assert.equal(logger.lines.error.length, 0);
});
