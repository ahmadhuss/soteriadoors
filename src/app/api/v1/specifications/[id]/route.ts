import { z } from "zod";
import { apiRoute, ok, readJson } from "@/lib/api/route";
import { saveDraft } from "@/lib/server/specifications";

/** PATCH /api/v1/specifications/:id  { draft } — save the edited draft (still needs human review). */
export const PATCH = apiRoute<{ id: string }>({ auth: "edit" }, async ({ req, user, params }) => {
  const { draft } = z.object({ draft: z.unknown() }).parse(await readJson(req));
  await saveDraft(user!, params.id, draft);
  return ok("Draft saved — still needs human review", "SPECIFICATION_DRAFT_SAVED");
});
