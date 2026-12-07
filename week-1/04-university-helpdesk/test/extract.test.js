import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "langchain";
import { extractFinalText, summarizeToolCalls } from "../src/extract.js";

const toolCallMessage = new AIMessage({
  content: "",
  tool_calls: [{ name: "get_university_information", args: { topic: "fees" }, id: "call_1", type: "tool_call" }],
});
const toolResult = new ToolMessage({ content: '{"found":true,"topic":"fees"}', tool_call_id: "call_1" });

test("returns the last AI message text and ignores tool messages", () => {
  const result = {
    messages: [new HumanMessage("When must I pay fees?"), toolCallMessage, toolResult, new AIMessage("Pay by December 5.")],
  };
  assert.equal(extractFinalText(result), "Pay by December 5.");
});

test("never returns tool message content even when a tool message is last", () => {
  const result = { messages: [new HumanMessage("hi"), toolCallMessage, toolResult] };
  assert.equal(extractFinalText(result), "");
});

test("handles content arrays of text parts and skips non-text parts", () => {
  const message = new AIMessage({
    content: [
      { type: "text", text: "Exams begin December 15. " },
      { type: "image_url", image_url: "https://example.com/x.png" },
      { type: "text", text: "Fees are due December 5." },
    ],
  });
  assert.equal(extractFinalText({ messages: [message] }), "Exams begin December 15. Fees are due December 5.");
});

test("handles plain-object messages with string or array content", () => {
  assert.equal(extractFinalText({ messages: [{ role: "assistant", content: "  Hello  " }] }), "Hello");
  assert.equal(
    extractFinalText({ messages: [{ type: "ai", content: ["Part one. ", { type: "text", text: "Part two." }] }] }),
    "Part one. Part two."
  );
  assert.equal(extractFinalText({ messages: [{ role: "tool", content: "secret tool output" }] }), "");
});

test("returns empty string for missing, malformed or blank results", () => {
  assert.equal(extractFinalText(undefined), "");
  assert.equal(extractFinalText({}), "");
  assert.equal(extractFinalText({ messages: "nope" }), "");
  assert.equal(extractFinalText({ messages: [new AIMessage("   ")] }), "");
  assert.equal(extractFinalText({ messages: [new AIMessage({ content: [] })] }), "");
});

test("summarizeToolCalls lists requested tool calls", () => {
  assert.deepEqual(summarizeToolCalls({ messages: [toolCallMessage, toolResult] }), [
    'get_university_information({"topic":"fees"})',
  ]);
  assert.deepEqual(summarizeToolCalls({}), []);
});
