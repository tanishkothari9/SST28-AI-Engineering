# Assignment 05: AI Smart Expense Assistant

An Express API backed by a LangChain agent (`createAgent` + Gemini via `ChatGoogleGenerativeAI`). It answers natural-language questions about one simulated month of expenses, works out the remaining budget and gives budgeting suggestions based on the actual numbers.

The model only interprets questions and writes the answers. Totals, category amounts, the breakdown, the remaining budget and affordability checks are all calculated by pure JavaScript functions (`src/calculations.js`), which the agent reaches through custom tools with Zod schemas.

## Setup

Requires Node.js 20+ (built with Node 26) and npm.

```bash
npm install
cp .env.example .env   # then set GEMINI_API_KEY
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | yes | Google Gemini API key |
| `GEMINI_MODEL` | yes | Gemini model id, e.g. `gemini-2.5-flash` |
| `PORT` | no | HTTP port (default `3000`) |

If `GEMINI_API_KEY` or `GEMINI_MODEL` is missing, the server exits at startup. `.env` is gitignored, so never commit real keys.

## Run

```bash
npm start      # node src/server.js
npm run dev    # node --watch src/server.js
npm test       # node --test (no network, no API key needed)
```

## Endpoint

### `POST /expenses/chat`

Request body (JSON):

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `prompt` | string | yes | Must not be blank, max 2000 characters |
| `confirmAddExpense` | boolean | no | Authorizes `add_expense` for **this request only** (bonus feature) |

Responses:

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "response": "<final answer text>" }` | Agent produced a non-empty final answer |
| 400 | `{ "error": "<reason>" }` | Missing, blank, non-string or too-long `prompt`; non-boolean `confirmAddExpense`; malformed JSON or a body that is not a JSON object. The agent is never called. |
| 502 | `{ "error": "AI service failed" }` | The model or agent call failed, or the run produced no final text |

The response contains only the text of the final AI message. Raw tool calls, tool results and message history are never returned. The real error is logged to the server console with `console.error`, and the client gets a generic message.

## Tools

All tools are registered with a single agent: `createAgent({ model, tools, systemPrompt })`.

| Tool | Input (Zod) | Output (JSON string, INR) |
| --- | --- | --- |
| `get_total_expenses` | `{}` | `{ totalSpent }` |
| `get_category_expenses` | `{ category: string }` | `{ found: true, category, total, transactionCount }`, or `{ found: false, requestedCategory, message, recordedCategories }` |
| `get_expense_breakdown` | `{}` | `{ total, categories: [{ category, total, transactionCount, sharePercent }], highestCategory }`, sorted highest first |
| `get_budget_status` | `{}` | `{ budget, totalSpent, remaining, percentUsed, overBudget }` |
| `check_affordability` (**addition**) | `{ amount: number }` | `{ proposedAmount, remainingBefore, remainingAfter, withinBudget, exceedsBudgetBy }` |
| `add_expense` (**bonus**) | `{ category: string, amount: number }` | `{ added, expense, categoryTotal, budgetStatus, note }`, or a refusal or validation error |

Notes:
- **`check_affordability` is an extra tool beyond the four required ones.** The brief requires "Can I spend another INR 8,000?" to come out as "exceeds by INR 1,500", and that subtraction must not be done by the LLM. The tool does the arithmetic in JavaScript: 6,500 − 8,000 = −1,500.
- Category lookup ignores case and extra whitespace and handles simple plurals (`Food`, ` foods `, `utility` and `Utilities` all match). Unknown categories such as `rent` return an explicit not-found result with the list of recorded categories. They never return a made-up zero.
- Ties in the breakdown are ordered alphabetically, so the output is deterministic. Read-only tools work on copies and never modify the data.
- **Every tool execution is logged to the terminal** with its name, input and a truncated result, for example:
  ```
  [tool] get_category_expenses input={"category":"rent"} -> {"currency":"INR","found":false,"requestedCategory":"rent",...}
  ```

### Reference values (verified in `test/calculations.test.js`)

| Category | Amount (INR) |
| --- | ---: |
| Shopping | 5,500 |
| Entertainment | 2,200 |
| Food | 2,200 |
| Travel | 1,800 |
| Utilities | 1,800 |
| **Total** | **13,500** |
| **Budget** | **20,000** |
| **Remaining** | **6,500** |

## Acceptance prompts

Start the server (`npm start`), then run each command. The wording of the answers will vary, but the figures must match.

```bash
# 1. Total: INR 13,500 (get_total_expenses)
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"How much have I spent?"}'

# 2. Food: INR 2,200 (get_category_expenses {"category":"food"})
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"How much did I spend on food?"}'

# 3. Highest category: Shopping, INR 5,500 (get_expense_breakdown)
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"Which category is highest?"}'

# 4. Remaining budget: INR 6,500 of INR 20,000 (get_budget_status)
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"How much budget remains?"}'

# 5. Exceeds the budget by INR 1,500 (check_affordability {"amount":8000})
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"Can I spend another INR 8,000?"}'

# 6. Suggestions grounded in the breakdown, e.g. shopping (INR 5,500, ~40.7%) first (get_expense_breakdown, get_budget_status)
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"How can I reduce expenses?"}'

# 7. No recorded "rent" category; lists food, travel, shopping, entertainment, utilities
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"How much did I spend on rent?"}'

# Combined question (multiple tool calls): Shopping INR 5,500 and INR 6,500 remaining
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"Where am I spending the most money and how much budget is left?"}'
```

