# Week 1 — AI Engineering assignment solutions

Briefs: [assignments/week-1](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/tree/master/assignments/week-1) in the course repository. Each folder is a standalone Express app with its own README, `.env.example`, offline test suite and `screenshots/` of real requests.

| # | Folder | Endpoint | Stack | Env needed | Tests |
| --- | --- | --- | --- | --- | ---: |
| 01 | [01-customer-support](01-customer-support/) | `POST /support/reply` | `@google/genai` SDK | Gemini | 38 |
| 02 | [02-interview-evaluator](02-interview-evaluator/) | `POST /interview/evaluate` | LangChain `llm.invoke()` | Gemini | 36 |
| 03 | [03-career-research](03-career-research/) | `POST /career/analyze` | `createAgent` + Tavily | Gemini, Tavily | 59 |
| 04 | [04-university-helpdesk](04-university-helpdesk/) | `POST /helpdesk/chat` | `createAgent` + 1 custom tool | Gemini | 46 |
| 05 | [05-expense-assistant](05-expense-assistant/) | `POST /expenses/chat` | `createAgent` + 6 custom tools | Gemini | 56 |
| 06 | [06-shopping-advisor](06-shopping-advisor/) | `POST /shopping/chat` | `createAgent` + 4 custom tools + Tavily | Gemini, Tavily | 42 |

## Run any assignment

```bash
cd 0X-name
npm install
cp .env.example .env   # fill in GEMINI_API_KEY, GEMINI_MODEL (and TAVILY_API_KEY for 03/06)
npm test               # offline, no API calls
npm start
```

Then use the curl examples in that folder's README. For agent assignments, keep the terminal visible: every tool execution is logged as `[tool] ...` — screenshot it for the submission.

## Bonuses implemented

- 02: optional `referenceAnswer`
- 03: optional `weeksAvailable` (1–52)
- 05: `add_expense`, only with `"confirmAddExpense": true` in the request body (in-memory, resets on restart); plus `check_affordability` so "can I spend X more?" is computed in JavaScript
- 06: `calculate_total` for combined price vs budget
