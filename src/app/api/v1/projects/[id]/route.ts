import { apiRoute, httpError, ok, readJson } from "@/lib/api/route";
import { getProjectDetail } from "@/lib/server/dashboard";
import { updateProject } from "@/lib/server/projects";

/** GET /api/v1/projects/:id — single project record with workflow summary. */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) => {
  const project = await getProjectDetail(params.id);
  if (!project) throw httpError(404, "Project not found", "PROJECT_NOT_FOUND");
  return ok("Project retrieved successfully", "PROJECT_RETRIEVED", project);
});

/** PATCH /api/v1/projects/:id — update project details/status (full form payload). */
export const PATCH = apiRoute<{ id: string }>({ auth: "edit" }, async ({ req, user, params }) => {
  await updateProject(user!, params.id, await readJson(req));
  return ok("Project updated successfully", "PROJECT_UPDATED", await getProjectDetail(params.id));
});
