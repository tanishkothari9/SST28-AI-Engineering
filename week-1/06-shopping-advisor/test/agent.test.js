import { test } from "node:test";
import assert from "node:assert/strict";
import { TavilySearch } from "@langchain/tavily";
import { createAgent, FakeToolCallingModel } from "langchain";
import { createApp } from "../src/app.js";
import { SYSTEM_PROMPT } from "../src/prompt.js";
import { createStoreTools, createWebSearchTool } from "../src/tools.js";

test("one agent executes store tools and Tavily, and the endpoint returns only final text", async () => {
  const calls = [];
  const log = (name, input) => calls.push({ name, input });
  const tavily = new TavilySearch({
    maxResults: 2,
    tavilyApiKey: "test-key",
    apiWrapper: { rawResults: async ({ query }) => ({ query, results: [{ title: "T", url: "https://shop.example/asus", content: "c" }] }) },
  });

  const model = new FakeToolCallingModel({
    toolCalls: [
      [
        { id: "1", name: "search_product", args: { productName: "ASUS Vivobook" } },
        { id: "2", name: "tavily_search", args: { query: "ASUS Vivobook 16GB price India" } },
      ],
      [],
    ],
  });

  const agent = createAgent({
    model,
    tools: [...Object.values(createStoreTools({ log })), createWebSearchTool(tavily, { log })],
    systemPrompt: SYSTEM_PROMPT,
  });

  const server = createApp({ agent }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/shopping/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Compare ASUS Vivobook with online prices" }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.deepEqual(Object.keys(json), ["response"]);
    assert.equal(typeof json.response, "string");
    assert.ok(json.response.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  assert.deepEqual(calls.map((c) => c.name).sort(), ["search_product", "tavily_search"]);
  assert.deepEqual(calls.find((c) => c.name === "search_product").input, { productName: "ASUS Vivobook" });
});
