import { apiRoute, ok } from "@/lib/api/route";
import { db } from "@/lib/db";
import { toQuotation } from "@/lib/server/dto";
import { reconcile } from "@/lib/server/quotations";

/** POST /api/v1/odoo/quotations/:id/reconcile — manual reconciliation of an uncertain Odoo submission. */
export const POST = apiRoute<{ id: string }>({ auth: "edit" }, async ({ user, params }) => {
  const outcome = await reconcile(user!, params.id);
  const full = await db.quotation.findUniqueOrThrow({
    where: { id: params.id },
    include: { lines: true, createdBy: { select: { name: true } } },
  });
  return ok(outcome.message, "QUOTATION_RECONCILED", { quotation: toQuotation(full), duplicate: true });
});
