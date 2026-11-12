import { apiRoute, httpError, ok } from "@/lib/api/route";
import { buildQuotationPreview } from "@/lib/server/quotations";

/** GET /api/v1/projects/:id/quotation-preview — review screen data, recomputed from the database. */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ params }) => {
  const preview = await buildQuotationPreview(params.id);
  if (!preview) throw httpError(404, "Project not found", "PROJECT_NOT_FOUND");
  return ok("Quotation preview retrieved", "QUOTATION_PREVIEW_RETRIEVED", {
    projectId: preview.projectId,
    projectReference: preview.projectReference,
    customerName: preview.customerName,
    mode: preview.mode,
    lines: preview.lines.map((l) => ({
      doorId: l.doorId,
      reference: l.reference,
      description: l.description,
      qty: l.qty,
      unitPrice: l.unitPrice,
      lineTotal: l.lineTotal,
    })),
    subtotal: preview.subtotal,
    issues: preview.issues,
    excluded: preview.excluded,
  });
});
