# SST28 — AI Engineering (L&D Programme)

Assignments and project implementations for the AI Engineering course, organised week-wise.
Course material: [mrinal1224/L-D_AI-Batch-2028-B](https://github.com/mrinal1224/L-D_AI-Batch-2028-B).

| Week | Topics | Assignments |
| --- | --- | --- |
| [Week 1](week-1/README.md) | Gemini SDK, LangChain, Tavily, custom tools and AI agents | 6 |

## Running an assignment

Each assignment is a standalone Node.js app:

```bash
cd week-1/01-customer-support
npm install
cp .env.example .env   # add your own API keys
npm test
npm start
```

API keys live only in local `.env` files, which are gitignored.
