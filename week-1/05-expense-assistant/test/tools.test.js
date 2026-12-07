import { test } from "node:test";
import assert from "node:assert/strict";
import { createAgent, FakeToolCallingModel } from "langchain";
import { createStore } from "../src/store.js";
import { createExpenseTools } from "../src/tools.js";
import { SYSTEM_PROMPT } from "../src/prompt.js";

const setup = () => {
  const logs = [];
  const store = createStore();
  const tools = createExpenseTools({ store, log: (line) => logs.push(line) });
  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  const call = async (name, input, config) => JSON.parse(await byName[name].invoke(input, config));
  return { logs, store, tools, call };
};

test("registers the four required tools plus check_affordability and add_expense", () => {
  const { tools } = setup();
  assert.deepEqual(
    tools.map((t) => t.name),
    ["get_total_expenses", "get_category_expenses", "get_expense_breakdown", "get_budget_status", "check_affordability", "add_expense"],
  );
  for (const t of tools) assert.ok(t.description.length > 20, t.name);
});

test("get_total_expenses returns INR 13,500", async () => {
  const { call } = setup();
  assert.deepEqual(await call("get_total_expenses", {}), { currency: "INR", totalSpent: 13500 });
});

test("get_category_expenses returns food INR 2,200 and not-found for rent", async () => {
  const { call } = setup();
  const food = await call("get_category_expenses", { category: "Food" });
  assert.equal(food.found, true);
  assert.equal(food.total, 2200);
  const rent = await call("get_category_expenses", { category: "rent" });
  assert.equal(rent.found, false);
  assert.deepEqual(rent.recordedCategories, ["food", "travel", "shopping", "entertainment", "utilities"]);
});

test("get_category_expenses rejects input that does not match its Zod schema", async () => {
  const { tools } = setup();
  const categoryTool = tools.find((t) => t.name === "get_category_expenses");
  await assert.rejects(() => categoryTool.invoke({ category: 42 }));
});

test("get_expense_breakdown is sorted highest first with shopping highest", async () => {
  const { call } = setup();
  const breakdown = await call("get_expense_breakdown", {});
  assert.equal(breakdown.total, 13500);
  assert.deepEqual(breakdown.highestCategory, { category: "shopping", total: 5500 });
  assert.equal(breakdown.categories[0].category, "shopping");
  assert.equal(breakdown.categories.length, 5);
});

test("get_budget_status returns budget, total and remaining", async () => {
  const { call } = setup();
  const status = await call("get_budget_status", {});
  assert.equal(status.budget, 20000);
  assert.equal(status.totalSpent, 13500);
  assert.equal(status.remaining, 6500);
});

test("check_affordability: INR 8,000 exceeds the budget by INR 1,500", async () => {
  const { call } = setup();
  const result = await call("check_affordability", { amount: 8000 });
  assert.equal(result.withinBudget, false);
  assert.equal(result.remainingAfter, -1500);
  assert.equal(result.exceedsBudgetBy, 1500);
  assert.ok((await call("check_affordability", { amount: -1 })).error);
});

test("every tool execution is logged with name, input and result", async () => {
  const { call, logs } = setup();
  await call("get_category_expenses", { category: "rent" });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[tool\] get_category_expenses input=\{"category":"rent"\} -> \{.*"found":false/);
});

test("add_expense refuses without confirmation and leaves data unchanged", async () => {
  const { call, store } = setup();
  for (const config of [undefined, { context: {} }, { context: { confirmAddExpense: false } }, { context: { confirmAddExpense: "true" } }]) {
    const result = await call("add_expense", { category: "food", amount: 500 }, config);
    assert.equal(result.added, false);
    assert.equal(result.requiresConfirmation, true);
    assert.match(result.message, /confirmAddExpense/);
  }
  assert.equal(store.getExpenses().length, 10);
  assert.equal((await call("get_total_expenses", {})).totalSpent, 13500);
});

test("add_expense rejects non-positive amounts even when confirmed", async () => {
  const { call, store } = setup();
  for (const amount of [0, -250]) {
    const result = await call("add_expense", { category: "food", amount }, { context: { confirmAddExpense: true } });
    assert.equal(result.added, false);
    assert.match(result.error, /greater than zero/);
  }
  const unconfirmed = await call("add_expense", { category: "food", amount: -1 });
  assert.equal(unconfirmed.requiresConfirmation, undefined);
  assert.ok(unconfirmed.error);
  assert.equal(store.getExpenses().length, 10);
});

test("add_expense updates totals when confirmed and notes the reset on restart", async () => {
  const { call } = setup();
  const result = await call("add_expense", { category: "Food", amount: 500 }, { context: { confirmAddExpense: true } });
  assert.equal(result.added, true);
  assert.deepEqual(result.expense, { id: 11, category: "food", amount: 500 });
  assert.equal(result.categoryTotal, 2700);
  assert.equal(result.budgetStatus.totalSpent, 14000);
  assert.equal(result.budgetStatus.remaining, 6000);
  assert.match(result.note, /reset when the server restarts/);
  assert.equal((await call("get_total_expenses", {})).totalSpent, 14000);
  assert.equal((await call("get_category_expenses", { category: "food" })).total, 2700);
});

const runAgent = (tools, toolCalls, confirmAddExpense) =>
  createAgent({ model: new FakeToolCallingModel({ toolCalls }), tools, systemPrompt: SYSTEM_PROMPT }).invoke(
    { messages: [{ role: "user", content: "add 500 to food" }] },
    { context: { confirmAddExpense } },
  );

test("createAgent passes per-request context to add_expense (no shared flag)", async () => {
  const { tools, store } = setup();
  const addCall = [[{ name: "add_expense", args: { category: "food", amount: 500 }, id: "call_1" }], []];

  const [denied, allowed] = await Promise.all([
    runAgent(tools, addCall, false),
    runAgent(tools, addCall, true),
  ]);

  const toolResult = (result) => JSON.parse(result.messages.find((m) => m.type === "tool").content);
  assert.equal(toolResult(denied).added, false);
  assert.equal(toolResult(allowed).added, true);
  assert.equal(store.getExpenses().length, 11);
});

test("an agent can call several tools for a combined question", async () => {
  const { tools, logs } = setup();
  await runAgent(tools, [[
    { name: "get_expense_breakdown", args: {}, id: "a" },
    { name: "get_budget_status", args: {}, id: "b" },
  ], []], false);
  assert.equal(logs.length, 2);
  assert.ok(logs.some((line) => line.includes("get_expense_breakdown")));
  assert.ok(logs.some((line) => line.includes("get_budget_status")));
});
