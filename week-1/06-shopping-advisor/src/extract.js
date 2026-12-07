const isAiMessage = (message) =>
  message?.type === "ai" || message?._getType?.() === "ai" || message?.role === "assistant";

export const contentToText = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      return part?.type === "text" && typeof part.text === "string" ? part.text : "";
    })
    .join("");
};

export const extractFinalText = (result) => {
  const messages = Array.isArray(result?.messages) ? result.messages : [];
  const finalMessage = messages.findLast(isAiMessage);
  if (!finalMessage) return "";
  const text = typeof finalMessage.text === "string" ? finalMessage.text : contentToText(finalMessage.content);
  return text.trim();
};
