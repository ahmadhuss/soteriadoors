import { z } from "zod";

/**
 * Validated structured schema for an extracted specification draft.
 * Model output is untrusted: it is always parsed through this schema (with
 * length caps) before it is stored or shown. Extraction never approves anything.
 */

const text = (max: number) => z.string().trim().max(max);

export const extractedHardwareSchema = z.object({
  category: z.enum(["HINGE", "LOCKSET", "HANDLE", "CLOSER", "SEAL", "OTHER"]),
  description: text(200),
  quantityPerDoor: z.number().int().min(0).max(99).nullable(),
  /** "required" = spec says it is needed; "unconfirmed" = to be confirmed / not specified. */
  status: z.enum(["required", "unconfirmed"]),
});

export const extractedDoorSchema = z.object({
  reference: text(40).min(1),
  category: z.enum(["FIRE_RATED", "SMOKE_RATED", "STANDARD", "OTHER"]),
  quantity: z.number().int().min(1).max(10_000).nullable(),
  heightMm: z.number().int().min(300).max(6000).nullable(),
  widthMm: z.number().int().min(300).max(4000).nullable(),
  fireRating: text(120).nullable(),
  frameMaterial: text(200).nullable(),
  hardwareNotes: text(500),
  hardware: z.array(extractedHardwareSchema).max(20),
  /** Human-readable list of fields that are missing or unclear for this door. */
  missingFields: z.array(text(200)).max(30),
});

export const extractedDraftSchema = z.object({
  doors: z.array(extractedDoorSchema).max(200),
  ambiguities: z.array(text(300)).max(50),
});

export type ExtractedHardware = z.infer<typeof extractedHardwareSchema>;
export type ExtractedDoor = z.infer<typeof extractedDoorSchema>;
export type ExtractedDraft = z.infer<typeof extractedDraftSchema>;

export const MAX_SPEC_TEXT_LENGTH = 20_000;

export interface ExtractionResult {
  mode: "RULE_BASED" | "LIVE_AI";
  /** Human-readable provenance label shown in the UI. */
  label: string;
  /** The AI model that produced the draft; null for rule-based extraction. */
  model: string | null;
  draft: ExtractedDraft;
}
