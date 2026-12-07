import { tool } from "langchain";
import { z } from "zod";
import {
  CURRENCY,
  checkAffordability,
  getBudgetStatus,
  getCategoryExpenses,
  getExpenseBreakdown,
  getTotalExpenses,
} from "./calculations.js";
import { validateNewExpense } from "./store.js";

const MAX_LOG_LENGTH = 240;
const RESET_NOTE = "Stored in server memory only: all added expenses reset when the server restarts.";

const truncate = (text) => (text.length > MAX_LOG_LENGTH ? `${text.slice(0, MAX_LOG_LENGTH)}...` : text);

const loggedTool = (log, run, fields) =>
  tool(async (input, runtime) => {
    try {
      const output = JSON.stringify({ currency: CURRENCY, ...run(input, runtime) });
      log(`[tool] ${fields.name} input=${JSON.stringify(input)} -> ${truncate(output)}`);
      return output;
    } catch (error) {
      log(`[tool] ${fields.name} input=${JSON.stringify(input)} -> failed: ${error.message}`);
      throw error;
    }
  }, fields);

const emptySchema = z.object({});

export const createExpenseTools = ({ store, log = console.log }) => [
  loggedTool(log, () => ({ totalSpent: getTotalExpenses(store.getExpenses()) }), {
    name: "get_total_expenses",
    description: "Returns the total amount spent this month across all categories (INR). Use for any question about overall spending.",
    schema: emptySchema,
  }),

  loggedTool(log, ({ category }) => getCategoryExpenses(store.getExpenses(), category), {
    name: "get_category_expenses",
    description:
      "Returns the total spent in one expense category (INR). Matching ignores case, extra spaces and simple plurals. If the category is not recorded, returns found=false with the list of recorded categories.",
    schema: z.object({
      category: z.string().describe("Expense category named by the user, e.g. food, travel, shopping"),
    }),
  }),

  loggedTool(log, () => getExpenseBreakdown(store.getExpenses()), {
    name: "get_expense_breakdown",
    description:
      "Returns spending grouped by category, sorted highest first, with each category's total, transaction count and share of total, plus the highest category. Use for comparisons, the biggest category and grounding savings suggestions.",
    schema: emptySchema,
  }),

  loggedTool(log, () => getBudgetStatus(store.getExpenses(), store.getMonthlyBudget()), {
    name: "get_budget_status",
    description: "Returns the monthly budget, total spent, remaining balance and percentage of budget used (INR).",
    schema: emptySchema,
  }),

  loggedTool(log, ({ amount }) => checkAffordability(store.getExpenses(), store.getMonthlyBudget(), amount), {
    name: "check_affordability",
    description:
      "Checks whether an additional proposed spend fits in the remaining monthly budget. Returns remaining balance before and after, and by how much the budget would be exceeded. Use for 'can I spend / afford X' questions. Does not record anything.",
    schema: z.object({
      amount: z.number().describe("Proposed additional spend in INR, as a positive number"),
    }),
  }),

  loggedTool(
    log,
    ({ category, amount }, runtime) => {
      const validationError = validateNewExpense({ category, amount });
      if (validationError) return { added: false, error: validationError };
      if (runtime?.context?.confirmAddExpense !== true) {
        return {
          added: false,
          requiresConfirmation: true,
          message:
            'No expense was added. Adding an expense needs explicit user authorization: resend the request with "confirmAddExpense": true in the JSON body.',
        };
      }
      const result = store.addExpense({ category, amount });
      if (!result.ok) return { added: false, error: result.error };
      const expenses = store.getExpenses();
      return {
        added: true,
        expense: result.expense,
        categoryTotal: getCategoryExpenses(expenses, result.expense.category).total,
        budgetStatus: getBudgetStatus(expenses, store.getMonthlyBudget()),
        note: RESET_NOTE,
      };
    },
    {
      name: "add_expense",
      description:
        "Records a new expense in the in-memory data. Only call this when the user explicitly asks to add or record an expense. The server enforces user authorization; if it is missing, nothing is added and the user must confirm.",
      schema: z.object({
        category: z.string().describe("Expense category, e.g. food"),
        amount: z.number().describe("Expense amount in INR, a positive number"),
      }),
    },
  ),
];
