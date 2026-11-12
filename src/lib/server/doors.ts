import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { DomainError } from "../errors";
import { assertCanApprove, assertCanEdit } from "../auth/permissions";
import type { SessionUser } from "../auth/dal";
import { logActivity } from "./activity";

const emptyToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const hardwareInputSchema = z.object({
  id: z.string().optional(),
  category: z.enum(["HINGE", "LOCKSET", "HANDLE", "CLOSER", "SEAL", "OTHER"]),
  description: z.string().trim().min(1, "Description is required").max(200),
  quantityPerDoor: z.coerce.number().int("Whole number").min(1, "At least 1").max(99),
  verified: z.boolean().default(false),
});

export const doorInputSchema = z.object({
  id: z.string().optional(),
  projectId: z.string().min(1),
  reference: z
    .string()
    .trim()
    .min(1, "Door mark is required")
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/, "Use letters, numbers and - . _ / only"),
  category: z.enum(["FIRE_RATED", "SMOKE_RATED", "STANDARD", "OTHER"]),
  qty: z.coerce.number().int("Whole number").min(1, "At least 1").max(10_000),
  heightMm: z.coerce.number().int("Whole number").min(300, "Min 300 mm").max(6000, "Max 6000 mm"),
  widthMm: z.coerce.number().int("Whole number").min(300, "Min 300 mm").max(4000, "Max 4000 mm"),
  fireRating: emptyToNull(120),
  frameMaterial: emptyToNull(200),
  notes: emptyToNull(1000),
  hardware: z.array(hardwareInputSchema).max(30).default([]),
});

export type DoorInput = z.input<typeof doorInputSchema>;

/** Create or update a door and replace its hardware list. Editing resets review status to Draft. */
export async function saveDoor(actor: SessionUser, raw: unknown) {
  assertCanEdit(actor.role);
  const input = doorInputSchema.parse(raw);
  const { hardware, id, ...fields } = input;
  try {
    return await db.$transaction(async (tx) => {
      let doorId = id;
      if (id) {
        const existing = await tx.door.findUnique({ where: { id } });
        if (!existing || existing.projectId !== input.projectId) throw new DomainError("Door not found.", "not_found");
        await tx.door.update({ where: { id }, data: { ...fields, reviewStatus: "DRAFT" } });
        await tx.doorHardware.deleteMany({ where: { doorId: id } });
      } else {
        const created = await tx.door.create({ data: { ...fields, reviewStatus: "DRAFT" } });
        doorId = created.id;
      }
      if (hardware.length) {
        await tx.doorHardware.createMany({
          data: hardware.map((h) => ({
            doorId: doorId!,
            category: h.category,
            description: h.description,
            quantityPerDoor: h.quantityPerDoor,
            verified: h.verified,
          })),
        });
      }
      await logActivity(tx, {
        projectId: input.projectId,
        actorId: actor.id,
        type: id ? "door.updated" : "door.added",
        summary: `Door ${input.reference} ${id ? "updated (needs re-review)" : "added as a draft"}`,
      });
      return { id: doorId! };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new DomainError(`Door mark “${input.reference}” already exists in this project.`, "conflict");
    }
    throw err;
  }
}

export async function removeDoor(actor: SessionUser, projectId: string, doorId: string) {
  assertCanEdit(actor.role);
  const door = await db.door.findUnique({ where: { id: doorId } });
  if (!door || door.projectId !== projectId) throw new DomainError("Door not found.", "not_found");
  const quoted = await db.quotationLine.count({ where: { doorId } });
  await db.$transaction(async (tx) => {
    await tx.door.delete({ where: { id: doorId } });
    await logActivity(tx, {
      projectId,
      actorId: actor.id,
      type: "door.removed",
      summary: `Door ${door.reference} removed${quoted ? " (existing quotation lines keep their snapshot)" : ""}`,
    });
  });
}

export async function approveDoor(actor: SessionUser, projectId: string, doorId: string) {
  assertCanApprove(actor.role);
  const door = await db.door.findUnique({ where: { id: doorId } });
  if (!door || door.projectId !== projectId) throw new DomainError("Door not found.", "not_found");
  await db.$transaction(async (tx) => {
    await tx.door.update({ where: { id: doorId }, data: { reviewStatus: "APPROVED" } });
    await logActivity(tx, {
      projectId,
      actorId: actor.id,
      type: "door.approved",
      summary: `${actor.name} approved door ${door.reference}`,
    });
  });
}

export async function listDoors(projectId: string) {
  return db.door.findMany({
    where: { projectId },
    include: { hardware: { orderBy: { category: "asc" } } },
    orderBy: { reference: "asc" },
  });
}
