import { z } from "zod";
import { apiRoute, ok, readJson } from "@/lib/api/route";
import { approveSchedule } from "@/lib/server/specifications";

/** POST /api/v1/specifications/:id/approve  { draft } — explicit Reviewer approval; creates the door schedule. */
export const POST = apiRoute<{ id: string }>({ auth: "approve" }, async ({ req, user, params }) => {
  const { draft } = z.object({ draft: z.unknown() }).parse(await readJson(req));
  const result = await approveSchedule(user!, params.id, draft);
  return ok(`Schedule approved — ${result.doorCount} door line(s) created or updated`, "SPECIFICATION_APPROVED");
});
