import { apiRoute, ok } from "@/lib/api/route";
import { destroySession } from "@/lib/auth/session";

/** POST /api/v1/auth/logout — clears the session cookie. */
export const POST = apiRoute({ auth: "public" }, async () => {
  await destroySession();
  return ok("Signed out", "LOGOUT_SUCCESS");
});
