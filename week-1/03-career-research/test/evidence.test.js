import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import {
  SEARCH_FAILURE_NOTICE,
  applyEvidenceGuards,
  collectSearchEvidence,
  extractUrls,
  findUnverifiedUrls,
} from "../src/evidence.js";
import { okSearch, searchToolMessage } from "./helpers.js";

test("collects URLs only from successful search tool messages", () => {
  const messages = [
    new AIMessage({ content: "See https://ai-message.example.com" }),
    searchToolMessage(okSearch("a", ["https://jobs.example.com/a", "https://jobs.example.com/b/"]), "1"),
    searchToolMessage(okSearch("b", ["https://jobs.example.com/a", "https://news.example.com/c#top"]), "2"),
    searchToolMessage({ query: "c", status: "error", results: [], message: "failed" }, "3"),
    searchToolMessage({ query: "d", status: "empty", results: [] }, "4"),
    new ToolMessage({ content: "not json", tool_call_id: "5", name: "tavily_search" }),
    new ToolMessage({ content: JSON.stringify(okSearch("x", ["https://other-tool.example.com"])), tool_call_id: "6", name: "other_tool" }),
  ];

  const evidence = collectSearchEvidence(messages);
  assert.equal(evidence.attempted, 5);
  assert.equal(evidence.succeeded, 2);
  assert.deepEqual(evidence.urls.sort(), [
    "https://jobs.example.com/a",
    "https://jobs.example.com/b",
    "https://news.example.com/c",
  ]);
});

test("reports zero attempts when no search ran", () => {
  assert.deepEqual(collectSearchEvidence([new AIMessage("hi")]), { attempted: 0, succeeded: 0, urls: [] });
  assert.deepEqual(collectSearchEvidence(undefined), { attempted: 0, succeeded: 0, urls: [] });
});

test("extracts URLs from markdown and strips trailing punctuation", () => {
  const text = "See [jobs](https://jobs.example.com/a). Also https://b.example.com/x, and <https://c.example.com>.";
  assert.deepEqual(extractUrls(text), ["https://jobs.example.com/a", "https://b.example.com/x", "https://c.example.com"]);
});

test("flags cited URLs that search never returned", () => {
  const text = "Real: https://jobs.example.com/a/ Fake: https://invented.example.com/job";
  assert.deepEqual(findUnverifiedUrls(text, ["https://jobs.example.com/a"]), ["https://invented.example.com/job"]);
});

test("guards prepend a search-failure notice when no search succeeded", () => {
  const { text, unverified } = applyEvidenceGuards("Report", { attempted: 2, succeeded: 0, urls: [] });
  assert.ok(text.startsWith(SEARCH_FAILURE_NOTICE));
  assert.deepEqual(unverified, []);
});

test("guards append a source check for unverified URLs and leave verified answers untouched", () => {
  const evidence = { attempted: 1, succeeded: 1, urls: ["https://jobs.example.com/a"] };
  assert.equal(applyEvidenceGuards("Source: https://jobs.example.com/a", evidence).text, "Source: https://jobs.example.com/a");

  const guarded = applyEvidenceGuards("Source: https://made-up.example.com", evidence);
  assert.match(guarded.text, /Source check/);
  assert.match(guarded.text, /- https:\/\/made-up\.example\.com/);
});
