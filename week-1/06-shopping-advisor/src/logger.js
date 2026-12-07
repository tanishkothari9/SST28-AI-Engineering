export const logToolCall = (name, input) => {
  console.log(`[tool] ${name} called with ${JSON.stringify(input)}`);
};
