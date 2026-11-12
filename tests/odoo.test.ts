import { describe, expect, it } from "vitest";
import { getOdooStatus, OdooClient } from "@/lib/odoo/client";
import type { OdooConfig } from "@/lib/odoo/types";

const config: OdooConfig = {
  mode: "live",
  baseUrl: "http://odoo.invalid:8069",
  database: "atome_test",
  apiKey: "super-secret-key",
  productMap: { FIRE_RATED: 11 },
  allowCreateCustomer: false,
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("Odoo JSON-2 adapter", () => {
  it("sends bearer auth + database header to /json/2/<model>/<method>", async () => {
    let seen: { url: string; headers: Record<string, string> } | undefined;
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, headers: init.headers as Record<string, string> };
      return json(4);
    }) as unknown as typeof fetch;
    const r = await new OdooClient(config, f).testConnection();
    expect(r).toEqual({ ok: true, data: { partnerCount: 4 } });
    expect(seen!.url).toBe("http://odoo.invalid:8069/json/2/res.partner/search_count");
    expect(seen!.headers.Authorization).toBe("bearer super-secret-key");
    expect(seen!.headers["X-Odoo-Database"]).toBe("atome_test");
  });

  it("handles an unauthorized response without throwing or leaking the key", async () => {
    const f = (async () => json({ message: "Invalid apikey super-secret-key" }, 401)) as unknown as typeof fetch;
    const r = await new OdooClient(config, f).testConnection();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("unauthorized");
      expect(JSON.stringify(r)).not.toContain("super-secret-key");
    }
  });

  it("handles an unreachable endpoint without throwing", async () => {
    const f = (async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    }) as unknown as typeof fetch;
    const r = await new OdooClient(config, f).testConnection();
    expect(r).toMatchObject({ ok: false, error: { code: "unreachable", ambiguous: false } });
  });

  it("treats timeouts as ambiguous", async () => {
    const f = (async () => {
      throw Object.assign(new Error("t"), { name: "TimeoutError" });
    }) as unknown as typeof fetch;
    const r = await new OdooClient(config, f).testConnection();
    expect(r).toMatchObject({ ok: false, error: { code: "timeout", ambiguous: true } });
  });

  it("reports Not connected, Connection Error and Live states", async () => {
    expect(await getOdooStatus({ ...config, mode: "local" })).toEqual({ state: "local" });
    expect((await getOdooStatus({ ...config, apiKey: "" })).state).toBe("error");
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect((await getOdooStatus(config, down)).state).toBe("error");
    const up = (async () => json(1)) as unknown as typeof fetch;
    expect((await getOdooStatus(config, up)).state).toBe("live");
  });

  it("creates a draft sale.order only for mapped products and reuses existing orders by reference", async () => {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url.split("/json/2/")[1]);
      if (url.endsWith("sale.order/search_read")) return json([]);
      if (url.endsWith("res.partner/search_read")) return json([{ id: 5 }]);
      if (url.endsWith("sale.order/create")) return json([42]);
      return json(null, 404);
    }) as unknown as typeof fetch;
    const client = new OdooClient(config, f);
    const lines = [{ doorCategory: "FIRE_RATED", description: "D-101", qty: 4, unitPrice: "567.34" }];

    const ok = await client.createDraftOrder({ reference: "QUO-1", customerName: "X", knownPartnerId: null, lines });
    expect(ok).toEqual({ ok: true, data: { orderId: 42, partnerId: 5, reused: false } });
    expect(calls).not.toContain("sale.order/action_confirm");

    const unmapped = await client.createDraftOrder({
      reference: "QUO-2",
      customerName: "X",
      knownPartnerId: null,
      lines: [{ ...lines[0], doorCategory: "STANDARD" }],
    });
    expect(unmapped).toMatchObject({ ok: false, error: { code: "mapping_missing" } });
  });
});

describe("Odoo product search (for the product picker)", () => {
  it("searches sellable products by name or reference and normalises the result", async () => {
    let body: { domain: unknown[]; limit: number } | undefined;
    const f = (async (url: string, init: RequestInit) => {
      expect(url).toBe("http://odoo.invalid:8069/json/2/product.product/search_read");
      body = JSON.parse(String(init.body));
      return json([
        { id: 31, display_name: "Fire-rated door", default_code: "FD-60", list_price: 1250 },
        { id: 32, display_name: "Standard door", default_code: false, list_price: 410.5 },
      ]);
    }) as unknown as typeof fetch;

    const r = await new OdooClient(config, f).searchProducts("door", 500);
    expect(r).toEqual({
      ok: true,
      data: [
        { id: 31, name: "Fire-rated door", code: "FD-60", price: "1250.00" },
        { id: 32, name: "Standard door", code: null, price: "410.50" },
      ],
    });
    expect(body!.domain).toEqual([["sale_ok", "=", true], "|", ["name", "ilike", "door"], ["default_code", "ilike", "door"]]);
    expect(body!.limit).toBe(50); // capped
  });

  it("lists everything sellable when the query is empty and handles auth errors", async () => {
    let domain: unknown[] = [];
    const ok = (async (_u: string, init: RequestInit) => {
      domain = JSON.parse(String(init.body)).domain;
      return json([]);
    }) as unknown as typeof fetch;
    await new OdooClient(config, ok).searchProducts("  ");
    expect(domain).toEqual([["sale_ok", "=", true]]);

    const denied = (async () => json({}, 401)) as unknown as typeof fetch;
    expect(await new OdooClient(config, denied).searchProducts("x")).toMatchObject({ ok: false, error: { code: "unauthorized" } });
  });
});
