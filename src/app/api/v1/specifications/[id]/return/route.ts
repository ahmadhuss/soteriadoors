import { z } from "zod";
import { apiRoute, ok, readJson } from "@/lib/api/route";
import { returnForChanges } from "@/lib/server/specifications";

/** POST /api/v1/specifications/:id/return  { note } — Reviewer returns the draft for changes. */
export const POST = apiRoute<{ id: string }>({ auth: "approve" }, async ({ req, user, params }) => {
  const { note } = z.object({ note: z.string().max(1000) }).parse(await readJson(req));
  await returnForChanges(user!, params.id, note);
  return ok("Draft returned for changes", "SPECIFICATION_RETURNED");
});
