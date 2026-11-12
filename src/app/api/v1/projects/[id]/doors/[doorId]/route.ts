import { apiRoute, ok, readJson } from "@/lib/api/route";
import { removeDoor, saveDoor } from "@/lib/server/doors";

type P = { id: string; doorId: string };

/** PUT /api/v1/projects/:id/doors/:doorId — replace door fields + hardware; resets approval to Draft. */
export const PUT = apiRoute<P>({ auth: "edit" }, async ({ req, user, params }) => {
  const body = (await readJson(req)) as Record<string, unknown>;
  await saveDoor(user!, { ...body, id: params.doorId, projectId: params.id });
  return ok("Door updated — it needs re-review", "DOOR_UPDATED");
});

/** DELETE /api/v1/projects/:id/doors/:doorId */
export const DELETE = apiRoute<P>({ auth: "edit" }, async ({ user, params }) => {
  await removeDoor(user!, params.id, params.doorId);
  return ok("Door removed", "DOOR_REMOVED");
});
