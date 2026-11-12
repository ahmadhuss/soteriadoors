import { describe, expect, it } from "vitest";
import { resolveAiConfig, resolveOdooConfig } from "@/lib/config";

describe("AI configuration", () => {
  it("is unavailable without a key, and a template placeholder is not a key", () => {
    expect(resolveAiConfig({})).toBeNull();
    expect(resolveAiConfig({ DEEPSEEK_API_KEY: "" })).toBeNull();
    expect(resolveAiConfig({ DEEPSEEK_API_KEY: "DEEP_SEEK_API_KEY" })).toBeNull();
    expect(resolveAiConfig({ DEEPSEEK_API_KEY: "your-deepseek-key" })).toBeNull();
  });

  it("applies the same defaults as the reference service", () => {
    expect(resolveAiConfig({ DEEPSEEK_API_KEY: "sk-real" })).toEqual({
      apiKey: "sk-real",
      baseUrl: "https://api.deepseek.com",
      model: "deepseek-flash",
      fallbackModel: "deepseek-v4-pro",
      primaryTimeoutMs: 15000,
      timeoutMs: 60000,
    });
  });

  it("reads overrides, strips the beta path, maps legacy model names and caps the primary timeout", () => {
    const cfg = resolveAiConfig({
      DEEPSEEK_API_KEY: "sk-real",
      DEEPSEEK_BASE_URL: "https://api.deepseek.com/beta/",
      DEEPSEEK_MODEL: "deepseek-v4-flash",
      DEEPSEEK_FALLBACK_MODEL: "other-model",
      DEEPSEEK_PRIMARY_TIMEOUT_MS: "90000",
      DEEPSEEK_TIMEOUT_MS: "20000",
    })!;
    expect(cfg).toMatchObject({ baseUrl: "https://api.deepseek.com", model: "deepseek-flash", fallbackModel: "other-model", primaryTimeoutMs: 20000, timeoutMs: 20000 });
  });

  it("ignores invalid timeouts", () => {
    expect(resolveAiConfig({ DEEPSEEK_API_KEY: "sk-real", DEEPSEEK_TIMEOUT_MS: "abc", DEEPSEEK_PRIMARY_TIMEOUT_MS: "-5" })).toMatchObject({ timeoutMs: 60000, primaryTimeoutMs: 15000 });
  });
});

describe("Odoo configuration", () => {
  it("is local (quotations saved in Atome only) until Odoo is configured", () => {
    expect(resolveOdooConfig({}).mode).toBe("local");
  });

  it("is live once the base URL and key are set (products are chosen in the app, not in env)", () => {
    const cfg = resolveOdooConfig({ ODOO_BASE_URL: "http://localhost:8069", ODOO_API_KEY: "k", ODOO_DATABASE: "db" });
    expect(cfg).toMatchObject({ mode: "live", baseUrl: "http://localhost:8069", database: "db", productMap: {} });
  });
});
