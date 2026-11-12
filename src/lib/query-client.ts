"use client";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api-response";

let browserClient: QueryClient | undefined;

function redirectIfSignedOut(error: unknown) {
  if (typeof window !== "undefined" && error instanceof ApiError && error.status === 401 && window.location.pathname !== "/login") {
    // Full navigation on purpose: it also clears all client state after the session ended.
    window.location.replace("/login");
  }
}

export function getQueryClient() {
  const create = () =>
    new QueryClient({
      queryCache: new QueryCache({ onError: redirectIfSignedOut }),
      defaultOptions: {
        queries: {
          staleTime: 15_000,
          refetchOnWindowFocus: true,
          // Don't retry auth/validation/not-found failures; retry transient ones once.
          retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
        },
      },
    });
  if (typeof window === "undefined") return create();
  return (browserClient ??= create());
}
