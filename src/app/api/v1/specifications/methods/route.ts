import { apiRoute, ok } from "@/lib/api/route";
import { getExtractionMethods } from "@/lib/server/specifications";

/** GET /api/v1/specifications/methods — which extraction methods are available (never returns keys). */
export const GET = apiRoute({ auth: "read" }, async () =>
  ok("Extraction methods retrieved successfully", "EXTRACTION_METHODS_RETRIEVED", getExtractionMethods()),
);
