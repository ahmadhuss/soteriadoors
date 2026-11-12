import type { IntegrationsDto } from "@/contracts";
import { apiRoute, ok } from "@/lib/api/route";
import { isLiveConfigured, getOdooStatus } from "@/lib/odoo/client";
import { getAiConfig, getOdooConfig } from "@/lib/env";

/** GET /api/v1/integrations — AI provider + Odoo state for the Integrations screen. Never returns secrets. */
export const GET = apiRoute({ auth: "read" }, async () => {
  const ai = getAiConfig();
  const odooConfig = getOdooConfig();
  const status = await getOdooStatus(odooConfig);
  const data: IntegrationsDto = {
    ai: { state: ai ? "Configured" : "Not configured", model: ai?.model ?? null, fallbackModel: ai?.fallbackModel ?? null },
    odoo: {
      mode: status.state === "local" ? "Not connected" : status.state === "live" ? "Live" : "Connection Error",
      detail: status.state === "local" ? "Odoo is not connected. Quotations are saved in Atome and are not synced." : status.detail,
      canTest: isLiveConfigured(odooConfig),
    },
  };
  return ok("Integrations retrieved successfully", "INTEGRATIONS_RETRIEVED", data);
});
