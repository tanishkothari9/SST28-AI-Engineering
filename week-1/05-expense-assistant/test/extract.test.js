import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "langchain";
import { extractFinalText } from "../src/extract.js";

test("extracts string content from the final AI message", () => {
  const result = { messages: [new HumanMessage("hi"), new AIMessage("  You spent INR 13,500.  ")] };
  assert.equal(extractFinalText(result), "You spent INR 13,500.");
});

test("extracts and joins text parts from array content, ignoring non-text parts", () => {
  const result = {
    messages: [
      new AIMessage({
        content: [
          { type: "thinking", thinking: "hidden" },
          { type: "text", text: "Shopping is highest " },
          { type: "text", text: "at INR 5,500." },
        ],
      }),
    ],
  };
  assert.equal(extractFinalText(result), "Shopping is highest at INR 5,500.");
});

test("handles plain-object messages with string parts", () => {
  assert.equal(extractFinalText({ messages: [{ role: "assistant", content: ["INR ", { type: "text", text: "6,500" }] }] }), "INR 6,500");
});

test("never returns tool messages or tool-calling AI messages", () => {
  const toolCalling = new AIMessage({ content: "", tool_calls: [{ name: "get_total_expenses", args: {}, id: "1" }] });
  const toolMessage = new ToolMessage({ content: '{"totalSpent":13500}', tool_call_id: "1" });
  assert.equal(extractFinalText({ messages: [new HumanMessage("q"), toolCalling, toolMessage] }), "");
});

test("returns empty string for missing, empty or whitespace results", () => {
  assert.equal(extractFinalText(undefined), "");
  assert.equal(extractFinalText({}), "");
  assert.equal(extractFinalText({ messages: [] }), "");
  assert.equal(extractFinalText({ messages: [new AIMessage("   ")] }), "");
  assert.equal(extractFinalText({ messages: [new AIMessage({ content: [{ type: "image_url", image_url: "x" }] })] }), "");
});
