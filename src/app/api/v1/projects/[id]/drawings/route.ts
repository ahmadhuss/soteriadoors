import { apiRoute, created, httpError, ok } from "@/lib/api/route";
import { toDrawing } from "@/lib/server/dto";
import { listDrawings, uploadRevision } from "@/lib/server/drawings";

/** GET /api/v1/projects/:id/drawings — drawings with their full, immutable revision history. */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) => {
  const drawings = await listDrawings(params.id);
  return ok("Drawings retrieved successfully", "DRAWINGS_RETRIEVED", drawings.map(toDrawing));
});

/**
 * POST /api/v1/projects/:id/drawings  (multipart/form-data)
 * fields: file, drawingId? | title?, doorId?, note?
 * Always creates a NEW revision; existing revisions and files are never overwritten.
 */
export const POST = apiRoute<{ id: string }>({ auth: "edit" }, async ({ req, user, params }) => {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw httpError(400, "Request must be multipart/form-data.", "INVALID_FORM_DATA");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw httpError(422, "Validation failed", "VALIDATION_FAILED", { fields: { file: ["Choose a file to upload"] } });

  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const rev = await uploadRevision(
    user!,
    { projectId: params.id, drawingId: text("drawingId"), title: text("title"), doorId: text("doorId"), note: text("note") },
    file,
  );
  return created(`Revision ${rev.revisionCode} uploaded`, "DRAWING_REVISION_CREATED", {
    id: rev.id,
    revisionCode: rev.revisionCode,
    status: rev.status,
  });
});
