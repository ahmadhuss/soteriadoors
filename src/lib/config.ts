import type { AiConfig } from "./extraction/ai-provider";
import type { OdooConfig } from "./odoo/types";

/** Pure configuration parsing (no process access), so it can be unit tested. See env.ts for the runtime wrappers. */

type Env = Record<string, string | undefined>;

const DEFAULT_AI_BASE_URL = "https://api.deepseek.com";
const DEFAULT_AI_MODEL = "deepseek-flash";
const DEFAULT_AI_FALLBACK_MODEL = "deepseek-v4-pro";
const DEFAULT_AI_TIMEOUT_MS = 60_000;
const DEFAULT_AI_PRIMARY_TIMEOUT_MS = 15_000;

/** Old model names that map onto the current one. */
const LEGACY_MODEL_ALIASES: Record<string, string> = { "deepseek-v4-flash": "deepseek-flash" };

/** A template value copied from .env.example must not count as a real key. */
const PLACEHOLDER_KEY = /^(deep_?seek_api_key|your[-_ a-z]*|change[-_ ]?me|x{3,}|\.{3})$/i;

function positiveNumber(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** AI extraction is available whenever an AI API key is configured. Rule-based extraction is always available. */
export function resolveAiConfig(env: Env): AiConfig | null {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey || PLACEHOLDER_KEY.test(apiKey)) return null;

  const timeoutMs = positiveNumber(env.DEEPSEEK_TIMEOUT_MS, DEFAULT_AI_TIMEOUT_MS);
  const configuredModel = env.DEEPSEEK_MODEL?.trim() || DEFAULT_AI_MODEL;
  return {
    apiKey,
    // Standard chat completions + tool calls only: keep off the beta endpoint.
    baseUrl: (env.DEEPSEEK_BASE_URL?.trim() || DEFAULT_AI_BASE_URL).replace(/\/+$/, "").replace(/\/beta$/, ""),
    model: LEGACY_MODEL_ALIASES[configuredModel] ?? configuredModel,
    fallbackModel: env.DEEPSEEK_FALLBACK_MODEL?.trim() || DEFAULT_AI_FALLBACK_MODEL,
    primaryTimeoutMs: Math.min(positiveNumber(env.DEEPSEEK_PRIMARY_TIMEOUT_MS, DEFAULT_AI_PRIMARY_TIMEOUT_MS), timeoutMs),
    timeoutMs,
  };
}

/** Odoo is "live" as soon as it is configured (base URL / API key); otherwise quotations stay local. */
export function resolveOdooConfig(env: Env): OdooConfig {
  const baseUrl = env.ODOO_BASE_URL?.trim() ?? "";
  const apiKey = env.ODOO_API_KEY?.trim() ?? "";
  return {
    mode: baseUrl || apiKey ? "live" : "local",
    baseUrl,
    database: env.ODOO_DATABASE?.trim() ?? "",
    apiKey,
    productMap: {}, // filled from the products chosen on the Integrations page when a quotation is created
    allowCreateCustomer: false, // set from the Integrations page when a quotation is created
  };
}
