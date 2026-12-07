import { tool } from "langchain";
import * as z from "zod";

export const SEARCH_TOOL_NAME = "tavily_search";

const MAX_SNIPPET_LENGTH = 700;
const NO_RESULTS_PREFIX = "No search results found";

const toResult = ({ title, url, content, published_date: publishedDate }) => ({
  title: title ?? "",
  url,
  snippet: (content ?? "").slice(0, MAX_SNIPPET_LENGTH),
  ...(publishedDate ? { publishedDate } : {}),
});

const emptyResult = (query) => ({
  query,
  status: "empty",
  results: [],
  message: "The search returned no results for this query.",
});

const errorResult = (query) => ({
  query,
  status: "error",
  results: [],
  message: "The search service failed. No evidence is available from this query.",
});

export const runSearch = async ({ tavily, query, logger = console }) => {
  logger.log(`[tool] ${SEARCH_TOOL_NAME} executing | query="${query}"`);
  try {
    const raw = await tavily.invoke({ query });

    if (raw?.error) {
      if (String(raw.error).startsWith(NO_RESULTS_PREFIX)) {
        logger.log(`[tool] ${SEARCH_TOOL_NAME} returned no results | query="${query}"`);
        return emptyResult(query);
      }
      throw new Error(String(raw.error));
    }

    const results = (Array.isArray(raw?.results) ? raw.results : [])
      .filter((item) => typeof item?.url === "string" && /^https?:\/\//.test(item.url))
      .map(toResult);

    if (!results.length) {
      logger.log(`[tool] ${SEARCH_TOOL_NAME} returned no results | query="${query}"`);
      return emptyResult(query);
    }

    logger.log(`[tool] ${SEARCH_TOOL_NAME} ok | ${results.length} results | query="${query}"`);
    return { query, status: "ok", results };
  } catch (error) {
    logger.error(`[tool] ${SEARCH_TOOL_NAME} failed | query="${query}" |`, error);
    return errorResult(query);
  }
};

export const createSearchTool = ({ tavily, logger = console }) =>
  tool(async ({ query }) => JSON.stringify(await runSearch({ tavily, query, logger })), {
    name: SEARCH_TOOL_NAME,
    description:
      "Search the live web for current job postings, hiring requirements and in-demand skills. " +
      "Input is a concise query that names the role and, where relevant, the location. " +
      'Returns JSON with "status" ("ok", "empty" or "error") and results containing title, url and snippet.',
    schema: z.object({
      query: z.string().min(3).max(300).describe("Concise web search query, e.g. 'Backend developer fresher job requirements India'"),
    }),
  });