Validation examples (all return 400 without calling the model):

```bash
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' -d '{}'
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' -d '{"prompt":"   "}'
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' -d '{"prompt":"hi","confirmAddExpense":"yes"}'
```

## Bonus: `add_expense` with explicit authorization

`add_expense` writes to the in-memory expense store, so the application enforces authorization in code, not only in the prompt:

1. The tool first validates the input. The amount must be a positive, finite number of at least INR 0.01, and the category must be 1 to 40 letters. Invalid input is rejected even when confirmed.
2. The tool then checks the `confirmAddExpense` flag from the **request body**. The route passes it to the agent per invocation as LangGraph runtime context: `agent.invoke(input, { context: { confirmAddExpense } })`. The tool reads it from `runtime.context`. The flag is not a tool argument, so the model cannot set it, and there is no shared global flag, so concurrent requests cannot affect each other.
3. Without the flag, nothing is written. The tool returns `added: false` with a message telling the user to resend the request with `"confirmAddExpense": true`.

```bash
# Refused: nothing is added; the answer asks you to confirm
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"Add an expense of INR 500 for food"}'

# Authorized: food becomes INR 2,700, total INR 14,000, remaining INR 6,000
curl -s -X POST http://localhost:3000/expenses/chat -H 'Content-Type: application/json' \
  -d '{"prompt":"Add an expense of INR 500 for food","confirmAddExpense":true}'
```

**Changes reset on restart.** The store is created once per server process (`createStore()` in `src/store.js`) and lives only in memory. Every added expense is lost when the server restarts, and the tool result says so too. Tests call `createStore()` for a fresh copy of the reference data each time.

## Project layout

```
src/
  data.js          starter expenses and monthly budget (verbatim from the brief)
  calculations.js  pure, deterministic business functions (totals, breakdown, budget, affordability)
  store.js         createStore() in-memory store and add-expense validation
  tools.js         tool() definitions with Zod schemas and terminal logging
  prompt.js        system prompt
  extract.js       final AI text extraction (string or array content)
  app.js           createApp({ agent }): Express app, validation, error handling
  server.js        env checks, model + tools + agent wiring, listen
test/              node:test suites (calculations, store, tools, extraction, HTTP)
```

## Tests

`npm test` runs entirely offline, with no API key:
- **Calculations:** every reference value, highest category, 8,000 → exceeds by 1,500, case/plural normalization, unknown category, empty data, budget already exceeded, invalid amounts, no mutation of the starter data.
- **Tools:** each real tool object is called with `await tool.invoke(...)`. Tests cover the log format, Zod rejection, and `add_expense` refusing without confirmation, rejecting non-positive amounts and updating totals when confirmed. Two tests run the real `createAgent` with LangChain's `FakeToolCallingModel`. One proves that per-request context reaches the tool when requests run concurrently; the other covers multi-tool calls.
- **HTTP:** `fetch` against `app.listen(0)` with a fake agent covers the 400 cases (agent not called), 200 response shape, 502 on throw and on empty or tool-only results, and the JSON 404.

## Screenshots

Captured on 2026-12-07 from real requests to the running server (`gemini-3.5-flash-lite`). Each image shows the request, the HTTP status, the response body and, for agent assignments, the server terminal lines for the tool calls made during that request. API keys never appear in them.

- [Terminal tool log](screenshots/00-terminal-tool-log.png)
- [Total spent 13 500](screenshots/01-total-spent-13-500.png)
- [Food 2 200](screenshots/02-food-2-200.png)
- [Highest category shopping](screenshots/03-highest-category-shopping.png)
- [Budget remaining 6 500](screenshots/04-budget-remaining-6-500.png)
- [Another 8 000 exceeds by 1 500](screenshots/05-another-8-000-exceeds-by-1-500.png)
- [Reduce expenses](screenshots/06-reduce-expenses.png)
- [Rent no category](screenshots/07-rent-no-category.png)
- [Combined question](screenshots/08-combined-question.png)
- [Bonus add expense without confirm](screenshots/09-bonus-add-expense-without-confirm.png)
- [Bonus add expense with confirm](screenshots/10-bonus-add-expense-with-confirm.png)

## Evidence to capture for submission

- Screenshots of each acceptance request and its JSON response (curl or Postman), with no API keys visible.
- The **terminal output** for those requests showing the `[tool] ...` log lines. These prove the tools actually ran, including multiple calls for the combined question and `check_affordability` for the INR 8,000 question.
- A refused and a confirmed `add_expense` request (bonus), plus a restart showing the data reset.

## Limitations

- Single simulated month and a single user. Data is in memory only, with no database or persistent memory.
- Suggestions are the model's discretionary advice and are based on tool data. The prompt tells the model to keep verified figures separate from advice.
- A confirmed request authorizes `add_expense` calls only within that one request.
