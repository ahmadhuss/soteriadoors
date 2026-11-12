import { DomainError } from "../errors";

/**
 * Role model (enforced server-side in every action/route — never by hidden buttons alone):
 *   ADMIN    — edit data and configure integrations.
 *   REVIEWER — edit data and review/approve (specifications, doors, drawings, release).
 */
export type AppRole = "ADMIN" | "REVIEWER";

export const canEdit = (role: AppRole) => role === "ADMIN" || role === "REVIEWER";
export const canApprove = (role: AppRole) => role === "REVIEWER";
export const canConfigure = (role: AppRole) => role === "ADMIN";

export function assertCanApprove(role: AppRole): void {
  if (!canApprove(role)) {
    throw new DomainError("Only a Reviewer can approve, reject or release. Sign in as a Reviewer to continue.", "forbidden");
  }
}

export function assertCanEdit(role: AppRole): void {
  if (!canEdit(role)) throw new DomainError("You do not have permission to edit this data.", "forbidden");
}

export function assertCanConfigure(role: AppRole): void {
  if (!canConfigure(role)) {
    throw new DomainError("Only an Admin can run integration checks. Sign in as an Admin to continue.", "forbidden");
  }
}
