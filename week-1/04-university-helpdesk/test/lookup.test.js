import { test } from "node:test";
import assert from "node:assert/strict";
import { universityInformation } from "../src/data.js";
import { lookupUniversityInformation, normalizeTopic } from "../src/lookup.js";

const allTopics = universityInformation.map((e) => e.topic);

test("starter data is intact", () => {
  assert.deepEqual(allTopics, ["attendance", "examination", "fees", "library", "assignments", "scholarship"]);
});

test("every topic matches exactly and returns its information verbatim", () => {
  for (const { topic, information } of universityInformation) {
    assert.deepEqual(lookupUniversityInformation(topic), { found: true, topic, information });
  }
});

test("normalizes case, whitespace and punctuation", () => {
  assert.equal(normalizeTopic("  End-Term   EXAMS? "), "end term exams");
  for (const input of ["LIBRARY", "  library  ", "Library.", "\tFees\n", "AtTeNdAnCe"]) {
    assert.equal(lookupUniversityInformation(input).found, true, input);
  }
  assert.equal(lookupUniversityInformation("  LiBrArY ").topic, "library");
});

const aliasCases = {
  exam: "examination",
  exams: "examination",
  "end-term": "examination",
  "End Term Exams": "examination",
  "exam dates": "examination",
  fee: "fees",
  payment: "fees",
  "fee payment deadline": "fees",
  "late submission": "assignments",
  "late submissions penalty": "assignments",
  assignment: "assignments",
  merit: "scholarship",
  cgpa: "scholarship",
  "merit scholarship eligibility": "scholarship",
  "attendance percentage": "attendance",
  "minimum attendance": "attendance",
  "library closing time": "library",
  "library hours": "library",
};

for (const [input, expected] of Object.entries(aliasCases)) {
  test(`alias "${input}" -> ${expected}`, () => {
    const result = lookupUniversityInformation(input);
    assert.equal(result.found, true);
    assert.equal(result.topic, expected);
  });
}

test("unknown topic returns an explicit not-found result with available topics", () => {
  const result = lookupUniversityInformation("hostel wifi password");
  assert.equal(result.found, false);
  assert.equal(result.requestedTopic, "hostel wifi password");
  assert.match(result.message, /no university information/i);
  assert.deepEqual(result.availableTopics, allTopics);
  assert.equal("information" in result, false);
});

test("blank or non-string topics are not-found", () => {
  for (const input of ["", "   ", undefined, null]) {
    const result = lookupUniversityInformation(input);
    assert.equal(result.found, false);
    assert.deepEqual(result.availableTopics, allTopics);
  }
});

test("partial-word matches do not count", () => {
  assert.equal(lookupUniversityInformation("feedback").found, false);
  assert.equal(lookupUniversityInformation("examiner").found, false);
});

test("a topic string naming several topics asks for separate lookups", () => {
  const result = lookupUniversityInformation("exams and fees");
  assert.equal(result.found, false);
  assert.deepEqual(result.candidateTopics, ["examination", "fees"]);
  assert.match(result.message, /separately/);
});

test("lookup reads whatever data it is given", () => {
  const data = [{ topic: "library", information: "The library is open 24 hours." }];
  assert.equal(lookupUniversityInformation("library", data).information, "The library is open 24 hours.");
  assert.deepEqual(lookupUniversityInformation("fees", data).availableTopics, ["library"]);
});
