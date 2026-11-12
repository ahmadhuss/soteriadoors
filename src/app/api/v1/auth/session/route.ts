import { apiRoute, ok } from "@/lib/api/route";

/** GET /api/v1/auth/session — the signed-in user (401 envelope when signed out). */
export const GET = apiRoute({ auth: "read" }, async ({ user }) =>
  ok("Session is active", "SESSION_ACTIVE", { id: user!.id, name: user!.name, email: user!.email, role: user!.role }),
);
