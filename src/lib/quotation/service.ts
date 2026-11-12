import { createHash } from "node:crypto";
import { DomainError } from "../errors";
import type { OdooDraftOrderInput, OdooDraftOrderOutput, OdooResult } from "../odoo/types";

export type QuotationModeValue = "LOCAL" | "ODOO";
export type QuotationStatusValue = "PENDING" | "DRAFT" | "FAILED";
export type SyncStateValue = "NOT_SYNCED" | "SYNCED" | "FAILED" | "NEEDS_RECONCILIATION";

export interface QuotationLineInput {
  doorId: string;
  doorCategory: string;
  description: string;
  qty: number;
  /** Decimal as a fixed 2dp string. */
  unitPrice: string;
}

export interface QuotationRecord {
  id: string;
  projectId: string;
  reference: string;
  mode: QuotationModeValue;
  status: QuotationStatusValue;
  syncState: SyncStateValue;
  odooModel: string | null;
  odooOrderId: number | null;
  externalReference: string | null;
  lastSyncError: string | null;
  lastSyncAt: Date | null;
  subtotal: string;
  idempotencyKey: string;
}

export class DuplicateKeyError extends Error {}

/** Persistence port; the Prisma implementation maps unique violations to DuplicateKeyError. */
export interface QuotationStore {
  findByKey(projectId: string, key: string): Promise<QuotationRecord | null>;
  findById(id: string): Promise<QuotationRecord | null>;
  create(data: {
    projectId: string;
    reference: string;
    mode: QuotationModeValue;
    idempotencyKey: string;
    subtotal: string;
    lines: QuotationLineInput[];
    createdById: string;
  }): Promise<QuotationRecord>;
  update(
    id: string,
    patch: Partial<Pick<QuotationRecord, "status" | "syncState" | "odooModel" | "odooOrderId" | "externalReference" | "lastSyncError" | "lastSyncAt">>,
  ): Promise<QuotationRecord>;
}

export interface OdooPort {
  createDraftOrder(input: OdooDraftOrderInput): Promise<OdooResult<OdooDraftOrderOutput>>;
  findOrderByReference(reference: string): Promise<OdooResult<{ orderId: number } | null>>;
}

export interface QuotationDeps {
  store: QuotationStore;
  /** Only required in ODOO mode. */
  odoo?: OdooPort;
  now?: () => Date;
}

export interface CreateQuotationInput {
  projectId: string;
  projectReference: string;
  customerName: string;
  customerOdooPartnerId: number | null;
  mode: QuotationModeValue;
  lines: QuotationLineInput[];
  actorId: string;
}

export interface CreateQuotationOutcome {
  quotation: QuotationRecord;
  /** True when an equivalent quotation already existed and no new record was created. */
  duplicate: boolean;
  message: string;
}

export function sumLines(lines: QuotationLineInput[]): string {
  // Integer-cent arithmetic keeps this exact without importing Decimal into the service.
  const cents = lines.reduce((n, l) => n + Math.round(Number(l.unitPrice) * 100) * l.qty, 0);
  return (cents / 100).toFixed(2);
}

/**
 * Deterministic idempotency key: the same project + identical lines always map to the same
 * key, so repeated clicks / retries can never create a second quotation. Changing quantities
 * or prices produces a different key and therefore a new, intentional quotation.
 */
export function quotationFingerprint(projectId: string, mode: QuotationModeValue, lines: QuotationLineInput[]): string {
  const canonical = JSON.stringify({
    projectId,
    mode,
    lines: [...lines]
      .sort((a, b) => a.doorId.localeCompare(b.doorId))
      .map((l) => [l.doorId, l.qty, l.unitPrice]),
  });
  return createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}

export function quotationReference(mode: QuotationModeValue, projectReference: string, key: string): string {
  return `QT-${projectReference.replace(/[^A-Za-z0-9]/g, "")}-${key.slice(0, 6).toUpperCase()}`;
}

function duplicateMessage(q: QuotationRecord): string {
  if (q.syncState === "NEEDS_RECONCILIATION") {
    return "An earlier submission may or may not have reached Odoo. Reconcile it manually instead of retrying.";
  }
  if (q.status === "PENDING") return "This quotation is already being created.";
  return `An identical quotation already exists (${q.reference}); no duplicate was created.`;
}

