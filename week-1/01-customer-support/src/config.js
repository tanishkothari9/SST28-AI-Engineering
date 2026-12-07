const REQUIRED_VARS = ["GEMINI_API_KEY", "GEMINI_MODEL"];
const DEFAULT_PORT = 3000;

export const loadConfig = (env) => {
  const missing = REQUIRED_VARS.filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and fill them in.`);
  }

  const port = env.PORT?.trim() ? Number(env.PORT) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 0 and 65535 (got "${env.PORT}")`);
  }

  return { apiKey: env.GEMINI_API_KEY.trim(), model: env.GEMINI_MODEL.trim(), port };
};
