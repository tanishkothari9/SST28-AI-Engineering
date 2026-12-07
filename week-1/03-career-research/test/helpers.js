import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { SEARCH_TOOL_NAME } from "../src/searchTool.js";

export const silentLogger = { log: () => {}, warn: () => {}, error: () => {} };

export const searchToolMessage = (payload, id = "call_1") =>
  new ToolMessage({ content: JSON.stringify(payload), tool_call_id: id, name: SEARCH_TOOL_NAME });

export const okSearch = (query, urls) => ({
  query,
  status: "ok",
  results: urls.map((url, index) => ({ title: `Result ${index + 1}`, url, snippet: "Requirements: Node.js, SQL" })),
});

export const agentRun = (finalContent, toolMessages = [searchToolMessage(okSearch("q", ["https://jobs.example.com/backend"]))]) => ({
  messages: [
    new HumanMessage("profile"),
    new AIMessage({ content: "", tool_calls: [{ name: SEARCH_TOOL_NAME, args: { query: "q" }, id: "call_1" }] }),
    ...toolMessages,
    new AIMessage({ content: finalContent }),
  ],
});

export const createFakeAgent = (impl) => {
  const calls = [];
  return {
    calls,
    invoke: async (input, config) => {
      calls.push({ input, config });
      return impl(input, config);
    },
  };
};
