import { apiRoute, ok } from "@/lib/api/route";
import { toSpecification } from "@/lib/server/dto";
import { getLatestSpecification } from "@/lib/server/specifications";

/** GET /api/v1/projects/:id/specifications/latest — latest draft, or no `data` when none exists yet. */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) => {
  const spec = await getLatestSpecification(params.id);
  return spec
    ? ok("Specification retrieved successfully", "SPECIFICATION_RETRIEVED", toSpecification(spec))
    : ok("No specification has been extracted yet", "SPECIFICATION_NONE");
});
