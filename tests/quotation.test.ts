import { describe, expect, it, vi } from "vitest";
import { createDraftQuotation, reconcileQuotation, type CreateQuotationInput, type OdooPort } from "@/lib/quotation/service";
import { MemoryQuotationStore } from "./helpers";

const input: CreateQuotationInput = {
  projectId: "p1",
  projectReference: "PRJ-1001",
  customerName: "Example Build Group Ltd",
  customerOdooPartnerId: null,
  mode: "LOCAL",
  actorId: "u1",
  lines: [
    { doorId: "d1", doorCategory: "FIRE_RATED", description: "D-101", qty: 4, unitPrice: "567.34" },
    { doorId: "d2", doorCategory: "FIRE_RATED", description: "D-102", qty: 3, unitPrice: "500.00" },
  ],
};

describe("local quotation", () => {
  it("is created locally as not synced with no fake Odoo record", async () => {
    const store = new MemoryQuotationStore();
    const out = await createDraftQuotation({ store }, input);
    expect(out.duplicate).toBe(false);
    expect(out.quotation.reference).toMatch(/^QT-PRJ1001-/);
    expect(out.quotation).toMatchObject({ mode: "LOCAL", status: "DRAFT", syncState: "NOT_SYNCED", odooOrderId: null, odooModel: null });
    expect(out.quotation.subtotal).toBe("3769.36"); // 4 × 567.34 + 3 × 500.00
  });

  it("repeated submission does not create duplicates (sequential and concurrent)", async () => {
    const store = new MemoryQuotationStore();
    const first = await createDraftQuotation({ store }, input);
    const again = await createDraftQuotation({ store }, input);
    expect(again.duplicate).toBe(true);
    expect(again.quotation.id).toBe(first.quotation.id);

    const store2 = new MemoryQuotationStore();
    const results = await Promise.all(Array.from({ length: 5 }, () => createDraftQuotation({ store: store2 }, input)));
    expect(store2.rows).toHaveLength(1);
    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
  });

  it("a changed quantity is a different, intentional quotation", async () => {
    const store = new MemoryQuotationStore();
    await createDraftQuotation({ store }, input);
    await createDraftQuotation({ store }, { ...input, lines: [{ ...input.lines[0], qty: 5 }, input.lines[1]] });
    expect(store.rows).toHaveLength(2);
  });
});

describe("live (Odoo) quotation outcomes", () => {
  const live = { ...input, mode: "ODOO" as const };

  it("stores the real Odoo id on success", async () => {
    const odoo: OdooPort = {
      createDraftOrder: async () => ({ ok: true, data: { orderId: 77, partnerId: 5, reused: false } }),
      findOrderByReference: async () => ({ ok: true, data: null }),
    };
    const out = await createDraftQuotation({ store: new MemoryQuotationStore(), odoo }, live);
    expect(out.quotation).toMatchObject({ syncState: "SYNCED", odooOrderId: 77, odooModel: "sale.order", status: "DRAFT" });
  });

  it("uncertain remote outcome becomes manual reconciliation and is not retried blindly", async () => {
    const createDraftOrder = vi.fn(async () => ({
      ok: false as const,
      error: { code: "timeout" as const, message: "Odoo did not respond in time.", ambiguous: true },
    }));
    const odoo: OdooPort = { createDraftOrder, findOrderByReference: async () => ({ ok: true, data: { orderId: 9 } }) };
    const store = new MemoryQuotationStore();

    const first = await createDraftQuotation({ store, odoo }, live);
    expect(first.quotation.syncState).toBe("NEEDS_RECONCILIATION");

    const retry = await createDraftQuotation({ store, odoo }, live);
    expect(retry.duplicate).toBe(true);
    expect(createDraftOrder).toHaveBeenCalledTimes(1);

    const reconciled = await reconcileQuotation({ store, odoo }, first.quotation.id);
    expect(reconciled.quotation).toMatchObject({ syncState: "SYNCED", odooOrderId: 9 });
  });

  it("a definite failure is recorded and may be retried on the same record", async () => {
    let ok = false;
    const odoo: OdooPort = {
      createDraftOrder: async () =>
        ok
          ? { ok: true, data: { orderId: 3, partnerId: 1, reused: false } }
          : { ok: false, error: { code: "unauthorized", message: "Odoo rejected the API key.", ambiguous: false } },
      findOrderByReference: async () => ({ ok: true, data: null }),
    };
    const store = new MemoryQuotationStore();
    const failed = await createDraftQuotation({ store, odoo }, live);
    expect(failed.quotation).toMatchObject({ status: "FAILED", syncState: "FAILED", odooOrderId: null });
    ok = true;
    const retried = await createDraftQuotation({ store, odoo }, live);
    expect(store.rows).toHaveLength(1);
    expect(retried.quotation).toMatchObject({ syncState: "SYNCED", odooOrderId: 3 });
  });
});
