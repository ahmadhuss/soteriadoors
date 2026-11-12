import { z } from "zod";
import { paginatedData } from "@/lib/api/envelope";
import { apiRoute, created, ok, readJson } from "@/lib/api/route";
import { PROJECT_STATUS_ORDER } from "@/lib/domain";
import { toProjectSummary } from "@/lib/server/dto";
import { getProjectDetail } from "@/lib/server/dashboard";
import { createProject, listProjects } from "@/lib/server/projects";
import type { ProjectStatus } from "@/generated/prisma/enums";

const querySchema = z.object({
  q: z.string().max(100).optional(),
  status: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(PROJECT_STATUS_ORDER as [ProjectStatus, ...ProjectStatus[]]).optional(),
  ),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(60).optional(),
});

/** GET /api/v1/projects?q=&status=&limit=&cursor= — cursor-paginated list. */
export const GET = apiRoute({ auth: "read" }, async ({ req }) => {
  const query = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const page = await listProjects(query);
  return ok(
    "Projects retrieved successfully",
    "PROJECTS_RETRIEVED",
    paginatedData(page.items.map(toProjectSummary), { nextCursor: page.nextCursor, hasMore: page.hasMore }),
  );
});

/** POST /api/v1/projects — create a project. */
export const POST = apiRoute({ auth: "edit" }, async ({ req, user }) => {
  const project = await createProject(user!, await readJson(req));
  return created("Project created successfully", "PROJECT_CREATED", await getProjectDetail(project.id));
});
