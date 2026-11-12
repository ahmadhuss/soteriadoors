/**
 * Shared axios helpers for every file in `src/services`.
 *
 * Each service function follows the same shape:
 *
 * ```ts
 * export async function getThing(id: string) {
 *   try {
 *     return unwrapResponse(await axios.get<ApiEnvelope<Thing>>(endpoint(`/things/${id}`), credentialsConfig));
 *   } catch (error) {
 *     throw normalizeApiError(error, 'Could not load this thing.');
 *   }
 * }
 * ```
 *
 * - `endpoint()` builds the URL for an API path (same-origin `/api/v1`).
 * - `unwrapResponse()` returns the envelope's `data` and rejects envelopes that are not `success`.
 * - `normalizeApiError()` turns any axios failure into an `ApiError` carrying the HTTP status, the
 *   stable `code`, the request id and any field-level validation messages.
 */
import axios, { type AxiosRequestConfig, type AxiosResponse } from "axios";
import type { ApiEnvelope, ValidationFieldsData } from "@/contracts";

/** API origin + version prefix. Same-origin by default; override for a separately hosted API. */
export const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

/** Error thrown by every service function. `status` is 0 when the API could not be reached. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string = "REQUEST_FAILED",
    public fields: Record<string, string[]> = {},
    public requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Sends the httpOnly session cookie with the request. */
export const credentialsConfig: AxiosRequestConfig = { withCredentials: true };

/** Same as `credentialsConfig`, for JSON request bodies. */
export const jsonConfig: AxiosRequestConfig = {
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
};

/** Builds an API URL, e.g. `endpoint('/auth/session')`. */
export function endpoint(path: string, base: string = BASE_URL) {
  return `${base}${path}`;
}

/** Returns the `data` of a successful envelope (undefined when the API omitted it), or throws an `ApiError`. */
export function unwrapResponse<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  const envelope = response.data;
  if (!envelope || envelope.status_message !== "success") {
    throw new ApiError(envelope?.message || "The request failed.", response.status, envelope?.code, {}, envelope?.requestId);
  }
  return envelope.data as T;
}

/**
 * Converts any failure into something the UI can show.
 *
 * - API error responses become an `ApiError` with the backend's message (or `fallbackMessage`).
 * - Requests that never reached the API become an `ApiError` with status 0.
 * - Cancellations and non-axios errors are returned untouched so callers can still detect them.
 */
export function normalizeApiError(error: unknown, fallbackMessage = "The request failed.") {
  if (error instanceof ApiError) return error;
  if (!axios.isAxiosError(error) || axios.isCancel(error)) return error;
  if (error.response) {
    const payload = error.response.data as Partial<ApiEnvelope<Partial<ValidationFieldsData>>> | undefined;
    return new ApiError(
      payload?.message || fallbackMessage,
      error.response.status,
      payload?.code,
      payload?.data?.fields ?? {},
      payload?.requestId,
    );
  }
  return new ApiError("Could not reach the server. Check that the app is running and try again.", 0, "NETWORK_ERROR");
}

/** Message suitable for a toast / inline alert. */
export function errorText(error: unknown, fallback = "Something went wrong. Please try again.") {
  return error instanceof ApiError ? error.message : fallback;
}
