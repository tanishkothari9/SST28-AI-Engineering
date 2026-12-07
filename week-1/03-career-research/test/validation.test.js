import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ROADMAP_WEEKS, validateCareerRequest } from "../src/validation.js";

const valid = {
  targetRole: "Backend Developer",
  currentSkills: ["JavaScript", "Node.js"],
  experienceLevel: "Fresher",
  location: "India",
};

test("accepts a valid profile, trims values and defaults to a 4-week roadmap", () => {
  const result = validateCareerRequest({ ...valid, targetRole: "  Backend Developer  ", currentSkills: [" SQL "] });
  assert.equal(result.ok, true);
  assert.equal(result.value.targetRole, "Backend Developer");
  assert.deepEqual(result.value.currentSkills, ["SQL"]);
  assert.equal(result.value.roadmapWeeks, DEFAULT_ROADMAP_WEEKS);
});

test("accepts an empty skills array", () => {
  assert.equal(validateCareerRequest({ ...valid, currentSkills: [] }).ok, true);
});

test("accepts weeksAvailable within 1-52", () => {
  assert.equal(validateCareerRequest({ ...valid, weeksAvailable: 1 }).value.roadmapWeeks, 1);
  assert.equal(validateCareerRequest({ ...valid, weeksAvailable: 52 }).value.roadmapWeeks, 52);
});

const invalidCases = [
  ["body is not an object", null, /JSON object/],
  ["body is an array", [], /JSON object/],
  ["targetRole missing", { ...valid, targetRole: undefined }, /targetRole/],
  ["targetRole blank", { ...valid, targetRole: "   " }, /targetRole/],
  ["targetRole not a string", { ...valid, targetRole: 42 }, /targetRole/],
  ["targetRole too long", { ...valid, targetRole: "x".repeat(121) }, /targetRole must be at most/],
  ["experienceLevel missing", { ...valid, experienceLevel: undefined }, /experienceLevel/],
  ["location blank", { ...valid, location: "" }, /location/],
  ["currentSkills missing", { ...valid, currentSkills: undefined }, /currentSkills is required/],
  ["currentSkills is a string", { ...valid, currentSkills: "React" }, /currentSkills is required/],
  ["currentSkills has a number", { ...valid, currentSkills: ["React", 5] }, /only non-empty strings/],
  ["currentSkills has a blank", { ...valid, currentSkills: ["React", " "] }, /only non-empty strings/],
  ["currentSkills too many", { ...valid, currentSkills: Array.from({ length: 51 }, (_, i) => `s${i}`) }, /at most 50/],
  ["weeksAvailable zero", { ...valid, weeksAvailable: 0 }, /weeksAvailable/],
  ["weeksAvailable fractional", { ...valid, weeksAvailable: 2.5 }, /weeksAvailable/],
  ["weeksAvailable too large", { ...valid, weeksAvailable: 53 }, /weeksAvailable/],
  ["weeksAvailable string", { ...valid, weeksAvailable: "6" }, /weeksAvailable/],
  ["weeksAvailable null", { ...valid, weeksAvailable: null }, /weeksAvailable/],
];

for (const [name, body, pattern] of invalidCases) {
  test(`rejects when ${name}`, () => {
    const result = validateCareerRequest(body);
    assert.equal(result.ok, false);
    assert.match(result.error, pattern);
  });
}
