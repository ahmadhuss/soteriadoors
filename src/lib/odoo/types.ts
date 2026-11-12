export interface OdooConfig {
  mode: "local" | "live";
  baseUrl: string;
  database: string;
  apiKey: string;
  /** Door category → known Odoo product.product id. */
  productMap: Record<string, number>;
  allowCreateCustomer: boolean;
}

export type OdooErrorCode =
  | "not_configured"
  | "unauthorized"
  | "unreachable"
  | "timeout"
  | "bad_request"
  | "server_error"
  | "mapping_missing"
  | "customer_not_found"
  | "unexpected_response";

export interface OdooError {
  code: OdooErrorCode;
  /** Sanitised, user-safe message. Never contains URLs with credentials, keys or response bodies. */
  message: string;
  /**
   * True when the request may have reached Odoo and been processed (timeout, 5xx, dropped
   * connection). The caller must NOT blindly retry; it must reconcile manually.
   */
  ambiguous: boolean;
}

export type OdooResult<T> = { ok: true; data: T } | { ok: false; error: OdooError };

/** A sellable product from Odoo (product.product). */
export interface OdooProduct {
  id: number;
  name: string;
  code: string | null;
  price: string | null;
}

export interface OdooDraftOrderLine {
  doorCategory: string;
  description: string;
  qty: number;
  unitPrice: string;
}

export interface OdooDraftOrderInput {
  /** Our local quotation reference; stored as client_order_ref so retries can be reconciled. */
  reference: string;
  customerName: string;
  knownPartnerId: number | null;
  lines: OdooDraftOrderLine[];
}

export interface OdooDraftOrderOutput {
  orderId: number;
  partnerId: number;
  /** True if an order with this client_order_ref already existed and was reused. */
  reused: boolean;
}

export type OdooStatus =
  | { state: "local" }
  | { state: "live"; detail: string }
  | { state: "error"; detail: string };
