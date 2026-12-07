export const CURRENCY = "INR";

export const roundInr = (value) => Math.round(value * 100) / 100;

export const normalizeCategory = (value) =>
  String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const singularize = (word) => {
  if (word.length > 3 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 1 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
};

export const listCategories = (expenses) => [...new Set(expenses.map((expense) => expense.category))];

export const resolveCategory = (expenses, input) => {
  const key = singularize(normalizeCategory(input));
  if (!key) return null;
  return listCategories(expenses).find((category) => singularize(normalizeCategory(category)) === key) ?? null;
};

export const getTotalExpenses = (expenses) =>
  roundInr(expenses.reduce((sum, expense) => sum + expense.amount, 0));

export const getCategoryExpenses = (expenses, input) => {
  const category = resolveCategory(expenses, input);
  if (!category) {
    return {
      found: false,
      requestedCategory: String(input ?? "").trim(),
      message: "No expenses are recorded under this category.",
      recordedCategories: listCategories(expenses),
    };
  }
  const matches = expenses.filter((expense) => expense.category === category);
  return {
    found: true,
    category,
    total: getTotalExpenses(matches),
    transactionCount: matches.length,
  };
};

export const getExpenseBreakdown = (expenses) => {
  const total = getTotalExpenses(expenses);
  const grouped = expenses.reduce((groups, { category, amount }) => {
    const current = groups.get(category) ?? { total: 0, transactionCount: 0 };
    groups.set(category, { total: current.total + amount, transactionCount: current.transactionCount + 1 });
    return groups;
  }, new Map());

  const categories = [...grouped.entries()]
    .map(([category, { total: categoryTotal, transactionCount }]) => ({
      category,
      total: roundInr(categoryTotal),
      transactionCount,
      sharePercent: total > 0 ? Math.round((categoryTotal / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));

  const highestCategory = categories.length
    ? { category: categories[0].category, total: categories[0].total }
    : null;

  return { total, categories, highestCategory };
};

export const getBudgetStatus = (expenses, budget) => {
  const totalSpent = getTotalExpenses(expenses);
  const remaining = roundInr(budget - totalSpent);
  return {
    budget,
    totalSpent,
    remaining,
    percentUsed: budget > 0 ? Math.round((totalSpent / budget) * 1000) / 10 : null,
    overBudget: remaining < 0,
  };
};

export const validateAmount = (amount) => {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "Amount must be a finite number.";
  if (amount <= 0) return "Amount must be greater than zero.";
  return null;
};

export const checkAffordability = (expenses, budget, amount) => {
  const error = validateAmount(amount);
  if (error) return { error };
  const { remaining } = getBudgetStatus(expenses, budget);
  const remainingAfter = roundInr(remaining - amount);
  return {
    proposedAmount: amount,
    budget,
    remainingBefore: remaining,
    remainingAfter,
    withinBudget: remainingAfter >= 0,
    exceedsBudgetBy: remainingAfter < 0 ? roundInr(-remainingAfter) : 0,
  };
};
