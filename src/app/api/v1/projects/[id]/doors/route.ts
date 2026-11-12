import { apiRoute, created, ok, readJson } from "@/lib/api/route";
import { toDoor } from "@/lib/server/dto";
import { listDoors, saveDoor } from "@/lib/server/doors";

/** GET /api/v1/projects/:id/doors — non-paginated collection (array). */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) => {
  const doors = await listDoors(params.id);
  return ok("Doors retrieved successfully", "DOORS_RETRIEVED", doors.map(toDoor));
});

/** POST /api/v1/projects/:id/doors — add a door (always starts as a draft). */
export const POST = apiRoute<{ id: string }>({ auth: "edit" }, async ({ req, user, params }) => {
  const body = (await readJson(req)) as Record<string, unknown>;
  const { id } = await saveDoor(user!, { ...body, id: undefined, projectId: params.id });
  return created("Door added as a draft", "DOOR_CREATED", { id });
});
