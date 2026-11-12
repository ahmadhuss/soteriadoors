import { apiRoute, ok } from "@/lib/api/route";
import { approveDoor } from "@/lib/server/doors";

/** POST /api/v1/projects/:id/doors/:doorId/approve — Reviewer-only. */
export const POST = apiRoute<{ id: string; doorId: string }>({ auth: "approve" }, async ({ user, params }) => {
  await approveDoor(user!, params.id, params.doorId);
  return ok("Door approved", "DOOR_APPROVED");
});
