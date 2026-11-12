import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { getAiConfig } from "../env";
import { DomainError } from "../errors";
import { assertCanApprove, assertCanEdit } from "../auth/permissions";
import type { SessionUser } from "../auth/dal";
import { extractRequirements, ExtractionError } from "../extraction";
import { extractedDraftSchema, MAX_SPEC_TEXT_LENGTH, type ExtractedDraft } from "../extraction/schema";
import { logActivity } from "./activity";

export const extractInputSchema = z.object({
  projectId: z.string().min(1),
  sourceText: z.string().trim().min(10, "Paste at least a sentence of specification text").max(MAX_SPEC_TEXT_LENGTH),
  /** "rules" = deterministic offline extractor, "ai" = AI with function calling. */
  method: z.enum(["rules", "ai"]).default("rules"),
});

/** Which extraction methods can be used right now (the AI key is never exposed). */
export function getExtractionMethods() {
  const ai = getAiConfig();
  return {
    rules: { available: true },
    ai: { available: ai !== null, model: ai?.model ?? null, fallbackModel: ai?.fallbackModel ?? null },
  };
}

/** Runs extraction (rule-based or live AI) and stores the result as a draft that NEEDS human review. */
export async function extractAndStore(actor: SessionUser, raw: unknown) {
  assertCanEdit(actor.role);
  const input = extractInputSchema.parse(raw);
  const project = await db.project.findUnique({ where: { id: input.projectId } });
  if (!project) throw new DomainError("Project not found.", "not_found");

  let result;
  try {
    result = await extractRequirements({ text: input.sourceText, method: input.method, aiConfig: getAiConfig() });
  } catch (err) {
    if (err instanceof ExtractionError) {
      // Provider/availability problems are a bad gateway; unusable results are a validation problem.
      const unusable = err.code === "refused" || err.code === "invalid";
      throw new DomainError(err.message, unusable ? "extraction_failed" : "ai_unavailable");
    }
    throw err;
  }

  return db.$transaction(async (tx) => {
    const spec = await tx.specification.create({
      data: {
        projectId: project.id,
        sourceText: input.sourceText,
        extractionMode: result.mode,
        aiModel: result.model,
        parsedDraft: result.draft as Prisma.InputJsonValue,
        status: "NEEDS_REVIEW",
      },
    });
    if (project.status === "DRAFT") {
      await tx.project.update({ where: { id: project.id }, data: { status: "SPECIFICATION_REVIEW" } });
    }
    await logActivity(tx, {
      projectId: project.id,
      actorId: actor.id,
      type: "specification.extracted",
      summary: `${result.mode === "RULE_BASED" ? "Rule-based extraction" : `AI extraction (${result.model})`} produced ${result.draft.doors.length} draft door(s) for review`,
    });
    return { spec, label: result.label };
  });
}

async function loadEditableSpec(specId: string) {
  const spec = await db.specification.findUnique({ where: { id: specId }, include: { project: true } });
  if (!spec) throw new DomainError("Specification not found.", "not_found");
  if (spec.status === "APPROVED") {
    throw new DomainError("This specification is already approved. Extract a new draft to make changes.", "immutable");
  }
  return spec;
}

export async function saveDraft(actor: SessionUser, specId: string, rawDraft: unknown) {
  assertCanEdit(actor.role);
  const draft = extractedDraftSchema.parse(rawDraft);
  const spec = await loadEditableSpec(specId);
  await db.$transaction(async (tx) => {
    await tx.specification.update({
      where: { id: specId },
      data: { parsedDraft: draft as Prisma.InputJsonValue, status: "DRAFT_SAVED", reviewNote: null },
    });
    await logActivity(tx, {
      projectId: spec.projectId,
      actorId: actor.id,
      type: "specification.draft_saved",
      summary: "Specification draft saved (still needs human review)",
    });
  });
}

export function assertScheduleComplete(draft: ExtractedDraft): void {
  if (draft.doors.length === 0) throw new DomainError("There are no doors to approve.", "incomplete");
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const d of draft.doors) {
    if (seen.has(d.reference)) problems.push(`${d.reference} appears more than once`);
    seen.add(d.reference);
    if (!d.quantity) problems.push(`${d.reference}: quantity is required`);
    if (!d.heightMm || !d.widthMm) problems.push(`${d.reference}: height and width (mm) are required`);
  }
  if (problems.length) {
    throw new DomainError(`Complete the schedule before approving — ${problems.join("; ")}.`, "incomplete");
  }
}

type DraftDoor = ExtractedDraft["doors"][number];

function assertDoorComplete(d: DraftDoor): void {
  const problems: string[] = [];
  if (!d.reference.trim()) problems.push("a door mark is required");
  if (!d.quantity) problems.push("quantity is required");
  if (!d.heightMm || !d.widthMm) problems.push("height and width (mm) are required");
  if (problems.length) throw new DomainError(`${d.reference.trim() || "This door"}: ${problems.join("; ")}.`, "incomplete");
}

