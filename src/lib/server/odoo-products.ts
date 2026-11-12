import "server-only";
import { z } from "zod";
import type { OdooProductDto, ProductMappingDto } from "@/contracts";
import type { DoorCategory } from "@/generated/prisma/enums";
import { db } from "../db";
import { getOdooConfig } from "../env";
import { DomainError } from "../errors";
import { assertCanConfigure } from "../auth/permissions";
import type { SessionUser } from "../auth/dal";
import { DOOR_CATEGORIES } from "../domain";
import { isLiveConfigured, OdooClient } from "../odoo/client";
import { logActivity } from "./activity";

/** The product chosen for each door category (all four categories, null when none is chosen). */
export async function getProductMappings(): Promise<ProductMappingDto[]> {
  const rows = await db.odooProductMapping.findMany();
  return DOOR_CATEGORIES.map((category) => {
    const row = rows.find((r) => r.category === category);
    return { category, product: row ? { id: row.odooProductId, name: row.odooProductName } : null };
  });
}

/** category → Odoo product id, used when a quotation is sent to Odoo. */
export async function loadProductMap(): Promise<Record<string, number>> {
  const rows = await db.odooProductMapping.findMany();
  return Object.fromEntries(rows.map((r) => [r.category, r.odooProductId]));
}

const inputSchema = z.object({
  mappings: z
    .array(
      z.object({
        category: z.enum(["FIRE_RATED", "SMOKE_RATED", "STANDARD", "OTHER"]),
        product: z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(200) }).nullable(),
      }),
    )
    .max(10),
});

/** Admin only. Saves the chosen product per category; a null product clears the category. */
export async function saveProductMappings(actor: SessionUser, raw: unknown) {
  assertCanConfigure(actor.role);
  const { mappings } = inputSchema.parse(raw);
  await db.$transaction(async (tx) => {
    for (const m of mappings) {
      if (m.product) {
        await tx.odooProductMapping.upsert({
          where: { category: m.category as DoorCategory },
          update: { odooProductId: m.product.id, odooProductName: m.product.name, updatedById: actor.id },
          create: { category: m.category as DoorCategory, odooProductId: m.product.id, odooProductName: m.product.name, updatedById: actor.id },
        });
      } else {
        await tx.odooProductMapping.deleteMany({ where: { category: m.category as DoorCategory } });
      }
    }
    await logActivity(tx, { projectId: null, actorId: actor.id, type: "integration.products_mapped", summary: `${actor.name} updated the Odoo product mapping` });
  });
}

/** Admin only. Searches sellable products in the connected Odoo. */
export async function searchOdooProducts(actor: SessionUser, query: string): Promise<OdooProductDto[]> {
  assertCanConfigure(actor.role);
  const config = getOdooConfig();
  if (!isLiveConfigured(config)) throw new DomainError("Odoo is not connected, so products can't be listed.", "not_ready");
  const result = await new OdooClient(config).searchProducts(query.slice(0, 80));
  if (!result.ok) throw new DomainError(result.error.message, "odoo_unavailable");
  return result.data;
}
