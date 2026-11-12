import "server-only";
import { z } from "zod";
import type { OdooSettingsDto } from "@/contracts";
import { db } from "../db";
import { assertCanConfigure } from "../auth/permissions";
import type { SessionUser } from "../auth/dal";
import { logActivity } from "./activity";

const CREATE_CUSTOMERS_KEY = "odoo.createCustomers";

/** Odoo behaviour switches managed on the Integrations page. */
export async function getOdooSettings(): Promise<OdooSettingsDto> {
  const row = await db.appSetting.findUnique({ where: { key: CREATE_CUSTOMERS_KEY } });
  return { createCustomers: row?.value === "true" };
}

const inputSchema = z.object({ createCustomers: z.boolean() });

/** Admin only. */
export async function saveOdooSettings(actor: SessionUser, raw: unknown): Promise<OdooSettingsDto> {
  assertCanConfigure(actor.role);
  const { createCustomers } = inputSchema.parse(raw);
  await db.$transaction(async (tx) => {
    await tx.appSetting.upsert({
      where: { key: CREATE_CUSTOMERS_KEY },
      update: { value: String(createCustomers), updatedById: actor.id },
      create: { key: CREATE_CUSTOMERS_KEY, value: String(createCustomers), updatedById: actor.id },
    });
    await logActivity(tx, {
      projectId: null,
      actorId: actor.id,
      type: "integration.settings_changed",
      summary: `${actor.name} turned automatic customer creation in Odoo ${createCustomers ? "on" : "off"}`,
    });
  });
  return { createCustomers };
}
