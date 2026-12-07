import { createApp } from "../src/app.js";

export const createFakeAi = (generate) => {
  const calls = [];
  return {
    calls,
    models: {
      generateContent: async (params) => {
        calls.push(params);
        return generate(params);
      },
    },
  };
};

export const startServer = async (ai, model = "test-model") => {
  const app = createApp({ ai, model });
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, (err) => (err ? reject(err) : resolve(s)));
  });
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

export const postReply = (url, body, { raw = false } = {}) =>
  fetch(`${url}/support/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? body : JSON.stringify(body),
  });
