import type {
  OdooConfig,
  OdooProduct,
  OdooDraftOrderInput,
  OdooDraftOrderOutput,
  OdooError,
  OdooErrorCode,
  OdooResult,
  OdooStatus,
} from "./types";

/**
 * Odoo 19 JSON-2 API adapter (server-only usage).
 *   POST {base}/json/2/<model>/<method>
 *   Authorization: bearer <api key>   X-Odoo-Database: <db>
 *
 * Each call is its own transaction — multi-call operations here are NOT atomic.
 * All failures are normalised into typed results; nothing throws to the caller.
 */

const DEFAULT_TIMEOUT_MS = 8000;

class OdooCallError extends Error {
  constructor(readonly detail: OdooError) {
    super(detail.message);
  }
}

function fail(code: OdooErrorCode, message: string, ambiguous = false): OdooCallError {
  return new OdooCallError({ code, message, ambiguous });
}

export function isLiveConfigured(config: OdooConfig): boolean {
  return config.mode === "live" && Boolean(config.baseUrl) && Boolean(config.apiKey);
}

export class OdooClient {
  constructor(
    private readonly config: OdooConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  /** Single JSON-2 call. Throws OdooCallError (internal) — public methods convert to results. */
  private async call<T>(model: string, method: string, body: Record<string, unknown>): Promise<T> {
    if (!isLiveConfigured(this.config)) {
      throw fail("not_configured", "Odoo live mode is not fully configured (base URL and API key are required).");
    }
    const url = `${this.config.baseUrl.replace(/\/+$/, "")}/json/2/${model}/${method}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `bearer ${this.config.apiKey}`,
    };
    if (this.config.database) headers["X-Odoo-Database"] = this.config.database;

    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: "error",
      });
    } catch (err) {
      const e = err as { name?: string; cause?: { code?: string } };
      if (e?.name === "TimeoutError" || e?.name === "AbortError") {
        throw fail("timeout", "Odoo did not respond in time.", true);
      }
      const code = e?.cause?.code;
      // Connection refused / DNS failure: the request definitely never reached Odoo.
      const definitelyNotSent = code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "EAI_AGAIN";
      throw fail("unreachable", "Could not reach the Odoo server.", !definitelyNotSent);
    }

    if (res.status === 401 || res.status === 403) {
      throw fail("unauthorized", "Odoo rejected the API key or the integration user lacks access.");
    }
    if (res.status === 404) {
      throw fail("bad_request", "Odoo endpoint or model not found. Check the base URL, database name and Odoo version (JSON-2 needs Odoo 19).");
    }
    if (res.status >= 500) {
      throw fail("server_error", `Odoo reported a server error (HTTP ${res.status}).`, true);
    }
    if (!res.ok) {
      throw fail("bad_request", `Odoo rejected the request (HTTP ${res.status}).`);
    }
    try {
      return (await res.json()) as T;
    } catch {
      throw fail("unexpected_response", "Odoo returned an unreadable response.", true);
    }
  }

  private wrap<T>(fn: () => Promise<T>): Promise<OdooResult<T>> {
    return fn().then(
      (data) => ({ ok: true as const, data }),
      (err) => {
        if (err instanceof OdooCallError) return { ok: false as const, error: err.detail };
        return {
          ok: false as const,
          error: { code: "unexpected_response" as const, message: "Unexpected error talking to Odoo.", ambiguous: true },
        };
      },
    );
  }

  /** Cheap authenticated read to prove URL + database + key work. */
  testConnection(): Promise<OdooResult<{ partnerCount: number }>> {
    return this.wrap(async () => {
      const count = await this.call<number>("res.partner", "search_count", { domain: [] });
      if (typeof count !== "number") throw fail("unexpected_response", "Unexpected response from Odoo.");
      return { partnerCount: count };
    });
  }

  /** Sellable products, optionally filtered by name or internal reference (for the product picker). */
  searchProducts(query: string, limit = 20): Promise<OdooResult<OdooProduct[]>> {
    return this.wrap(async () => {
      const q = query.trim();
      const domain: unknown[] = [["sale_ok", "=", true]];
      if (q) domain.push("|", ["name", "ilike", q], ["default_code", "ilike", q]);
      const rows = await this.call<{ id: number; display_name: string; default_code: string | false; list_price: number }[]>("product.product", "search_read", {
        domain,
        fields: ["id", "display_name", "default_code", "list_price"],
        limit: Math.min(Math.max(limit, 1), 50),
      });
      if (!Array.isArray(rows)) throw fail("unexpected_response", "Unexpected response from Odoo.");
      return rows.map((r) => ({
        id: r.id,
        name: r.display_name,
        code: r.default_code || null, // Odoo sends false when empty
        price: typeof r.list_price === "number" ? r.list_price.toFixed(2) : null,
      }));
    });
  }

  /** Looks for an existing draft order carrying our reference (used for retries/reconciliation). */
  findOrderByReference(reference: string): Promise<OdooResult<{ orderId: number } | null>> {
    return this.wrap(async () => {
      const rows = await this.call<{ id: number }[]>("sale.order", "search_read", {
        domain: [["client_order_ref", "=", reference]],
        fields: ["id"],
        limit: 1,
      });
      if (!Array.isArray(rows)) throw fail("unexpected_response", "Unexpected response from Odoo.");
      return rows[0] ? { orderId: rows[0].id } : null;
    });
  }

  /**
   * Creates a DRAFT sale.order (quotation). Never confirms the order, reserves stock
   * or creates manufacturing orders.
   */
  createDraftOrder(input: OdooDraftOrderInput): Promise<OdooResult<OdooDraftOrderOutput>> {
    return this.wrap(async () => {
      // Map every line to a known Odoo product first so we fail before changing anything.
      const lines = input.lines.map((l) => {
        const productId = this.config.productMap[l.doorCategory];
        if (!productId) {
          throw fail(
            "mapping_missing",
            `No Odoo product is chosen for door category "${l.doorCategory}". An admin can choose one on the Integrations page.`,
          );
        }
        return [0, 0, { product_id: productId, name: l.description, product_uom_qty: l.qty, price_unit: Number(l.unitPrice) }];
      });

      // Reuse an order from an earlier uncertain attempt rather than creating a duplicate.
      const existing = await this.call<{ id: number; partner_id: [number, string] | number }[]>("sale.order", "search_read", {
        domain: [["client_order_ref", "=", input.reference]],
        fields: ["id", "partner_id"],
        limit: 1,
      });
      if (Array.isArray(existing) && existing[0]) {
        const p = existing[0].partner_id;
        return { orderId: existing[0].id, partnerId: Array.isArray(p) ? p[0] : p, reused: true };
      }

      let partnerId = input.knownPartnerId;
      if (!partnerId) {
        const found = await this.call<{ id: number }[]>("res.partner", "search_read", {
          domain: [["name", "=", input.customerName]],
          fields: ["id"],
          limit: 1,
        });
        if (Array.isArray(found) && found[0]) {
          partnerId = found[0].id;
        } else if (this.config.allowCreateCustomer) {
          const created = await this.call<number[] | number>("res.partner", "create", {
            vals_list: [{ name: input.customerName, customer_rank: 1 }],
          });
          partnerId = Array.isArray(created) ? created[0] : created;
        } else {
          throw fail(
            "customer_not_found",
            `Customer "${input.customerName}" was not found in Odoo and automatic customer creation is disabled.`,
          );
        }
      }
      if (!partnerId) throw fail("unexpected_response", "Could not resolve the Odoo customer.");

      const created = await this.call<number[] | number>("sale.order", "create", {
        vals_list: [{ partner_id: partnerId, client_order_ref: input.reference, order_line: lines }],
      });
      const orderId = Array.isArray(created) ? created[0] : created;
      if (typeof orderId !== "number") throw fail("unexpected_response", "Odoo did not return an order ID.", true);
      return { orderId, partnerId, reused: false };
    });
  }
}

/** Not connected / Live / Connection Error status for the Integrations page. */
export async function getOdooStatus(config: OdooConfig, fetchImpl?: typeof fetch): Promise<OdooStatus> {
  if (config.mode !== "live") return { state: "local" };
  if (!isLiveConfigured(config)) {
    return { state: "error", detail: "Odoo is only partly configured: set both ODOO_BASE_URL and ODOO_API_KEY." };
  }
  const result = await new OdooClient(config, fetchImpl, 4000).testConnection();
  return result.ok
    ? { state: "live", detail: "Connection test succeeded." }
    : { state: "error", detail: result.error.message };
}
