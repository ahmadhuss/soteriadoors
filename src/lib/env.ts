import "server-only";
import { resolveAiConfig, resolveOdooConfig } from "./config";
import type { AiConfig } from "./extraction/ai-provider";
import type { OdooConfig } from "./odoo/types";

/** Server-side configuration readers. Secrets are never exposed to client code. */

export const getAiConfig = (): AiConfig | null => resolveAiConfig(process.env);

export const getOdooConfig = (): OdooConfig => resolveOdooConfig(process.env);

export function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 characters (see .env.example).");
  }
  return new TextEncoder().encode(secret);
}

export function getStorageDir(): string {
  return process.env.STORAGE_DIR?.trim() || "./storage";
}
