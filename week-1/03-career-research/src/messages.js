export const contentToText = (content) => {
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

const isFinalAiMessage = (message) => message?.type === "ai";

export const extractFinalText = (messages) => {
  if (!Array.isArray(messages)) return "";
  const last = messages.findLast(isFinalAiMessage);
  if (!last) return "";
  if (Array.isArray(last.tool_calls) && last.tool_calls.length > 0) return "";
  const text = typeof last.text === "string" ? last.text : contentToText(last.content);
  return text.trim();
};
