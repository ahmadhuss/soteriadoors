import { apiRoute, ok } from "@/lib/api/route";
import { OdooClient, isLiveConfigured } from "@/lib/odoo/client";
import { getOdooConfig } from "@/lib/env";

/** POST /api/v1/odoo/test-connection — Admin-only; uses server-side credentials; sanitised result. */
export const POST = apiRoute({ auth: "configure" }, async () => {
  const config = getOdooConfig();
  if (!isLiveConfigured(config)) {
    return ok("Odoo is not connected or not fully configured", "ODOO_NOT_CONFIGURED", {
      ok: false,
      message: "Odoo is not connected. Set ODOO_BASE_URL and ODOO_API_KEY in the server environment to test a live connection.",
    });
  }
  const result = await new OdooClient(config).testConnection();
  return result.ok
    ? ok("Odoo connection test succeeded", "ODOO_CONNECTION_OK", { ok: true, message: "Connected to Odoo and read access works." })
    : ok("Odoo connection test failed", "ODOO_CONNECTION_FAILED", { ok: false, message: result.error.message });
});