/** Creates or updates the real door from a reviewed draft entry, as APPROVED. Hardware stays unverified. */
async function upsertApprovedDoor(tx: Prisma.TransactionClient, projectId: string, d: DraftDoor) {
  const data = {
    category: d.category,
    qty: d.quantity!,
    heightMm: d.heightMm!,
    widthMm: d.widthMm!,
    fireRating: d.fireRating,
    frameMaterial: d.frameMaterial,
    notes: d.hardwareNotes || null,
    reviewStatus: "APPROVED" as const,
  };
  const door = await tx.door.upsert({
    where: { projectId_reference: { projectId, reference: d.reference } },
    update: data,
    create: { projectId, reference: d.reference, ...data },
    include: { _count: { select: { hardware: true } } },
  });
  if (door._count.hardware === 0 && d.hardware.length > 0) {
    await tx.doorHardware.createMany({
      data: d.hardware.map((h) => ({
        doorId: door.id,
        category: h.category,
        description: h.status === "unconfirmed" ? `${h.description} — to be confirmed` : h.description,
        quantityPerDoor: h.quantityPerDoor && h.quantityPerDoor > 0 ? h.quantityPerDoor : 1,
        verified: false,
      })),
    });
  }
}

/**
 * Approves ONE door of a draft (Reviewer). The other doors stay pending. When the last pending door is
 * approved the specification itself becomes approved. Never called automatically.
 */
export async function approveSingleDoor(actor: SessionUser, specId: string, reference: string, rawDraft: unknown) {
  assertCanApprove(actor.role);
  const draft = extractedDraftSchema.parse(rawDraft);
  const door = draft.doors.find((d) => d.reference === reference);
  if (!door) throw new DomainError("That door is not in the draft.", "not_found");
  assertDoorComplete(door);
  const spec = await loadEditableSpec(specId);
  if (spec.approvedRefs.includes(reference)) throw new DomainError(`${reference} is already approved.`, "conflict");

  return db.$transaction(async (tx) => {
    await upsertApprovedDoor(tx, spec.projectId, door);
    const approved = [...new Set([...spec.approvedRefs, reference])].filter((r) => draft.doors.some((d) => d.reference === r));
    const complete = draft.doors.every((d) => approved.includes(d.reference));
    await tx.specification.update({
      where: { id: specId },
      data: {
        parsedDraft: draft as Prisma.InputJsonValue,
        approvedRefs: approved,
        ...(complete ? { status: "APPROVED" as const, reviewerId: actor.id, reviewedAt: new Date(), reviewNote: null } : {}),
      },
    });
    await logActivity(tx, {
      projectId: spec.projectId,
      actorId: actor.id,
      type: complete ? "specification.approved" : "specification.door_approved",
      summary: complete
        ? `${actor.name} approved door ${reference} — the whole schedule is now approved (${draft.doors.length} door line(s))`
        : `${actor.name} approved door ${reference} (${approved.length} of ${draft.doors.length})`,
    });
    return { approved: approved.length, total: draft.doors.length, complete };
  });
}

/**
 * Approves every door that is still pending (Reviewer) and completes the specification.
 * Doors approved individually earlier are left untouched. Never called automatically.
 */
export async function approveSchedule(actor: SessionUser, specId: string, rawDraft: unknown) {
  assertCanApprove(actor.role);
  const draft = extractedDraftSchema.parse(rawDraft);
  assertScheduleComplete(draft);
  const spec = await loadEditableSpec(specId);
  const pending = draft.doors.filter((d) => !spec.approvedRefs.includes(d.reference));

  return db.$transaction(async (tx) => {
    for (const d of pending) await upsertApprovedDoor(tx, spec.projectId, d);
    await tx.specification.update({
      where: { id: specId },
      data: {
        parsedDraft: draft as Prisma.InputJsonValue,
        approvedRefs: draft.doors.map((d) => d.reference),
        status: "APPROVED",
        reviewerId: actor.id,
        reviewedAt: new Date(),
        reviewNote: null,
      },
    });
    await logActivity(tx, {
      projectId: spec.projectId,
      actorId: actor.id,
      type: "specification.approved",
      summary: `${actor.name} approved the reviewed schedule (${pending.length} remaining of ${draft.doors.length} door line(s))`,
    });
    return { doorCount: pending.length };
  });
}

export async function returnForChanges(actor: SessionUser, specId: string, note: string) {
  assertCanApprove(actor.role);
  const trimmed = note.trim();
  if (trimmed.length < 3) throw new DomainError("Add a short note explaining what needs to change.", "validation");
  const spec = await loadEditableSpec(specId);
  await db.$transaction(async (tx) => {
    await tx.specification.update({
      where: { id: specId },
      data: { status: "RETURNED", reviewerId: actor.id, reviewedAt: new Date(), reviewNote: trimmed.slice(0, 1000) },
    });
    await logActivity(tx, {
      projectId: spec.projectId,
      actorId: actor.id,
      type: "specification.returned",
      summary: `${actor.name} returned the specification draft for changes`,
    });
  });
}

export async function getLatestSpecification(projectId: string) {
  return db.specification.findFirst({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: { reviewer: { select: { name: true } } },
  });
}
