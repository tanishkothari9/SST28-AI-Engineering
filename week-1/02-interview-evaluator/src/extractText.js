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

export const extractText = (message) => {
  if (typeof message?.text === "string") return message.text.trim();
  return textFromContent(message?.content).trim();
};
