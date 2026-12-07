import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeToolCallingModel } from "langchain";
import { TavilySearch } from "@langchain/tavily";
import { createCareerAgent } from "../src/agent.js";
import { collectSearchEvidence } from "../src/evidence.js";
import { MAX_SEARCHES } from "../src/prompt.js";
import { SEARCH_TOOL_NAME, createSearchTool } from "../src/searchTool.js";
import { silentLogger } from "./helpers.js";

const searchCall = (id, query) => ({ id, name: SEARCH_TOOL_NAME, args: { query } });

const buildAgent = (toolCalls, rawResults) => {
  const tavily = new TavilySearch({ maxResults: 5, apiWrapper: { rawResults } });
  const model = new FakeToolCallingModel({ toolCalls });
  return createCareerAgent({ model, searchTool: createSearchTool({ tavily, logger: silentLogger }) });
};

test("real createAgent loop executes the search tool and exposes its URLs as evidence", async () => {
  const queries = [];
  const agent = buildAgent(
    [[searchCall("1", "backend developer requirements India"), searchCall("2", "fresher backend skills India")], []],
    async ({ query }) => {
      queries.push(query);
      return { results: [{ title: query, url: `https://jobs.example.com/${queries.length}`, content: "Node.js, SQL" }] };
    },
  );

  const result = await agent.invoke({ messages: [{ role: "user", content: "profile" }] });
  const evidence = collectSearchEvidence(result.messages);

  assert.deepEqual(queries.sort(), ["backend developer requirements India", "fresher backend skills India"]);
  assert.equal(evidence.attempted, 2);
  assert.equal(evidence.succeeded, 2);
  assert.equal(evidence.urls.length, 2);
  assert.equal(result.messages.at(-1).type, "ai");
});

test("search calls beyond the per-run limit are blocked before reaching Tavily", async () => {
  let executed = 0;
  const calls = Array.from({ length: MAX_SEARCHES + 2 }, (_, i) => searchCall(String(i), `query ${i}`));
  const agent = buildAgent([calls, []], async () => {
    executed += 1;
    return { results: [{ title: "t", url: `https://jobs.example.com/${executed}`, content: "c" }] };
  });

  await agent.invoke({ messages: [{ role: "user", content: "profile" }] });
  assert.equal(executed, MAX_SEARCHES);
});

test("a failing Tavily search reaches the model as an explicit error result", async () => {
  const agent = buildAgent([[searchCall("1", "ai engineer jobs Pune")], []], async () => {
    throw new Error("Error 401: invalid key");
  });

  const result = await agent.invoke({ messages: [{ role: "user", content: "profile" }] });
  const toolMessage = result.messages.find((message) => message.type === "tool");

  assert.equal(JSON.parse(toolMessage.content).status, "error");
  assert.deepEqual(collectSearchEvidence(result.messages), { attempted: 1, succeeded: 0, urls: [] });
});
