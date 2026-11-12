/** A business-rule violation whose message is safe to show to users. */
export class DomainError extends Error {
  constructor(
    message: string,
    readonly code: string = "domain_error",
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  return err instanceof DomainError ? err.message : fallback;
}
