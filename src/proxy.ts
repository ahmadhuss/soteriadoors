import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

/**
 * Optimistic auth gate only (cookie signature + expiry). Real authorisation is enforced
 * server-side in every page, action and route handler via the data-access layer.
 * /api routes authenticate themselves and answer with the JSON error envelope.
 */
export async function proxy(request: NextRequest) {
  const token = request.cookies.get("dm_session")?.value;
  let valid = false;
  const secret = process.env.AUTH_SECRET;
  if (token && secret) {
    try {
      await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
      valid = true;
    } catch {
      valid = false;
    }
  }

  // /login is never redirected away from here: a signed cookie can outlive its user, so the login
  // page itself checks the real session (via the API) before forwarding to the dashboard.
  const isLogin = request.nextUrl.pathname === "/login";
  if (!valid && !isLogin) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|ico|webp)$).*)"],
};
