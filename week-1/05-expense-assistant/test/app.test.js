import { test, before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "langchain";
import { createApp, MAX_PROMPT_LENGTH } from "../src/app.js";

let behaviour;
const calls = [];
const fakeAgent = {
  invoke: async (input, config) => {
    calls.push({ input, config });
    return behaviour(input, config);
  },
};

let server;
let baseUrl;

before(async () => {
  server = createApp({ agent: fakeAgent }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  calls.length = 0;
  behaviour = () => ({ messages: [new HumanMessage("q"), new AIMessage("You have spent INR 13,500.")] });
});

const post = (body, headers = { "Content-Type": "application/json" }) =>
  fetch(`${baseUrl}/expenses/chat`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const badRequests = [
  ["missing prompt", {}],
  ["empty prompt", { prompt: "" }],
  ["blank prompt", { prompt: "   \n\t " }],
  ["non-string prompt", { prompt: 42 }],
  ["null prompt", { prompt: null }],
  ["array prompt", { prompt: ["How much?"] }],
  ["too long prompt", { prompt: "a".repeat(MAX_PROMPT_LENGTH + 1) }],
  ["string confirmAddExpense", { prompt: "add 100 to food", confirmAddExpense: "true" }],
  ["numeric confirmAddExpense", { prompt: "add 100 to food", confirmAddExpense: 1 }],
  ["null confirmAddExpense", { prompt: "add 100 to food", confirmAddExpense: null }],
  ["array body", [{ prompt: "hi" }]],
];

for (const [name, body] of badRequests) {
  test(`400 for ${name} without calling the agent`, async () => {
    const res = await post(body);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(typeof json.error, "string");
    assert.ok(json.error.length > 0);
    assert.equal(calls.length, 0);
  });
}

test("400 for malformed JSON", async () => {
  const res = await post('{"prompt":');
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
  assert.equal(calls.length, 0);
});

test("400 when the body is not JSON", async () => {
  const res = await post("prompt=hi", { "Content-Type": "text/plain" });
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

test("prompt at exactly the maximum length is accepted", async () => {
  const res = await post({ prompt: "a".repeat(MAX_PROMPT_LENGTH) });
  assert.equal(res.status, 200);
});

test("200 returns only the final text response", async () => {
  behaviour = () => ({
    messages: [
      new HumanMessage("How much have I spent?"),
      new AIMessage({ content: "", tool_calls: [{ name: "get_total_expenses", args: {}, id: "1" }] }),
      new ToolMessage({ content: '{"totalSpent":13500}', tool_call_id: "1" }),
      new AIMessage({ content: [{ type: "text", text: "You have spent INR 13,500." }] }),
    ],
  });
  const res = await post({ prompt: "  How much have I spent?  " });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { response: "You have spent INR 13,500." });
  assert.deepEqual(calls[0].input, { messages: [{ role: "user", content: "How much have I spent?" }] });
});

test("confirmAddExpense is passed per request through the agent context", async () => {
  await post({ prompt: "Add INR 500 to food", confirmAddExpense: true });
  await post({ prompt: "Add INR 500 to food" });
  await post({ prompt: "Add INR 500 to food", confirmAddExpense: false });
  assert.deepEqual(calls.map((c) => c.config.context), [
    { confirmAddExpense: true },
    { confirmAddExpense: false },
    { confirmAddExpense: false },
  ]);
  assert.ok(calls.every((c) => Number.isInteger(c.config.recursionLimit)));
});

test("502 with a generic error when the agent throws", async () => {
  const consoleError = mock.method(console, "error", () => {});
  behaviour = () => {
    throw new Error("upstream exploded with secret details");
  };
  const res = await post({ prompt: "How much have I spent?" });
  consoleError.mock.restore();
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { error: "AI service failed" });
  assert.equal(consoleError.mock.callCount(), 1);
});

test("502 when the agent returns no final text", async () => {
  const consoleError = mock.method(console, "error", () => {});
  const emptyResults = [
    { messages: [new HumanMessage("q"), new AIMessage("")] },
    { messages: [new HumanMessage("q"), new AIMessage("   ")] },
    { messages: [new HumanMessage("q"), new ToolMessage({ content: "13500", tool_call_id: "1" })] },
    { messages: [] },
    {},
    null,
  ];
  for (const result of emptyResults) {
    behaviour = () => result;
    const res = await post({ prompt: "How much have I spent?" });
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { error: "AI service failed" });
  }
  consoleError.mock.restore();
});

test("unknown routes return JSON 404", async () => {
  const res = await fetch(`${baseUrl}/nope`);
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});
