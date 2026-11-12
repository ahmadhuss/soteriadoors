import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiRoute, httpError, ok, readJson } from "@/lib/api/route";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  password: z.string().min(1, "Password is required").max(200),
});

// Throwaway hash so a missing account takes as long as a wrong password (no user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

// Minimal in-memory throttle: 8 failures per email+IP per 10 minutes (single-instance deployments only).
const failures = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 8;

/** POST /api/v1/auth/login — sets the httpOnly session cookie. */
export const POST = apiRoute({ auth: "public" }, async ({ req }) => {
  const { email, password } = schema.parse(await readJson(req));
  const key = `${email}|${req.headers.get("x-forwarded-for") ?? "local"}`;
  const now = Date.now();
  const entry = failures.get(key);
  if (entry && now - entry.first < WINDOW_MS && entry.count >= MAX_FAILURES) {
    throw httpError(429, "Too many failed sign-in attempts. Try again in a few minutes.", "TOO_MANY_ATTEMPTS");
  }

  const user = await db.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
    failures.set(key, entry && now - entry.first < WINDOW_MS ? { count: entry.count + 1, first: entry.first } : { count: 1, first: now });
    throw httpError(401, "Incorrect email or password.", "INVALID_CREDENTIALS");
  }
  failures.delete(key);
  await createSession(user.id);
  return ok("Signed in successfully", "LOGIN_SUCCESS", { id: user.id, name: user.name, email: user.email, role: user.role });
});
