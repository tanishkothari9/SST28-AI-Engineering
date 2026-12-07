import { starterExpenses, starterMonthlyBudget } from "./data.js";
import { normalizeCategory, resolveCategory, roundInr, validateAmount } from "./calculations.js";

const CATEGORY_PATTERN = /^[a-z][a-z &-]{0,39}$/;

export const validateNewExpense = ({ category, amount }) => {
  const amountError = validateAmount(amount);
  if (amountError) return amountError;
  if (roundInr(amount) <= 0) return "Amount must be at least INR 0.01.";
  if (!CATEGORY_PATTERN.test(normalizeCategory(category))) {
    return "Category must be 1-40 letters (spaces, & and - allowed).";
  }
  return null;
};

export const createStore = ({ expenses = starterExpenses, monthlyBudget = starterMonthlyBudget } = {}) => {
  const items = expenses.map((expense) => ({ ...expense }));

  const addExpense = ({ category, amount }) => {
    const error = validateNewExpense({ category, amount });
    if (error) return { ok: false, error };

    const normalized = normalizeCategory(category);
    const expense = {
      id: items.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1,
      category: resolveCategory(items, normalized) ?? normalized,
      amount: roundInr(amount),
    };
    items.push(expense);
    return { ok: true, expense: { ...expense } };
  };

  return {
    getExpenses: () => items.map((expense) => ({ ...expense })),
    getMonthlyBudget: () => monthlyBudget,
    addExpense,
  };
};
