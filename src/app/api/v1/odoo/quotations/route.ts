import { z } from "zod";
import { apiRoute, created, httpError, ok, readJson } from "@/lib/api/route";
import { db } from "@/lib/db";
import { toQuotation } from "@/lib/server/dto";
import { buildQuotationPreview, listQuotations, submitQuotation } from "@/lib/server/quotations";

const bodySchema = z.object({ projectId: z.string().min(1) });
const fullInclude = { lines: true, createdBy: { select: { name: true } } } as const;

/** GET /api/v1/odoo/quotations?projectId= — local quotation records with their sync state. */
export const GET = apiRoute({ auth: "read" }, async ({ req }) => {
  const { projectId } = bodySchema.parse({ projectId: req.nextUrl.searchParams.get("projectId") ?? "" });
  const items = await listQuotations(projectId);
  return ok("Quotations retrieved successfully", "QUOTATIONS_RETRIEVED", items.map(toQuotation));
});

/**
 * POST /api/v1/odoo/quotations { projectId } — creates a DRAFT quotation: a local record when Odoo is not
 * connected (not synced, no Odoo id) or a draft sale.order in live mode. Idempotent: identical content
 * never creates a duplicate. The sale order is never confirmed.
 */
export const POST = apiRoute({ auth: "edit" }, async ({ req, user }) => {
  const { projectId } = bodySchema.parse(await readJson(req));
  if (!(await buildQuotationPreview(projectId))) throw httpError(404, "Project not found", "PROJECT_NOT_FOUND");

  const outcome = await submitQuotation(user!, projectId);
  const full = await db.quotation.findUniqueOrThrow({ where: { id: outcome.quotation.id }, include: fullInclude });
  const data = { quotation: toQuotation(full), duplicate: outcome.duplicate };
  if (outcome.duplicate) return { httpStatus: 200, message: outcome.message, code: "QUOTATION_ALREADY_EXISTS", data };
  // The local record exists, but Odoo did not accept it: report that honestly instead of "created".
  if (outcome.quotation.syncState === "FAILED") throw httpError(502, outcome.message, "ODOO_REQUEST_FAILED");
  if (outcome.quotation.syncState === "NEEDS_RECONCILIATION") return { httpStatus: 202, message: outcome.message, code: "ODOO_RECONCILIATION_REQUIRED", data };
  const code = outcome.quotation.mode === "LOCAL" ? "LOCAL_QUOTATION_CREATED" : "ODOO_DRAFT_QUOTATION_CREATED";
  return created(outcome.message, code, data);
});
