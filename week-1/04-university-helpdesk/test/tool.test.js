import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOL_NAME, createUniversityInformationTool } from "../src/tools.js";
import { universityInformation } from "../src/data.js";

const makeTool = () => {
  const logs = [];
  return { tool: createUniversityInformationTool({ log: (line) => logs.push(line) }), logs };
};

test("tool metadata: name, description lists topics and once-per-topic guidance", () => {
  const { tool } = makeTool();
  assert.equal(tool.name, "get_university_information");
  assert.equal(tool.name, TOOL_NAME);
  for (const { topic } of universityInformation) assert.match(tool.description, new RegExp(topic));
  assert.match(tool.description, /once for each topic/);
});

test("invoke with a known topic returns a JSON string with the policy and logs the execution", async () => {
  const { tool, logs } = makeTool();
  const output = await tool.invoke({ topic: "Fees" });
  assert.equal(typeof output, "string");
  assert.deepEqual(JSON.parse(output), {
    found: true,
    topic: "fees",
    information: "The semester fee payment deadline is December 5.",
  });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /get_university_information topic="Fees" -> matched "fees"/);
});

test("invoke with an alias resolves to the right topic", async () => {
  const { tool } = makeTool();
  const output = JSON.parse(await tool.invoke({ topic: "end-term exams" }));
  assert.equal(output.topic, "examination");
  assert.match(output.information, /December 15/);
});

test("invoke with an unknown topic returns not-found JSON and logs it", async () => {
  const { tool, logs } = makeTool();
  const output = JSON.parse(await tool.invoke({ topic: "hostel Wi-Fi password" }));
  assert.equal(output.found, false);
  assert.equal(output.availableTopics.length, universityInformation.length);
  assert.match(logs[0], /topic="hostel Wi-Fi password" -> not-found/);
});

test("Zod schema rejects invalid argument types without running the lookup", async () => {
  const { tool, logs } = makeTool();
  await assert.rejects(() => tool.invoke({ topic: 42 }), /did not match expected schema/);
  await assert.rejects(() => tool.invoke({}), /did not match expected schema/);
  await assert.rejects(() => tool.invoke({ topic: "" }), /did not match expected schema/);
  assert.equal(logs.length, 0);
});
