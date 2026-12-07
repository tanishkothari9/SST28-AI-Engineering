import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeToolCallingModel, ToolMessage } from "langchain";
import { createHelpdeskAgent } from "../src/agent.js";
import { createUniversityInformationTool } from "../src/tools.js";
import { extractFinalText } from "../src/extract.js";
import { SYSTEM_PROMPT } from "../src/prompt.js";

test("system prompt lists topics and rules but does not paste the policies", () => {
  for (const topic of ["attendance", "examination", "fees", "library", "assignments", "scholarship"]) {
    assert.match(SYSTEM_PROMPT, new RegExp(topic));
  }
  assert.match(SYSTEM_PROMPT, /get_university_information/);
  assert.match(SYSTEM_PROMPT, /not available/);
  assert.match(SYSTEM_PROMPT, /guaranteed/);
  assert.doesNotMatch(SYSTEM_PROMPT, /December 5|December 15|10% per day/);
});

test("real createAgent executes the registered tool once per requested topic (no network)", async () => {
  const logs = [];
  const tool = createUniversityInformationTool({ log: (line) => logs.push(line) });
  const model = new FakeToolCallingModel({
    toolCalls: [
      [
        { name: "get_university_information", args: { topic: "examination" }, id: "call_1" },
        { name: "get_university_information", args: { topic: "fees" }, id: "call_2" },
      ],
      [],
    ],
  });
  const agent = createHelpdeskAgent({ model, tools: [tool] });

  const result = await agent.invoke({ messages: [{ role: "user", content: "When are exams and fees due?" }] });

  assert.deepEqual(logs.sort(), [
    '[tool] get_university_information topic="examination" -> matched "examination"',
    '[tool] get_university_information topic="fees" -> matched "fees"',
  ]);
  const toolOutputs = result.messages.filter((m) => ToolMessage.isInstance(m)).map((m) => JSON.parse(m.content));
  assert.deepEqual(toolOutputs.map((o) => o.information).sort(), [
    "End-term examinations begin on December 15.",
    "The semester fee payment deadline is December 5.",
  ]);
  assert.equal(result.messages.at(-1).type, "ai");
  assert.ok(extractFinalText(result).length > 0);
});
