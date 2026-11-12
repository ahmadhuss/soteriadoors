import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { ProjectStatus } from "@/generated/prisma/enums";
import { db } from "../db";
import { DomainError } from "../errors";
import { PROJECT_STATUS_ORDER } from "../domain";
import type { SessionUser } from "../auth/dal";
import { assertCanEdit } from "../auth/permissions";
import { logActivity } from "./activity";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullish()
    .transform((v) => v ?? null);

const optionalDate = z
  .union([z.string(), z.date(), z.null(), z.undefined()])
  .transform((v, ctx) => {
    if (v === null || v === undefined || v === "") return null;
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Enter a valid date" });
      return z.NEVER;
    }
    return d;
  });

export const projectInputSchema = z
  .object({
    reference: z
      .string()
      .trim()
      .min(2, "Reference is required")
      .max(40)
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, "Use letters, numbers, - or _ only"),
    name: z.string().trim().min(2, "Name is required").max(120),
    customerName: z.string().trim().min(2, "Customer is required").max(120),
    location: optionalText(160),
    description: optionalText(2000),
    startDate: optionalDate,
    targetDate: optionalDate,
    status: z.enum(PROJECT_STATUS_ORDER as [ProjectStatus, ...ProjectStatus[]]).default("DRAFT"),
  })
  .refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, {
    path: ["targetDate"],
    message: "Target date must be on or after the start date",
  });

export type ProjectInput = z.infer<typeof projectInputSchema>;

function mapUnique(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new DomainError("That project reference is already in use.", "conflict");
  }
  throw err;
}

export async function createProject(actor: SessionUser, raw: unknown) {
  assertCanEdit(actor.role);
  const input = projectInputSchema.parse(raw);
  try {
    return await db.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { name: input.customerName },
        update: {},
        create: { name: input.customerName },
      });
      const project = await tx.project.create({
        data: {
          reference: input.reference,
          name: input.name,
          customerId: customer.id,
          location: input.location,
          description: input.description,
          startDate: input.startDate,
          targetDate: input.targetDate,
          status: input.status,
        },
      });
      await logActivity(tx, {
        projectId: project.id,
        actorId: actor.id,
        type: "project.created",
        summary: `Project ${project.reference} “${project.name}” was created`,
      });
      return project;
    });
  } catch (err) {
    return mapUnique(err);
  }
}

export async function updateProject(actor: SessionUser, projectId: string, raw: unknown) {
  assertCanEdit(actor.role);
  const input = projectInputSchema.parse(raw);
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.project.findUnique({ where: { id: projectId } });
      if (!existing) throw new DomainError("Project not found.", "not_found");
      const customer = await tx.customer.upsert({
        where: { name: input.customerName },
        update: {},
        create: { name: input.customerName },
      });
      const project = await tx.project.update({
        where: { id: projectId },
        data: {
          reference: input.reference,
          name: input.name,
          customerId: customer.id,
          location: input.location,
          description: input.description,
          startDate: input.startDate,
          targetDate: input.targetDate,
          status: input.status,
        },
      });
      await logActivity(tx, {
        projectId,
        actorId: actor.id,
        type: existing.status !== project.status ? "project.status_changed" : "project.updated",
        summary:
          existing.status !== project.status
            ? `Project ${project.reference} status changed from ${existing.status} to ${project.status}`
            : `Project ${project.reference} details were updated`,
      });
      return project;
    });
  } catch (err) {
    return mapUnique(err);
  }
}

export interface ProjectListQuery {
  q?: string;
  status?: ProjectStatus;
  limit?: number;
  cursor?: string;
}

/** Cursor-paginated project list (stable ordering: most recently updated first). */
export async function listProjects(query: ProjectListQuery = {}) {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const q = query.q?.trim();
  const rows = await db.project.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { location: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { customer: true, _count: { select: { doors: true } } },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, hasMore, nextCursor: hasMore ? items[items.length - 1].id : null };
}

export async function getProject(id: string) {
  return db.project.findUnique({
    where: { id },
    include: {
      customer: true,
      costEstimate: true,
      _count: { select: { doors: true, specifications: true, drawings: true, quotations: true } },
    },
  });
}
