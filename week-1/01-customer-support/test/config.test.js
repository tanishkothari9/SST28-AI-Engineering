import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("returns trimmed values and parses PORT", () => {
    const config = loadConfig({ GEMINI_API_KEY: " k ", GEMINI_MODEL: "m", PORT: "4000" });
    assert.deepEqual(config, { apiKey: "k", model: "m", port: 4000 });
  });

  it("defaults PORT to 3000", () => {
    assert.equal(loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m" }).port, 3000);
  });

  it("fails fast listing every missing variable", () => {
    assert.throws(() => loadConfig({}), /GEMINI_API_KEY, GEMINI_MODEL/);
    assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "  " }), /GEMINI_MODEL/);
  });

  it("rejects an invalid PORT", () => {
    assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m", PORT: "abc" }), /PORT/);
  });

  it("never includes the API key in error messages", () => {
    try {
      loadConfig({ GEMINI_API_KEY: "super-secret", PORT: "x" });
      assert.fail("expected throw");
    } catch (err) {
      assert.doesNotMatch(err.message, /super-secret/);
    }
  });
});
