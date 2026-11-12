import { randomBytes } from "node:crypto";
import type { ApiEnvelope, Pagination } from "@/contracts";

export type { Pagination };
export type Envelope<T = unknown> = ApiEnvelope<T>;

/**
 * Standard API Response Envelope (7 mandatory fields + optional `data`).
 *
 *  - Real HTTP status codes (errors are never HTTP 200).
 *  - `data` is omitted when there is no payload — never an empty placeholder object.
 *  - Single record → object · collection → array · paginated → { items, pagination }.
 *  - Validation failures → 422 with data.fields.
 *  - No stack traces / internals in any response.
 */
export const STATUS_NAMES: Record<number, string> = {
  200: "OK",
  201: "CREATED",
  202: "ACCEPTED",
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE_ENTITY",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_SERVER_ERROR",
  502: "BAD_GATEWAY",
  503: "SERVICE_UNAVAILABLE",
};

export function newRequestId(): string {
  return `req_${randomBytes(8).toString("hex")}`;
}

/** Accept a caller-supplied id only if it is short and safe; otherwise generate one. */
export function resolveRequestId(incoming: string | null | undefined): string {
  return incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : newRequestId();
}

export interface EnvelopeInput<T> {
  httpStatus: number;
  message: string;
  code: string;
  requestId: string;
  data?: T;
}

export function buildEnvelope<T>(input: EnvelopeInput<T>): Envelope<T> {
  const env: Envelope<T> = {
    http_status_code: input.httpStatus,
    status_code: input.httpStatus, // equal to the HTTP status
    status: STATUS_NAMES[input.httpStatus] ?? (input.httpStatus >= 500 ? "SERVER_ERROR" : input.httpStatus >= 400 ? "CLIENT_ERROR" : "OK"),
    status_message: input.httpStatus < 400 ? "success" : "error",
    message: input.message,
    code: input.code.toUpperCase(),
    requestId: input.requestId,
  };
  // `data` is omitted when there is nothing to send.
  if (input.data !== undefined && input.data !== null) env.data = input.data;
  return env;
}

export function paginatedData<T>(items: T[], pagination: Pagination): { items: T[]; pagination: Pagination } {
  return { items, pagination };
}
