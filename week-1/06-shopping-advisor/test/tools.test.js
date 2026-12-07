import { test } from "node:test";
import assert from "node:assert/strict";
import { TavilySearch } from "@langchain/tavily";
import { createStoreTools, createWebSearchTool } from "../src/tools.js";

const createRecorder = () => {
  const calls = [];
  return { calls, log: (name, input) => calls.push({ name, input }) };
};

test("each custom tool has the expected name", () => {
  const tools = createStoreTools({ log: () => {} });
  assert.deepEqual(Object.values(tools).map((t) => t.name), ["search_product", "filter_products", "check_stock", "calculate_total"]);
});

test("search_product returns store data and logs the call", async () => {
  const { calls, log } = createRecorder();
  const { searchProductTool } = createStoreTools({ log });
  const result = JSON.parse(await searchProductTool.invoke({ productName: "MacBook Air" }));
  assert.equal(result.found, true);
  assert.equal(result.products[0].price, 90000);
  assert.deepEqual(calls, [{ name: "search_product", input: { productName: "MacBook Air" } }]);

  const missing = JSON.parse(await searchProductTool.invoke({ productName: "Galaxy Tab" }));
  assert.equal(missing.found, false);
});

test("filter_products applies category, inclusive budget and RAM", async () => {
  const { filterProductsTool } = createStoreTools({ log: () => {} });
  const result = JSON.parse(await filterProductsTool.invoke({ category: "laptops", maxPrice: 60000, minRamGB: 16 }));
  assert.equal(result.count, 2);
  assert.deepEqual(result.products.map((p) => [p.name, p.inStock]), [["ASUS Vivobook", true], ["Dell Inspiron", false]]);

  const empty = JSON.parse(await filterProductsTool.invoke({ category: "accessories", minRamGB: 8 }));
  assert.equal(empty.count, 0);
  assert.match(empty.message, /No store products/);
});

test("filter_products rejects invalid arguments via Zod", async () => {
  const { filterProductsTool } = createStoreTools({ log: () => {} });
  await assert.rejects(filterProductsTool.invoke({ category: "laptop", maxPrice: -1 }));
  await assert.rejects(filterProductsTool.invoke({ category: "laptop", minRamGB: 0 }));
  await assert.rejects(filterProductsTool.invoke({ category: "laptop", maxPrice: "60000" }));
  await assert.rejects(filterProductsTool.invoke({ maxPrice: 60000 }));
});

test("check_stock reports Dell Inspiron out of stock", async () => {
  const { checkStockTool } = createStoreTools({ log: () => {} });
  const result = JSON.parse(await checkStockTool.invoke({ productName: "dell inspiron" }));
  assert.equal(result.products[0].inStock, false);
  assert.equal(result.products[0].stock, 0);
  await assert.rejects(checkStockTool.invoke({ productName: "" }));
});

test("calculate_total computes combined price and budget status", async () => {
  const { calculateTotalTool } = createStoreTools({ log: () => {} });
  const result = JSON.parse(await calculateTotalTool.invoke({ productNames: ["Lenovo IdeaPad", "Mechanical Keyboard"], budget: 50000 }));
  assert.equal(result.total, 48500);
  assert.equal(result.withinBudget, true);
  assert.equal(result.remainingBudget, 1500);
  await assert.rejects(calculateTotalTool.invoke({ productNames: [] }));
  await assert.rejects(calculateTotalTool.invoke({ productNames: ["Lenovo"], budget: -5 }));
});

const fakeTavily = (rawResults) =>
  new TavilySearch({ maxResults: 2, tavilyApiKey: "test-key", apiWrapper: { rawResults } });

test("web search wrapper keeps TavilySearch name/schema and returns trimmed results", async () => {
  const { calls, log } = createRecorder();
  const search = createWebSearchTool(
    fakeTavily(async () => ({
      query: "ASUS Vivobook price",
      results: [{ title: "Listing", url: "https://shop.example/asus", content: "Vivobook 16GB", score: 0.9, raw_content: "x" }],
    })),
    { log, logError: () => {} }
  );
  assert.equal(search.name, "tavily_search");
  const result = JSON.parse(await search.invoke({ query: "ASUS Vivobook price" }));
  assert.equal(result.source, "external_web_search");
  assert.deepEqual(result.results, [{ title: "Listing", url: "https://shop.example/asus", content: "Vivobook 16GB" }]);
  assert.deepEqual(calls, [{ name: "tavily_search", input: { query: "ASUS Vivobook price" } }]);
});

test("web search wrapper logs and surfaces an explicit error when Tavily fails", async () => {
  const errors = [];
  const search = createWebSearchTool(
    fakeTavily(async () => {
      throw new Error("Error 401: Unauthorized");
    }),
    { log: () => {}, logError: (...args) => errors.push(args) }
  );
  const result = JSON.parse(await search.invoke({ query: "MacBook Air price" }));
  assert.match(result.error, /External web search failed/);
  assert.match(result.instruction, /Do not invent/);
  assert.equal(result.results, undefined);
  assert.equal(errors.length, 1);
  assert.match(String(errors[0][1]), /401/);
});

test("web search wrapper treats an empty result set as an error", async () => {
  const errors = [];
  const search = createWebSearchTool(fakeTavily(async () => ({ results: [] })), {
    log: () => {},
    logError: (...args) => errors.push(args),
  });
  const result = JSON.parse(await search.invoke({ query: "nothing" }));
  assert.ok(result.error);
  assert.equal(errors.length, 1);
});
