import { apiRoute, httpError, ok } from "@/lib/api/route";
import { canApprove } from "@/lib/auth/permissions";
import { decideRevision, releaseRevision, submitRevision } from "@/lib/server/drawings";
import { DomainError } from "@/lib/errors";

/**
 * POST /api/v1/drawings/revisions/:id/{submit|approve|reject|release}
 * submit = any editor · approve/reject/release = Reviewer only (checked server-side).
 * `release` only marks the revision "Released for Manufacturing"; nothing is sent to Odoo.
 */
export const POST = apiRoute<{ id: string; action: string }>({ auth: "edit" }, async ({ user, params }) => {
  const actor = user!;
  switch (params.action) {
    case "submit":
      await submitRevision(actor, params.id);
      return ok("Revision submitted for review", "REVISION_SUBMITTED");
    case "approve":
    case "reject": {
      if (!canApprove(actor.role)) throw new DomainError("Only a Reviewer can approve, reject or release.", "forbidden");
      const approve = params.action === "approve";
      await decideRevision(actor, params.id, approve ? "APPROVED" : "REJECTED");
      return ok(approve ? "Revision approved" : "Revision rejected", approve ? "REVISION_APPROVED" : "REVISION_REJECTED");
    }
    case "release":
      await releaseRevision(actor, params.id);
      return ok("Revision released for manufacturing (no Odoo action was taken)", "REVISION_RELEASED");
    default:
      throw httpError(404, "Unknown revision action", "ACTION_NOT_FOUND");
  }
});
