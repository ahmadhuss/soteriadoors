import { apiRoute, ok, readJson } from "@/lib/api/route";
import { getCostingData, saveCosting } from "@/lib/server/costing";

/** GET /api/v1/projects/:id/costing — editable preliminary BOM lines + labor/markup (decimal strings). */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) =>
  ok("Costing retrieved successfully", "COSTING_RETRIEVED", await getCostingData(params.id)),
);

/** PUT /api/v1/projects/:id/costing — replace BOM lines and the cost estimate. Totals are never trusted from the client. */
export const PUT = apiRoute<{ id: string }>({ auth: "edit" }, async ({ req, user, params }) => {
  await saveCosting(user!, params.id, await readJson(req));
  return ok("Preliminary BOM and cost estimate saved", "COSTING_SAVED");
});
