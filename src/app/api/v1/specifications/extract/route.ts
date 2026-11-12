import { apiRoute, created, readJson } from "@/lib/api/route";
import { toSpecification } from "@/lib/server/dto";
import { extractAndStore } from "@/lib/server/specifications";

/**
 * POST /api/v1/specifications/extract  { projectId, sourceText, method: "rules" | "ai" }
 * Stores a DRAFT (status NEEDS_REVIEW). Never approves anything.
 */
export const POST = apiRoute({ auth: "edit" }, async ({ req, user }) => {
  const { spec } = await extractAndStore(user!, await readJson(req));
  return created("Draft extracted — needs human review", "SPECIFICATION_EXTRACTED", toSpecification({ ...spec, reviewer: null }));
});
