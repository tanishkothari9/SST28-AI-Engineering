const isAiMessage = (message) => message?.type === "ai" || message?.role === "assistant";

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

export const extractFinalText = (result) => {
  const messages = Array.isArray(result?.messages) ? result.messages : [];
  const finalMessage = messages.findLast((message) => isAiMessage(message) && !message.tool_calls?.length);
  if (!finalMessage) return "";
  const text = typeof finalMessage.text === "string" && finalMessage.text.trim()
    ? finalMessage.text
    : textFromContent(finalMessage.content);
  return text.trim();
};
