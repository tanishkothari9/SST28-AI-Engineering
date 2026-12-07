import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { createApp, MAX_PROMPT_LENGTH } from "../src/app.js";
import { extractFinalText } from "../src/extract.js";

let server;
let baseUrl;
let agentImpl;
let agentCalls = 0;

const fakeAgent = {
  invoke: async (input, config) => {
    agentCalls += 1;
    return agentImpl(input, config);
  },
};

const post = (body, headers = { "Content-Type": "application/json" }) =>
  fetch(`${baseUrl}/shopping/chat`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

before(async () => {
  server = createApp({ agent: fakeAgent }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const invalidBodies = [
  ["missing prompt", {}],
  ["empty prompt", { prompt: "" }],
  ["whitespace prompt", { prompt: "   \n\t" }],
  ["numeric prompt", { prompt: 42 }],
  ["array prompt", { prompt: ["hi"] }],
  ["null prompt", { prompt: null }],
  ["too long prompt", { prompt: "a".repeat(MAX_PROMPT_LENGTH + 1) }],
];

for (const [label, body] of invalidBodies) {
  test(`400 for ${label} without calling the agent`, async () => {
    const before = agentCalls;
    const res = await post(body);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(typeof json.error, "string");
    assert.equal(agentCalls, before);
  });
}

test("400 for malformed JSON and non-JSON bodies", async () => {
  const before = agentCalls;
  const bad = await post("{not json");
  assert.equal(bad.status, 400);
  assert.equal(typeof (await bad.json()).error, "string");
  const text = await post("prompt=hi", { "Content-Type": "text/plain" });
  assert.equal(text.status, 400);
  assert.equal(agentCalls, before);
});

test("200 with the final AI text and agent receives the user message", async () => {
  let received;
  agentImpl = async (input, config) => {
    received = { input, config };
    return {
      messages: [
        new HumanMessage("Price of MacBook Air?"),
        new AIMessage({ content: "", tool_calls: [{ id: "1", name: "search_product", args: { productName: "MacBook Air" } }] }),
        new ToolMessage({ content: '{"found":true}', tool_call_id: "1" }),
        new AIMessage("The MacBook Air has a store price of INR 90,000."),
      ],
    };
  };
  const res = await post({ prompt: "  Price of MacBook Air?  " });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { response: "The MacBook Air has a store price of INR 90,000." });
  assert.deepEqual(received.input, { messages: [{ role: "user", content: "Price of MacBook Air?" }] });
  assert.equal(typeof received.config.recursionLimit, "number");
});

test("200 when final AI content is an array of parts", async () => {
  agentImpl = async () => ({
    messages: [
      new AIMessage({
        content: [
          { type: "thinking", thinking: "hidden" },
          { type: "text", text: "An operating system " },
          { type: "text", text: "manages hardware and software." },
        ],
      }),
    ],
  });
  const res = await post({ prompt: "What is an operating system?" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { response: "An operating system manages hardware and software." });
});

test("502 when the agent throws", async () => {
  agentImpl = async () => {
    throw new Error("upstream exploded with secret details");
  };
  const res = await post({ prompt: "hello" });
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: "AI service failed" });
});

test("502 when the final answer is empty", async () => {
  agentImpl = async () => ({ messages: [new AIMessage("   ")] });
  const res = await post({ prompt: "hello" });
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: "AI service failed" });
});

test("502 when only tool messages are present (tool output is never returned)", async () => {
  agentImpl = async () => ({ messages: [new ToolMessage({ content: '{"price":90000}', tool_call_id: "1" })] });
  const res = await post({ prompt: "hello" });
  assert.equal(res.status, 502);
});

test("404 JSON for unknown routes", async () => {
  const res = await fetch(`${baseUrl}/nope`);
  assert.equal(res.status, 404);
});

test("extractFinalText ignores trailing tool messages and handles plain objects", () => {
  assert.equal(
    extractFinalText({
      messages: [
        new AIMessage("Final answer"),
        new ToolMessage({ content: "raw tool output", tool_call_id: "x" }),
      ],
    }),
    "Final answer"
  );
  assert.equal(extractFinalText({ messages: [{ role: "assistant", content: [{ type: "text", text: "Hi" }, "!"] }] }), "Hi!");
  assert.equal(extractFinalText({ messages: [{ role: "tool", content: "secret" }] }), "");
  assert.equal(extractFinalText(undefined), "");
  assert.equal(extractFinalText({ messages: [{ type: "ai", content: { weird: true } }] }), "");
});
