import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { getStorageDir } from "../env";
import { DomainError } from "../errors";
import type { SessionUser } from "../auth/dal";
import { assertCanEdit } from "../auth/permissions";
import {
  addRevision,
  releaseForManufacturing,
  reviewRevision,
  submitForReview,
  type DrawingDeps,
  type DrawingRepo,
  type RevisionRecord,
} from "../drawings/service";
import { LocalFileStorage } from "../drawings/storage";
import { logActivity } from "./activity";

const toRecord = (r: Prisma.DrawingRevisionGetPayload<object>): RevisionRecord => ({
  id: r.id,
  drawingId: r.drawingId,
  revisionCode: r.revisionCode,
  fileLocation: r.fileLocation,
  originalFileName: r.originalFileName,
  mimeType: r.mimeType,
  sizeBytes: r.sizeBytes,
  note: r.note,
  status: r.status,
  reviewerId: r.reviewerId,
  reviewedAt: r.reviewedAt,
  releasedAt: r.releasedAt,
  releasedById: r.releasedById,
});

const prismaRepo: DrawingRepo = {
  async listRevisionCodes(drawingId) {
    const rows = await db.drawingRevision.findMany({ where: { drawingId }, select: { revisionCode: true } });
    return rows.map((r) => r.revisionCode);
  },
  async createRevision(data) {
    // The (drawingId, revisionCode) unique index guards against concurrent uploads.
    return toRecord(await db.drawingRevision.create({ data }));
  },
  async getRevision(id) {
    const r = await db.drawingRevision.findUnique({ where: { id } });
    return r ? toRecord(r) : null;
  },
  async updateRevision(id, patch) {
    return toRecord(await db.drawingRevision.update({ where: { id }, data: patch }));
  },
};

export const storage = new LocalFileStorage(getStorageDir());
const deps: DrawingDeps = { repo: prismaRepo, storage };

const uploadSchema = z.object({
  projectId: z.string().min(1),
  drawingId: z.string().optional(),
  title: z.string().trim().max(120).optional(),
  doorId: z.string().optional(),
  note: z.string().trim().max(500).optional(),
});

export async function uploadRevision(actor: SessionUser, raw: unknown, file: File) {
  assertCanEdit(actor.role);
  const input = uploadSchema.parse(raw);
  const project = await db.project.findUnique({ where: { id: input.projectId } });
  if (!project) throw new DomainError("Project not found.", "not_found");

  let drawingId = input.drawingId || undefined;
  let createdDrawingId: string | null = null;

  if (drawingId) {
    const d = await db.drawing.findUnique({ where: { id: drawingId } });
    if (!d || d.projectId !== project.id) throw new DomainError("Drawing not found.", "not_found");
  } else {
    if (!input.title || input.title.length < 2) throw new DomainError("Give the new drawing a title.", "validation");
    if (input.doorId) {
      const door = await db.door.findUnique({ where: { id: input.doorId } });
      if (!door || door.projectId !== project.id) throw new DomainError("Door not found in this project.", "not_found");
    }
    try {
      const created = await db.drawing.create({
        data: { projectId: project.id, title: input.title, doorId: input.doorId || null },
      });
      drawingId = created.id;
      createdDrawingId = created.id;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new DomainError("A drawing with that title already exists — pick it to add a new revision.", "conflict");
      }
      throw err;
    }
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rev = await addRevision(deps, {
      drawingId: drawingId!,
      projectId: project.id,
      file: { name: file.name, type: file.type, bytes },
      note: input.note ?? null,
      actor,
    });
    await logActivity(db, {
      projectId: project.id,
      actorId: actor.id,
      type: "drawing.revision_uploaded",
      summary: `Drawing revision ${rev.revisionCode} uploaded (${rev.originalFileName})`,
    });
    return rev;
  } catch (err) {
    if (createdDrawingId) await db.drawing.delete({ where: { id: createdDrawingId } }).catch(() => undefined);
    throw err;
  }
}

async function projectOf(revisionId: string) {
  const r = await db.drawingRevision.findUnique({ where: { id: revisionId }, include: { drawing: true } });
  if (!r) throw new DomainError("Revision not found.", "not_found");
  return r;
}

export async function submitRevision(actor: SessionUser, revisionId: string) {
  const r = await projectOf(revisionId);
  await submitForReview(deps, revisionId, actor);
  await logActivity(db, {
    projectId: r.drawing.projectId,
    actorId: actor.id,
    type: "drawing.submitted",
    summary: `Revision ${r.revisionCode} of “${r.drawing.title}” submitted for review`,
  });
}

export async function decideRevision(actor: SessionUser, revisionId: string, decision: "APPROVED" | "REJECTED") {
  const r = await projectOf(revisionId);
  await reviewRevision(deps, revisionId, decision, actor);
  await logActivity(db, {
    projectId: r.drawing.projectId,
    actorId: actor.id,
    type: decision === "APPROVED" ? "drawing.approved" : "drawing.rejected",
    summary: `${actor.name} ${decision === "APPROVED" ? "approved" : "rejected"} revision ${r.revisionCode} of “${r.drawing.title}”`,
  });
}

/** Marks an approved revision as released. Does NOT create anything in Odoo. */
export async function releaseRevision(actor: SessionUser, revisionId: string) {
  const r = await projectOf(revisionId);
  await releaseForManufacturing(deps, revisionId, actor);
  await logActivity(db, {
    projectId: r.drawing.projectId,
    actorId: actor.id,
    type: "drawing.released",
    summary: `Revision ${r.revisionCode} of “${r.drawing.title}” released for manufacturing`,
  });
}

export async function listDrawings(projectId: string) {
  return db.drawing.findMany({
    where: { projectId },
    include: {
      door: { select: { reference: true } },
      revisions: {
        orderBy: { createdAt: "desc" },
        include: {
          reviewer: { select: { name: true } },
          releasedBy: { select: { name: true } },
          uploadedBy: { select: { name: true } },
        },
      },
    },
    orderBy: { title: "asc" },
  });
}

/** For the authenticated download route. */
export async function readRevisionFile(revisionId: string) {
  const r = await db.drawingRevision.findUnique({ where: { id: revisionId } });
  if (!r) throw new DomainError("Revision not found.", "not_found");
  const data = await storage.get(r.fileLocation).catch(() => {
    throw new DomainError("The stored file is missing.", "not_found");
  });
  return { revision: r, data };
}
