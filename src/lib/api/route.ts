import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError } from "zod";
import { getSessionUser, type SessionUser } from "../auth/dal";
import { assertCanApprove, assertCanConfigure, assertCanEdit } from "../auth/permissions";
import { DomainError } from "../errors";
import { buildEnvelope, resolveRequestId } from "./envelope";

/** What a handler returns; the wrapper turns it into the standard envelope. */
export interface ApiOutcome<T = unknown> {
  httpStatus: number;
  message: string;
  code: string;
  data?: T;
}

export const ok = <T>(message: string, code: string, data?: T): ApiOutcome<T> => ({ httpStatus: 200, message, code, data });
export const created = <T>(message: string, code: string, data?: T): ApiOutcome<T> => ({ httpStatus: 201, message, code, data });

class ApiHttpError extends Error {
  constructor(
    readonly httpStatus: number,
    message: string,
    readonly code: string,
    readonly data?: unknown,
  ) {
    super(message);
  }
}
export const httpError = (httpStatus: number, message: string, code: string, data?: unknown) =>
  new ApiHttpError(httpStatus, message, code, data);

const DOMAIN_STATUS: Record<string, number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  immutable: 409,
  invalid_transition: 409,
  not_approved: 409,
  already_released: 409,
  not_ready: 409,
  ai_unavailable: 502,
  extraction_failed: 422,
  odoo_unavailable: 502,
};

export interface HandlerContext<P> {
  req: NextRequest;
  requestId: string;
  user: SessionUser | null;
  params: P;
}

interface Options {
  /** `public` skips authentication (e.g. health). Otherwise the minimum permission required. */
  auth?: "public" | "read" | "edit" | "approve" | "configure";
}

function respond(outcome: ApiOutcome, requestId: string): NextResponse {
  const env = buildEnvelope({ ...outcome, requestId });
  return NextResponse.json(env, { status: env.http_status_code, headers: { "X-Request-Id": requestId, "Cache-Control": "no-store" } });
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; cookie auth is SameSite=Lax anyway
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/**
 * Wraps a route handler with: request id, authentication/authorisation, same-origin check for
 * state-changing methods, and uniform error → envelope mapping. Internals are never exposed.
 */
export function apiRoute<P = Record<string, never>>(
  options: Options,
  handler: (ctx: HandlerContext<P>) => Promise<ApiOutcome | Response>,
) {
  return async (req: NextRequest, routeCtx?: { params?: Promise<P> }): Promise<Response> => {
    const requestId = resolveRequestId(req.headers.get("x-request-id"));
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !sameOrigin(req)) {
        throw httpError(403, "Cross-origin requests are not allowed.", "CROSS_ORIGIN_FORBIDDEN");
      }
      let user: SessionUser | null = null;
      const auth = options.auth ?? "read";
      if (auth !== "public") {
        user = await getSessionUser();
        if (!user) throw httpError(401, "Authentication is required.", "UNAUTHENTICATED");
        if (auth === "edit") assertCanEdit(user.role);
        if (auth === "approve") assertCanApprove(user.role);
        if (auth === "configure") assertCanConfigure(user.role);
      }
      const params = (routeCtx?.params ? await routeCtx.params : {}) as P;
      const result = await handler({ req, requestId, user, params });
      if (result instanceof Response) {
        result.headers.set("X-Request-Id", requestId);
        return result;
      }
      return respond(result, requestId);
    } catch (err) {
      return respond(toErrorOutcome(err), requestId);
    }
  };
}

function toErrorOutcome(err: unknown): ApiOutcome {
  if (err instanceof ApiHttpError) return { httpStatus: err.httpStatus, message: err.message, code: err.code, data: err.data };
  if (err instanceof ZodError) {
    return {
      httpStatus: 422,
      message: "Validation failed",
      code: "VALIDATION_FAILED",
      data: { fields: z.flattenError(err).fieldErrors },
    };
  }
  if (err instanceof DomainError) {
    return { httpStatus: DOMAIN_STATUS[err.code] ?? 422, message: err.message, code: err.code.toUpperCase() };
  }
  // Unknown error: log server-side only, never return details to the client.
  console.error("[api] unhandled error", err instanceof Error ? err.name : "unknown");
  return { httpStatus: 500, message: "An unexpected error occurred.", code: "INTERNAL_ERROR" };
}

/** Parses a JSON request body; malformed JSON → 400. */
export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw httpError(400, "Request body must be valid JSON.", "INVALID_JSON");
  }
}
