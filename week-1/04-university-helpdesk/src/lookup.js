import { universityInformation } from "./data.js";

export const topicAliases = {
  attendance: ["attendance percentage", "attendance requirement", "minimum attendance", "attendance policy"],
  examination: ["exam", "exams", "examinations", "end term", "end term exam", "end term exams", "end term examinations", "final exams", "finals"],
  fees: ["fee", "payment", "fee payment", "fee deadline", "semester fee", "semester fees", "tuition", "tuition fee", "tuition fees"],
  library: ["library hours", "library timings", "library timing"],
  assignments: ["assignment", "late submission", "late submissions", "submission", "submissions", "late penalty"],
  scholarship: ["scholarships", "merit", "merit scholarship", "cgpa", "gpa"],
};

export const normalizeTopic = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9%\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const buildPhraseIndex = (data) =>
  data.map(({ topic }) => {
    const key = normalizeTopic(topic);
    const phrases = [key, ...(topicAliases[key] ?? []).map(normalizeTopic)];
    return { topic, phrases };
  });

const containsPhrase = (text, phrase) => ` ${text} `.includes(` ${phrase} `);

export function lookupUniversityInformation(topic, data = universityInformation) {
  const availableTopics = data.map((entry) => entry.topic);
  const normalized = normalizeTopic(topic);
  const index = buildPhraseIndex(data);

  const notFound = (message, extra = {}) => ({
    found: false,
    requestedTopic: typeof topic === "string" ? topic : String(topic ?? ""),
    message,
    availableTopics,
    ...extra,
  });

  if (!normalized) {
    return notFound("No topic was provided.");
  }

  const exact = index.find(({ phrases }) => phrases.includes(normalized));
  const matchedTopics = exact
    ? [exact.topic]
    : index.filter(({ phrases }) => phrases.some((p) => containsPhrase(normalized, p))).map((e) => e.topic);

  if (matchedTopics.length === 1) {
    const entry = data.find((e) => e.topic === matchedTopics[0]);
    return { found: true, topic: entry.topic, information: entry.information };
  }

  if (matchedTopics.length > 1) {
    return notFound("The topic mentions more than one university topic. Look up each topic separately.", {
      candidateTopics: matchedTopics,
    });
  }

  return notFound(`No university information is available for "${normalized}".`);
}
