import { aiExtract, ExtractionError, type AiConfig } from "./ai-provider";
import { ruleBasedExtract, RULE_BASED_LABEL } from "./rule-extractor";
import { extractedDraftSchema, MAX_SPEC_TEXT_LENGTH, type ExtractionResult } from "./schema";

export { RULE_BASED_LABEL } from "./rule-extractor";
export { ExtractionError } from "./ai-provider";
export type { AiConfig } from "./ai-provider";
export type { ExtractionResult, ExtractedDraft, ExtractedDoor, ExtractedHardware } from "./schema";

export type ExtractionMethod = "rules" | "ai";

/**
 * Extract requirements from specification text with the chosen method.
 * - "rules": deterministic, offline, no AI model (never pretends a model was called).
 * - "ai":    AI provider with function calling, schema-validated; throws ExtractionError if unavailable.
 * Either way the result is a draft that needs human review; this never approves anything.
 */
export async function extractRequirements(input: {
  text: string;
  method: ExtractionMethod;
  aiConfig: AiConfig | null;
  fetchImpl?: typeof fetch;
}): Promise<ExtractionResult> {
  const text = input.text.trim().slice(0, MAX_SPEC_TEXT_LENGTH);

  if (input.method === "rules") {
    return { mode: "RULE_BASED", label: RULE_BASED_LABEL, model: null, draft: extractedDraftSchema.parse(ruleBasedExtract(text)) };
  }

  if (!input.aiConfig) {
    throw new ExtractionError("AI extraction is not configured. Use rule-based extraction, or add an AI API key to the server environment.", "unavailable");
  }
  const { draft, model } = await aiExtract(text, input.aiConfig, input.fetchImpl);
  return { mode: "LIVE_AI", label: `AI-assisted extraction (${model}) — unverified draft`, model, draft };
}
