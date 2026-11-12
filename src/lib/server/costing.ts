import "server-only";
import { z } from "zod";
import { db } from "../db";
import { DomainError } from "../errors";
import { assertCanEdit } from "../auth/permissions";
import type { SessionUser } from "../auth/dal";
import { DEFAULT_LABOR_PER_DOOR, DEFAULT_MARKUP_PERCENT } from "../bom-template";
import { dec, toFixed2 } from "../money";
import { logActivity } from "./activity";

const qtyString = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,3})?$/, "Enter a positive number (max 3 decimals)")
  .refine((v) => Number(v) > 0, "Must be greater than 0");
const moneyString = z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount (max 2 decimals)");

export const costingInputSchema = z.object({
  laborCostPerDoor: moneyString,
  markupPercent: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage")
    .refine((v) => Number(v) <= 500, "Max 500%"),
  doors: z
    .array(
      z.object({
        doorId: z.string().min(1),
        lines: z
          .array(
            z.object({
              componentName: z.string().trim().min(1, "Component name is required").max(120),
              qtyPerDoor: qtyString,
              unitCost: moneyString,
              notes: z.string().trim().max(300).nullish(),
            }),
          )
          .max(60),
      }),
    )
    .max(300),
});

export type CostingInput = z.infer<typeof costingInputSchema>;

export async function getCostingData(projectId: string) {
  const [doors, estimate] = await Promise.all([
    db.door.findMany({
      where: { projectId },
      include: { bomLines: { orderBy: { position: "asc" } } },
      orderBy: { reference: "asc" },
    }),
    db.projectCostEstimate.findUnique({ where: { projectId } }),
  ]);
  return {
    laborCostPerDoor: estimate ? toFixed2(estimate.laborCostPerDoor) : DEFAULT_LABOR_PER_DOOR,
    markupPercent: estimate ? dec(estimate.markupPercent).toFixed(2) : DEFAULT_MARKUP_PERCENT,
    currency: estimate?.currency ?? "USD",
    hasSavedEstimate: Boolean(estimate),
    doors: doors.map((d) => ({
      id: d.id,
      reference: d.reference,
      category: d.category,
      qty: d.qty,
      heightMm: d.heightMm,
      widthMm: d.widthMm,
      reviewStatus: d.reviewStatus,
      lines: d.bomLines.map((l) => ({
        componentName: l.componentName,
        qtyPerDoor: dec(l.qtyPerDoor).toString(),
        unitCost: toFixed2(l.unitCost),
        notes: l.notes ?? "",
      })),
    })),
  };
}

export async function saveCosting(actor: SessionUser, projectId: string, raw: unknown) {
  assertCanEdit(actor.role);
  const input = costingInputSchema.parse(raw);
  const project = await db.project.findUnique({ where: { id: projectId }, include: { doors: { select: { id: true } } } });
  if (!project) throw new DomainError("Project not found.", "not_found");
  const valid = new Set(project.doors.map((d) => d.id));
  if (input.doors.some((d) => !valid.has(d.doorId))) throw new DomainError("A door in the request does not belong to this project.");

  await db.$transaction(async (tx) => {
    await tx.projectCostEstimate.upsert({
      where: { projectId },
      update: { laborCostPerDoor: input.laborCostPerDoor, markupPercent: input.markupPercent },
      create: { projectId, laborCostPerDoor: input.laborCostPerDoor, markupPercent: input.markupPercent, currency: "USD" },
    });
    for (const door of input.doors) {
      await tx.bOMLine.deleteMany({ where: { doorId: door.doorId } });
      if (door.lines.length) {
        await tx.bOMLine.createMany({
          data: door.lines.map((l, i) => ({
            doorId: door.doorId,
            componentName: l.componentName,
            qtyPerDoor: l.qtyPerDoor,
            unitCost: l.unitCost,
            notes: l.notes || null,
            isEstimate: true,
            position: i,
          })),
        });
      }
    }
    await logActivity(tx, {
      projectId,
      actorId: actor.id,
      type: "costing.saved",
      summary: "Preliminary BOM and cost estimate saved",
    });
  });
}
