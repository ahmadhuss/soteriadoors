import { apiRoute, ok } from "@/lib/api/route";
import { getOdooStatus } from "@/lib/odoo/client";
import { getOdooConfig } from "@/lib/env";

/** GET /api/v1/odoo/status — Not connected / Live / Connection Error. Sanitised: no URLs, keys or database names. */
export const GET = apiRoute({ auth: "read" }, async () => {
  const status = await getOdooStatus(getOdooConfig());
  const label = status.state === "local" ? "Not connected" : status.state === "live" ? "Live" : "Connection Error";
  return ok("Odoo status retrieved", "ODOO_STATUS_RETRIEVED", {
    mode: label,
    detail: status.state === "local" ? "Odoo is not connected. Quotations are saved in Atome and are not synced." : status.detail,
  });
});
