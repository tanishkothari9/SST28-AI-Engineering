import { test } from "node:test";
import assert from "node:assert/strict";
import { starterExpenses } from "../src/data.js";
import { createStore, validateNewExpense } from "../src/store.js";
import { getTotalExpenses } from "../src/calculations.js";

test("each store starts from a fresh copy of the starter data", () => {
  const first = createStore();
  const second = createStore();
  first.addExpense({ category: "food", amount: 100 });
  assert.equal(getTotalExpenses(first.getExpenses()), 13600);
  assert.equal(getTotalExpenses(second.getExpenses()), 13500);
  assert.equal(starterExpenses.length, 10);
  assert.equal(first.getMonthlyBudget(), 20000);
});

test("getExpenses returns copies that cannot change the store", () => {
  const store = createStore();
  const copy = store.getExpenses();
  copy[0].amount = 999999;
  copy.push({ id: 99, category: "x", amount: 1 });
  assert.equal(getTotalExpenses(store.getExpenses()), 13500);
});

test("addExpense assigns the next id and maps to an existing category", () => {
  const store = createStore();
  const result = store.addExpense({ category: "  Foods ", amount: 250 });
  assert.deepEqual(result, { ok: true, expense: { id: 11, category: "food", amount: 250 } });
});

test("addExpense accepts a new category name", () => {
  const store = createStore();
  const result = store.addExpense({ category: "Rent", amount: 9000 });
  assert.equal(result.ok, true);
  assert.equal(result.expense.category, "rent");
});

test("addExpense rejects non-positive, non-finite and bad inputs without mutating", () => {
  const store = createStore();
  const invalid = [
    { category: "food", amount: 0 },
    { category: "food", amount: -100 },
    { category: "food", amount: Number.NaN },
    { category: "food", amount: Number.POSITIVE_INFINITY },
    { category: "food", amount: "100" },
    { category: "food", amount: 0.001 },
    { category: "", amount: 100 },
    { category: "123", amount: 100 },
  ];
  for (const input of invalid) {
    const result = store.addExpense(input);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.ok(result.error);
    assert.ok(validateNewExpense(input));
  }
  assert.equal(store.getExpenses().length, 10);
});
