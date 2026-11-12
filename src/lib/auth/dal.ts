import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "../db";
import { DomainError } from "../errors";
import { assertCanApprove, assertCanConfigure, assertCanEdit, type AppRole } from "./permissions";
import { readSessionUserId } from "./session";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
}

/** Resolves the signed-in user from the DB (role is never trusted from the cookie). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const id = await readSessionUserId();
  if (!id) return null;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true } });
  return user;
});

/** For pages / layouts: redirect to the login screen when signed out. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** For server actions / route handlers: authorise close to the data, throw instead of redirecting. */
export async function requireActor(check?: "edit" | "approve" | "configure"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new DomainError("Your session has expired. Please sign in again.", "unauthenticated");
  if (check === "edit") assertCanEdit(user.role);
  if (check === "approve") assertCanApprove(user.role);
  if (check === "configure") assertCanConfigure(user.role);
  return user;
}
