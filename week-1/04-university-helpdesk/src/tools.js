import { tool } from "langchain";
import * as z from "zod";
import { universityInformation } from "./data.js";
import { lookupUniversityInformation } from "./lookup.js";

export const TOOL_NAME = "get_university_information";

const topicList = universityInformation.map((entry) => entry.topic).join(", ");

export const toolDescription = [
  "Look up official university policy information for exactly one topic.",
  `Available topics: ${topicList}.`,
  "Pass one topic per call; for questions about several topics, call this tool once for each topic.",
  "Returns JSON: {found: true, topic, information} on a match, or {found: false, message, availableTopics} when no information exists.",
].join(" ");

export const universityInformationSchema = z.object({
  topic: z
    .string()
    .min(1)
    .max(100)
    .describe(`A single university topic to look up, preferably one of: ${topicList}.`),
});

const formatLog = (topic, result) =>
  result.found
    ? `[tool] ${TOOL_NAME} topic=${JSON.stringify(topic)} -> matched "${result.topic}"`
    : `[tool] ${TOOL_NAME} topic=${JSON.stringify(topic)} -> not-found`;

export const createUniversityInformationTool = ({ log = console.log } = {}) =>
  tool(
    async ({ topic }) => {
      const result = lookupUniversityInformation(topic);
      log(formatLog(topic, result));
      return JSON.stringify(result);
    },
    {
      name: TOOL_NAME,
      description: toolDescription,
      schema: universityInformationSchema,
    }
  );
