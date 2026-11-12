import { apiRoute, ok, readJson } from "@/lib/api/route";
import { getOdooSettings, saveOdooSettings } from "@/lib/server/settings";

/** GET /api/v1/odoo/settings — Odoo behaviour switches. */
export const GET = apiRoute({ auth: "read" }, async () => ok("Odoo settings retrieved successfully", "ODOO_SETTINGS_RETRIEVED", await getOdooSettings()));

/** PUT /api/v1/odoo/settings { createCustomers } — Admin-only. */
export const PUT = apiRoute({ auth: "configure" }, async ({ req, user }) =>
  ok("Odoo settings saved", "ODOO_SETTINGS_SAVED", await saveOdooSettings(user!, await readJson(req))),
);
