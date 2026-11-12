import { apiRoute, ok } from "@/lib/api/route";
import { getDashboard } from "@/lib/server/dashboard";

/** GET /api/v1/dashboard — live counts from the local database. */
export const GET = apiRoute({ auth: "read" }, async () => ok("Dashboard retrieved successfully", "DASHBOARD_RETRIEVED", await getDashboard()));
