import { test } from "node:test";
import assert from "node:assert/strict";
import { starterExpenses, starterMonthlyBudget } from "../src/data.js";
import {
  checkAffordability,
  getBudgetStatus,
  getCategoryExpenses,
  getExpenseBreakdown,
  getTotalExpenses,
  listCategories,
  normalizeCategory,
  resolveCategory,
  validateAmount,
} from "../src/calculations.js";

const expenses = starterExpenses;
const budget = starterMonthlyBudget;

test("starter data matches the brief", () => {
  assert.equal(expenses.length, 10);
  assert.equal(budget, 20000);
  assert.deepEqual(expenses[0], { id: 1, category: "food", amount: 450 });
  assert.deepEqual(expenses[9], { id: 10, category: "entertainment", amount: 700 });
});

test("total expenses is INR 13,500", () => {
  assert.equal(getTotalExpenses(expenses), 13500);
});

test("category totals match the reference table", () => {
  const reference = { food: 2200, travel: 1800, shopping: 5500, entertainment: 2200, utilities: 1800 };
  for (const [category, total] of Object.entries(reference)) {
    const result = getCategoryExpenses(expenses, category);
    assert.equal(result.found, true, category);
    assert.equal(result.category, category);
    assert.equal(result.total, total, category);
  }
  assert.equal(getCategoryExpenses(expenses, "food").transactionCount, 3);
});

test("category lookup normalizes case, whitespace and simple plurals", () => {
  assert.equal(normalizeCategory("  Food   Items "), "food items");
  for (const input of ["FOOD", "  food ", "Foods", "Travels", "utility", "Utilities", "Entertainments", "SHOPPING"]) {
    assert.ok(resolveCategory(expenses, input), input);
  }
  assert.equal(resolveCategory(expenses, "utility"), "utilities");
  assert.equal(getCategoryExpenses(expenses, " Foods ").total, 2200);
  assert.equal(resolveCategory(expenses, ""), null);
  assert.equal(resolveCategory(expenses, "s"), null);
});

test("unknown category returns not-found with the recorded categories", () => {
  const result = getCategoryExpenses(expenses, "rent");
  assert.equal(result.found, false);
  assert.equal(result.requestedCategory, "rent");
  assert.equal(result.total, undefined);
  assert.deepEqual(result.recordedCategories, ["food", "travel", "shopping", "entertainment", "utilities"]);
});

test("breakdown groups by amount, sorted highest first, with shopping highest", () => {
  const breakdown = getExpenseBreakdown(expenses);
  assert.equal(breakdown.total, 13500);
  assert.deepEqual(breakdown.highestCategory, { category: "shopping", total: 5500 });
  assert.deepEqual(
    breakdown.categories.map(({ category, total }) => [category, total]),
    [["shopping", 5500], ["entertainment", 2200], ["food", 2200], ["travel", 1800], ["utilities", 1800]],
  );
  const shopping = breakdown.categories[0];
  assert.equal(shopping.transactionCount, 2);
  assert.equal(shopping.sharePercent, 40.7);
  const summed = breakdown.categories.reduce((sum, item) => sum + item.total, 0);
  assert.equal(summed, breakdown.total);
});

test("budget status: budget 20,000, spent 13,500, remaining 6,500", () => {
  assert.deepEqual(getBudgetStatus(expenses, budget), {
    budget: 20000,
    totalSpent: 13500,
    remaining: 6500,
    percentUsed: 67.5,
    overBudget: false,
  });
});

test("spending another INR 8,000 exceeds the budget by INR 1,500", () => {
  assert.deepEqual(checkAffordability(expenses, budget, 8000), {
    proposedAmount: 8000,
    budget: 20000,
    remainingBefore: 6500,
    remainingAfter: -1500,
    withinBudget: false,
    exceedsBudgetBy: 1500,
  });
});

test("affordability within budget and at the exact boundary", () => {
  const small = checkAffordability(expenses, budget, 2000);
  assert.equal(small.withinBudget, true);
  assert.equal(small.remainingAfter, 4500);
  assert.equal(small.exceedsBudgetBy, 0);
  const exact = checkAffordability(expenses, budget, 6500);
  assert.equal(exact.withinBudget, true);
  assert.equal(exact.remainingAfter, 0);
});

test("affordability rejects invalid amounts", () => {
  for (const amount of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, "8000", undefined]) {
    assert.ok(checkAffordability(expenses, budget, amount).error, String(amount));
  }
  assert.equal(validateAmount(1), null);
});

test("budget already exceeded is reported as negative remaining", () => {
  const over = [...expenses, { id: 11, category: "travel", amount: 7000 }];
  const status = getBudgetStatus(over, budget);
  assert.equal(status.totalSpent, 20500);
  assert.equal(status.remaining, -500);
  assert.equal(status.overBudget, true);
  assert.equal(checkAffordability(over, budget, 100).exceedsBudgetBy, 600);
});

test("empty data gives zero totals and no highest category", () => {
  assert.equal(getTotalExpenses([]), 0);
  assert.deepEqual(getExpenseBreakdown([]), { total: 0, categories: [], highestCategory: null });
  assert.deepEqual(listCategories([]), []);
  assert.equal(getCategoryExpenses([], "food").found, false);
  assert.equal(getBudgetStatus([], budget).remaining, 20000);
});

test("decimal amounts are summed without floating point drift", () => {
  assert.equal(getTotalExpenses([{ id: 1, category: "food", amount: 0.1 }, { id: 2, category: "food", amount: 0.2 }]), 0.3);
});

test("calculations do not mutate the starter data", () => {
  const snapshot = JSON.stringify(expenses);
  getExpenseBreakdown(expenses);
  getCategoryExpenses(expenses, "food");
  checkAffordability(expenses, budget, 100);
  assert.equal(JSON.stringify(expenses), snapshot);
  assert.ok(Object.isFrozen(expenses));
});
