import { apiRoute, ok } from "@/lib/api/route";
import { db } from "@/lib/db";
import { getAiConfig, getOdooConfig } from "@/lib/env";

/** GET /api/v1/health — public liveness + dependency check. Reports state only, never secrets. */
export const GET = apiRoute({ auth: "public" }, async () => {
  let database: "up" | "down" = "up";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "down";
  }
  const odooMode = getOdooConfig().mode;
  const data = { database, ai: getAiConfig() ? "available" : "unavailable", odoo: odooMode };
  return database === "up"
    ? ok("Service is healthy", "HEALTH_OK", data)
    : { httpStatus: 503, message: "Database is unavailable", code: "HEALTH_DEGRADED", data };
});