export async function createDraftQuotation(deps: QuotationDeps, input: CreateQuotationInput): Promise<CreateQuotationOutcome> {
  if (input.lines.length === 0) throw new DomainError("There are no door lines to quote.");
  if (input.lines.some((l) => l.qty < 1 || Number(l.unitPrice) < 0)) throw new DomainError("Invalid quantity or price on a line.");
  if (input.mode === "ODOO" && !deps.odoo) throw new DomainError("Odoo live mode is not available.");

  const key = quotationFingerprint(input.projectId, input.mode, input.lines);
  let record = await deps.store.findByKey(input.projectId, key);

  if (record) {
    // A definitively failed live attempt may be retried on the same record; everything else is a duplicate.
    if (!(record.mode === "ODOO" && record.status === "FAILED" && record.syncState === "FAILED")) {
      return { quotation: record, duplicate: true, message: duplicateMessage(record) };
    }
  } else {
    try {
      record = await deps.store.create({
        projectId: input.projectId,
        reference: quotationReference(input.mode, input.projectReference, key),
        mode: input.mode,
        idempotencyKey: key,
        subtotal: sumLines(input.lines),
        lines: input.lines,
        createdById: input.actorId,
      });
    } catch (err) {
      if (err instanceof DuplicateKeyError) {
        // Lost a race with a concurrent identical submission: return the winner.
        const winner = await deps.store.findByKey(input.projectId, key);
        if (winner) return { quotation: winner, duplicate: true, message: duplicateMessage(winner) };
      }
      throw err;
    }
  }

  const now = deps.now?.() ?? new Date();

  if (input.mode === "LOCAL") {
    // Local record only: no remote call, no Odoo ID, explicitly not synced.
    const saved = await deps.store.update(record.id, { status: "DRAFT", syncState: "NOT_SYNCED", lastSyncError: null });
    return {
      quotation: saved,
      duplicate: false,
      message: `Draft quotation ${saved.reference} saved in Atome. It is not synced — nothing was sent to Odoo.`,
    };
  }

  const result = await deps.odoo!.createDraftOrder({
    reference: record.reference,
    customerName: input.customerName,
    knownPartnerId: input.customerOdooPartnerId,
    lines: input.lines.map((l) => ({ doorCategory: l.doorCategory, description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
  });

  if (result.ok) {
    const saved = await deps.store.update(record.id, {
      status: "DRAFT",
      syncState: "SYNCED",
      odooModel: "sale.order",
      odooOrderId: result.data.orderId,
      lastSyncAt: now,
      lastSyncError: null,
    });
    return {
      quotation: saved,
      duplicate: false,
      message: result.data.reused
        ? `Linked to the existing Odoo draft quotation (sale.order #${result.data.orderId}).`
        : `Draft quotation created in Odoo (sale.order #${result.data.orderId}). It has not been confirmed.`,
    };
  }

  if (result.error.ambiguous) {
    const saved = await deps.store.update(record.id, {
      status: "PENDING",
      syncState: "NEEDS_RECONCILIATION",
      lastSyncAt: now,
      lastSyncError: result.error.message,
    });
    return {
      quotation: saved,
      duplicate: false,
      message: `${result.error.message} The order may or may not exist in Odoo — use manual reconciliation, do not retry blindly.`,
    };
  }

  const saved = await deps.store.update(record.id, {
    status: "FAILED",
    syncState: "FAILED",
    lastSyncAt: now,
    lastSyncError: result.error.message,
  });
  return { quotation: saved, duplicate: false, message: result.error.message };
}

/** Manual reconciliation for a quotation whose remote outcome is uncertain. */
export async function reconcileQuotation(deps: QuotationDeps, quotationId: string): Promise<CreateQuotationOutcome> {
  const record = await deps.store.findById(quotationId);
  if (!record) throw new DomainError("Quotation not found.", "not_found");
  if (record.mode !== "ODOO" || record.syncState !== "NEEDS_RECONCILIATION" || !deps.odoo) {
    throw new DomainError("This quotation does not need reconciliation.");
  }
  const now = deps.now?.() ?? new Date();
  const found = await deps.odoo.findOrderByReference(record.reference);
  if (!found.ok) {
    return { quotation: record, duplicate: true, message: `Could not check Odoo: ${found.error.message}` };
  }
  if (found.data) {
    const saved = await deps.store.update(record.id, {
      status: "DRAFT",
      syncState: "SYNCED",
      odooModel: "sale.order",
      odooOrderId: found.data.orderId,
      lastSyncAt: now,
      lastSyncError: null,
    });
    return { quotation: saved, duplicate: true, message: `Found the order in Odoo (sale.order #${found.data.orderId}) and linked it.` };
  }
  const saved = await deps.store.update(record.id, {
    status: "FAILED",
    syncState: "FAILED",
    lastSyncAt: now,
    lastSyncError: "No matching order exists in Odoo; it is safe to retry.",
  });
  return { quotation: saved, duplicate: true, message: "No matching order exists in Odoo. It is now safe to retry." };
}
