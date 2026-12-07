import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { extractFinalText } from "../src/messages.js";
import { agentRun, searchToolMessage } from "./helpers.js";

test("returns the final AI text and ignores tool messages", () => {
  const run = agentRun("## 1. Current Market Requirements\nFinal answer");
  assert.equal(extractFinalText(run.messages), "## 1. Current Market Requirements\nFinal answer");
});

test("joins text parts when content is an array and skips non-text parts", () => {
  const messages = [
    new HumanMessage("hi"),
    new AIMessage({
      content: [
        { type: "thinking", thinking: "hidden" },
        { type: "text", text: "Part one. " },
        { type: "text", text: "Part two." },
      ],
    }),
  ];
  assert.equal(extractFinalText(messages), "Part one. Part two.");
});

test("handles plain-object messages with array content", () => {
  const messages = [{ type: "ai", content: [{ type: "text", text: "  plain  " }, { type: "image_url", image_url: "x" }] }];
  assert.equal(extractFinalText(messages), "plain");
});

test("never returns a tool message even when it is last", () => {
  const messages = [
    new HumanMessage("hi"),
    new AIMessage({ content: "", tool_calls: [{ name: "tavily_search", args: { query: "q" }, id: "1" }] }),
    searchToolMessage({ status: "ok", results: [{ url: "https://a.example.com" }] }, "1"),
  ];
  assert.equal(extractFinalText(messages), "");
});

test("returns empty for blank answers, missing AI messages and bad input", () => {
  assert.equal(extractFinalText([new HumanMessage("hi"), new AIMessage({ content: "   " })]), "");
  assert.equal(extractFinalText([new ToolMessage({ content: "x", tool_call_id: "1" })]), "");
  assert.equal(extractFinalText(undefined), "");
  assert.equal(extractFinalText([]), "");
});
