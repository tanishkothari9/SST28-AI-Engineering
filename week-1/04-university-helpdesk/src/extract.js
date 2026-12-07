import { AIMessage } from "langchain";

const isAIMessage = (message) =>
  AIMessage.isInstance(message) || message?.type === "ai" || message?.role === "assistant";

const textFromContent = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part?.type === "text" && typeof part.text === "string") return part.text;
      return "";
    })
    .join("");
};

export function extractFinalText(result) {
  const messages = Array.isArray(result?.messages) ? result.messages : [];
  const finalMessage = messages.findLast(isAIMessage);
  if (!finalMessage) return "";
  const text = typeof finalMessage.text === "string" ? finalMessage.text : textFromContent(finalMessage.content);
  return text.trim();
}

export const summarizeToolCalls = (result) =>
  (Array.isArray(result?.messages) ? result.messages : [])
    .flatMap((message) => (isAIMessage(message) && Array.isArray(message.tool_calls) ? message.tool_calls : []))
    .map((call) => `${call.name}(${JSON.stringify(call.args)})`);
