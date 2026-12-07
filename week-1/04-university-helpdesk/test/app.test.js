import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "langchain";
import { createApp, MAX_PROMPT_LENGTH } from "../src/app.js";

const silent = () => {};

const startServer = async (agent) => {
  const errors = [];
  const app = createApp({ agent, log: silent, logError: (...args) => errors.push(args) });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const url = `http://127.0.0.1:${server.address().port}/helpdesk/chat`;
  return { url, errors, close: () => new Promise((resolve) => server.close(resolve)) };
};

const fakeAgent = (impl) => {
  const calls = [];
  return {
    calls,
    invoke: async (input, config) => {
      calls.push({ input, config });
      return impl(input);
    },
  };
};

const post = (url, body, raw = false) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? body : JSON.stringify(body),
  });

test("400 for invalid prompts without calling the agent", async (t) => {
  const agent = fakeAgent(() => ({ messages: [new AIMessage("should not happen")] }));
  const server = await startServer(agent);
  t.after(server.close);

  const badBodies = [
    {},
    { prompt: "" },
    { prompt: "   \n\t " },
    { prompt: 42 },
    { prompt: null },
    { prompt: ["What are the library hours?"] },
    { prompt: "x".repeat(MAX_PROMPT_LENGTH + 1) },
    { question: "When must I pay fees?" },
  ];
  for (const body of badBodies) {
    const res = await post(server.url, body);
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 60));
    const json = await res.json();
    assert.equal(typeof json.error, "string");
  }

  const malformed = await post(server.url, "{not json", true);
  assert.equal(malformed.status, 400);
  assert.equal(typeof (await malformed.json()).error, "string");

  const noBody = await fetch(server.url, { method: "POST" });
  assert.equal(noBody.status, 400);

  assert.equal(agent.calls.length, 0);
});

test("200 with the final answer only, invoking the agent with the user message", async (t) => {
  const agent = fakeAgent(() => ({
    messages: [
      new HumanMessage("When are exams and fees due?"),
      new AIMessage({
        content: "",
        tool_calls: [
          { name: "get_university_information", args: { topic: "examination" }, id: "1", type: "tool_call" },
          { name: "get_university_information", args: { topic: "fees" }, id: "2", type: "tool_call" },
        ],
      }),
      new ToolMessage({ content: '{"found":true,"topic":"examination"}', tool_call_id: "1" }),
      new ToolMessage({ content: '{"found":true,"topic":"fees"}', tool_call_id: "2" }),
      new AIMessage({ content: [{ type: "text", text: "Exams begin December 15; fees are due December 5." }] }),
    ],
  }));
  const server = await startServer(agent);
  t.after(server.close);

  const res = await post(server.url, { prompt: "  When are exams and fees due?  " });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/json/);
  const json = await res.json();
  assert.deepEqual(json, { response: "Exams begin December 15; fees are due December 5." });

  assert.equal(agent.calls.length, 1);
  assert.deepEqual(agent.calls[0].input, { messages: [{ role: "user", content: "When are exams and fees due?" }] });
  assert.equal(typeof agent.calls[0].config.recursionLimit, "number");
});

test("accepts a prompt of exactly the maximum length", async (t) => {
  const agent = fakeAgent(() => ({ messages: [new AIMessage("ok")] }));
  const server = await startServer(agent);
  t.after(server.close);
  const res = await post(server.url, { prompt: "a".repeat(MAX_PROMPT_LENGTH) });
  assert.equal(res.status, 200);
});

test("502 with a generic error when the agent throws", async (t) => {
  const agent = fakeAgent(() => {
    throw new Error("API key not valid: sk-secret-details");
  });
  const server = await startServer(agent);
  t.after(server.close);

  const res = await post(server.url, { prompt: "When must I pay fees?" });
  assert.equal(res.status, 502);
  const json = await res.json();
  assert.deepEqual(json, { error: "AI service failed" });
  assert.equal(server.errors.length, 1);
  assert.match(String(server.errors[0][1]), /API key not valid/);
});

test("502 when the final answer is empty or only tool output exists", async (t) => {
  const results = [
    { messages: [new HumanMessage("q"), new AIMessage("   ")] },
    { messages: [new HumanMessage("q"), new ToolMessage({ content: "raw tool data", tool_call_id: "1" })] },
    { messages: [] },
    {},
    undefined,
  ];
  let i = 0;
  const agent = fakeAgent(() => results[i++]);
  const server = await startServer(agent);
  t.after(server.close);

  for (let n = 0; n < results.length; n++) {
    const res = await post(server.url, { prompt: "Is 70% attendance enough?" });
    assert.equal(res.status, 502);
    const json = await res.json();
    assert.deepEqual(json, { error: "AI service failed" });
    assert.equal(JSON.stringify(json).includes("raw tool data"), false);
  }
});

test("unknown routes return 404 JSON", async (t) => {
  const server = await startServer(fakeAgent(() => ({})));
  t.after(server.close);
  const res = await fetch(server.url.replace("/helpdesk/chat", "/chat"), { method: "POST" });
  assert.equal(res.status, 404);
});

test("createApp requires an agent", () => {
  assert.throws(() => createApp({}), /agent/);
});
