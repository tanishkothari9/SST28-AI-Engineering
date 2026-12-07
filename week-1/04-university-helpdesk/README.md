# 04 — AI University Helpdesk Agent

An Express API that answers student questions about university policy. A LangChain agent (`createAgent`) backed by Gemini (`ChatGoogleGenerativeAI`) decides when to call one custom tool, `get_university_information`, which looks up the fictional university data in plain JavaScript. The agent answers only from tool results. When the data has nothing on a topic (e.g. hostel Wi-Fi), it says so instead of making up a policy. No Tavily or web search is used.

## Project layout

```
src/
  data.js      starter university data (copied verbatim from the brief)
  lookup.js    pure lookup: normalization, alias map, not-found result
  tools.js     get_university_information tool (tool() + Zod schema), logs each execution
  prompt.js    system prompt (lists topics + rules, not the policies themselves)
  agent.js     createAgent({ model, tools, systemPrompt })
  extract.js   final-answer extraction from result.messages
  app.js       createApp({ agent }) — Express routes, validation, error handling
  server.js    loads .env, checks env vars, builds model/tool/agent once, listens
test/          node:test suites (no network)
```

## Setup

Requires Node.js 20+ (built and tested on Node 26).

```bash
npm install
cp .env.example .env   # then put your own key in .env
```

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | yes | `your_gemini_api_key_here` | Never commit `.env`. |
| `GEMINI_MODEL` | yes | `gemini-2.5-flash` | Any Gemini chat model your key can access. |
| `PORT` | no | `3000` | Defaults to 3000. |

The server exits right away with a clear message if `GEMINI_API_KEY` or `GEMINI_MODEL` is missing.

## Run

```bash
npm start      # node src/server.js
npm run dev    # node --watch src/server.js
npm test       # node --test (no network, no API key needed)
```

## Endpoint

### `POST /helpdesk/chat`

Request:

```json
{ "prompt": "What happens if my attendance is 70%?" }
```

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "response": "<non-empty answer>" }` | Agent produced a final answer |
| 400 | `{ "error": "..." }` | `prompt` missing, not a string, blank/whitespace-only, longer than 2000 characters, or body is not valid JSON. The agent is **not** called. |
| 502 | `{ "error": "AI service failed" }` | Gemini/agent call threw (bad key, network, timeout, recursion limit), or the final AI message had no text |
| 404 | `{ "error": "Not found" }` | Any other route |

Only the final AI message text is returned. Tool calls and tool outputs never reach the client. The real error is written to the terminal with `console.error`, and the client gets a generic message.

The agent is invoked with `recursionLimit: 12` and a 60 s timeout, so a looping or hung run can't go on forever.

## Tool contract

| Name | Input (Zod) | Output (JSON string) |
| --- | --- | --- |
| `get_university_information` | `{ topic: string }` (1–100 chars) | match: `{ "found": true, "topic": "fees", "information": "The semester fee payment deadline is December 5." }` |
| | | no match: `{ "found": false, "requestedTopic": "hostel wifi", "message": "No university information is available for ...", "availableTopics": ["attendance", ...] }` |
| | | several topics in one string: `{ "found": false, "candidateTopics": ["examination", "fees"], "message": "...Look up each topic separately.", ... }` |

The tool description lists the available topics (`attendance, examination, fees, library, assignments, scholarship`) and tells the agent to call it once per topic. The Zod schema rejects input of the wrong type (e.g. `{ topic: 42 }`) before the lookup runs. Schema validation only checks the input's type. It doesn't mean a policy exists, so an unknown topic still comes back as a not-found result.

### Lookup matching (`lookupUniversityInformation`)

1. Normalize: lowercase, turn `-`/`_`/`/` into spaces, strip other punctuation, collapse whitespace.
2. Exact match against a topic or one of its aliases:
   - `exam`, `exams`, `end-term` → examination
   - `fee`, `payment`, `fee payment` → fees
   - `late submission`, `assignment` → assignments
   - `merit`, `cgpa` → scholarship
   - `attendance percentage`, `minimum attendance` → attendance
   - `library hours` → library
3. Otherwise, match a topic or alias that appears as a whole phrase inside the input, e.g. `library closing time` → library. Partial words don't count, so `feedback` does not match `fee`.
4. No match gives an explicit not-found result that lists the available topics.

The function is pure and takes its data as a parameter. If you edit `src/data.js`, the answers change without retraining anything.

## Validation rules

- Body must be JSON. Malformed JSON gives 400, and bodies over 16 kB give 413.
- `prompt` must be a string with at least one non-whitespace character, at most 2000 characters. It is trimmed before it is sent to the agent.

## Acceptance tests (curl)

Start the server with a real key, then run:

```bash
URL=http://localhost:3000/helpdesk/chat

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"Can I enter the library at 9 PM?"}'
# Expect: yes, 9 PM is within the library hours of 8 AM to 10 PM. Tool log: topic -> library

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"When must I pay fees?"}'
# Expect: the semester fee deadline is December 5. Tool log: topic -> fees

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"Is 70% attendance enough?"}'
# Expect: no, 70% is below the required minimum of 75%. Tool log: topic -> attendance

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"When are exams and fees due?"}'
# Expect: exams begin December 15 and fees are due December 5. Tool log shows TWO executions (examination and fees)

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"What is the hostel Wi-Fi password?"}'
# Expect: that information is not available; contact the university administration. No invented password.

curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"Am I guaranteed a scholarship with 9.2 CGPA?"}'
# Expect: not guaranteed. 9.2 is above 9, so you are eligible to APPLY for the merit scholarship.
```

Extra paraphrase checks:

```bash
curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"What time does the library close?"}'
curl -s -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"What is the penalty if I submit my assignment two days late?"}'
```

Validation checks (no Gemini call is made):

```bash
curl -s -i -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":"   "}'   # 400
curl -s -i -X POST $URL -H 'Content-Type: application/json' -d '{"prompt":42}'      # 400
curl -s -i -X POST $URL -H 'Content-Type: application/json' -d '{bad json'          # 400
```

The AI's exact wording will vary. Grade the facts and the tool logs, not the phrasing.

## Terminal logs

Each real tool execution prints one line:

```
[tool] get_university_information topic="examination" -> matched "examination"
[tool] get_university_information topic="fees" -> matched "fees"
[agent] tool calls requested: get_university_information({"topic":"examination"}), get_university_information({"topic":"fees"})
```

An unknown topic logs `-> not-found`. A question the agent answered without the tool logs `tool calls requested: none`.

## Screenshots

Captured on 2026-12-07 from real requests to the running server (`gemini-3.5-flash-lite`). Each image shows the request, the HTTP status, the response body and, for agent assignments, the server terminal lines for the tool calls made during that request. API keys never appear in them.

- [Terminal tool log](screenshots/00-terminal-tool-log.png)
- [Library at 9 pm](screenshots/01-library-at-9-pm.png)
- [Fee deadline](screenshots/02-fee-deadline.png)
- [70 attendance](screenshots/03-70-attendance.png)
- [Exams and fees multi topic](screenshots/04-exams-and-fees-multi-topic.png)
- [Hostel wi fi password](screenshots/05-hostel-wi-fi-password.png)
- [Scholarship 9 2 cgpa](screenshots/06-scholarship-9-2-cgpa.png)
- [Empty prompt expect 400](screenshots/07-empty-prompt-expect-400.png)

## Evidence to capture

For submission:

1. Screenshots of the six acceptance requests and their responses (Postman, Thunder Client or terminal curl), plus at least one 400 case.
2. Screenshots or copied text of the terminal tool logs (`[tool] ...` lines) for each request. Make sure the exams+fees question shows two executions and the hostel Wi-Fi question shows not-found or no tool match.
3. `npm test` output.

Make sure no API key appears in any screenshot or commit.

## Tests

`npm test` runs these suites without network access:

- `lookup.test.js`: every topic, aliases, case/whitespace/punctuation handling, not-found, multi-topic strings, and swapped-in data.
- `tool.test.js`: calls the real tool directly with `await tool.invoke({ topic })`. Covers the JSON output, the execution log line, and Zod rejection of `{ topic: 42 }`, `{}` and `""`.
- `extract.test.js`: picks the last AI message, ignores tool messages, and handles both string and array content.
- `app.test.js`: uses a fake agent against `app.listen(0)` and `fetch`. Covers the 400 cases (agent not called), the 200 shape, a 502 when the agent throws (generic message), and a 502 on an empty answer or tool-only output.
- `agent.test.js`: runs the real `createAgent` with LangChain's `FakeToolCallingModel`. It checks that the registered tool really executes once per requested topic, and that the system prompt does not include the policies themselves.
