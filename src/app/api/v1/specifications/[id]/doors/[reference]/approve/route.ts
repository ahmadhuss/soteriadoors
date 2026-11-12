import { z } from "zod";
import { apiRoute, ok, readJson } from "@/lib/api/route";
import { approveSingleDoor } from "@/lib/server/specifications";

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * POST /api/v1/specifications/:id/doors/:reference/approve  { draft }
 * Reviewer approves ONE door of the draft; the others stay pending.
 */
export const POST = apiRoute<{ id: string; reference: string }>({ auth: "approve" }, async ({ req, user, params }) => {
  const { draft } = z.object({ draft: z.unknown() }).parse(await readJson(req));
  const reference = decode(params.reference);
  const result = await approveSingleDoor(user!, params.id, reference, draft);
  return ok(
    result.complete ? `Door ${reference} approved — the whole schedule is approved` : `Door ${reference} approved (${result.approved} of ${result.total})`,
    "SPECIFICATION_DOOR_APPROVED",
    result,
  );
});
