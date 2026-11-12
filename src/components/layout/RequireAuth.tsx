import { requireUser } from "@/lib/auth/dal";

/** Server-side session gate (defence in depth behind proxy.ts). Renders nothing; redirects when signed out. */
export async function RequireAuth() {
  await requireUser();
  return null;
}
