import { randomUUID } from "node:crypto";
import { assertCanApprove, assertCanEdit, type AppRole } from "../auth/permissions";
import { DomainError } from "../errors";
import {
  assertEditable,
  assertReleasable,
  assertTransition,
  nextRevisionCode,
  validateUpload,
  type RevisionStatusValue,
} from "./rules";
import type { FileStorage } from "./storage";

export interface RevisionRecord {
  id: string;
  drawingId: string;
  revisionCode: string;
  fileLocation: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  note: string | null;
  status: RevisionStatusValue;
  reviewerId: string | null;
  reviewedAt: Date | null;
  releasedAt: Date | null;
  releasedById: string | null;
}

export interface NewRevisionData {
  drawingId: string;
  revisionCode: string;
  fileLocation: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  note: string | null;
  uploadedById: string;
}

/** Persistence port; Prisma implementation lives in the server actions layer. */
export interface DrawingRepo {
  listRevisionCodes(drawingId: string): Promise<string[]>;
  /** Must throw if (drawingId, revisionCode) already exists. */
  createRevision(data: NewRevisionData): Promise<RevisionRecord>;
  getRevision(id: string): Promise<RevisionRecord | null>;
  updateRevision(id: string, patch: Partial<Pick<RevisionRecord, "status" | "note" | "reviewerId" | "reviewedAt" | "releasedAt" | "releasedById">>): Promise<RevisionRecord>;
}

export interface DrawingDeps {
  repo: DrawingRepo;
  storage: FileStorage;
}

export interface Actor {
  id: string;
  role: AppRole;
}

export interface UploadedFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

/**
 * Adds a NEW revision. Existing revisions and their files are never touched:
 * the revision code is the next in sequence and the storage key is unique per upload.
 */
export async function addRevision(
  deps: DrawingDeps,
  input: { drawingId: string; projectId: string; file: UploadedFile; note: string | null; actor: Actor },
): Promise<RevisionRecord> {
  assertCanEdit(input.actor.role);
  const checked = validateUpload({
    fileName: input.file.name,
    mimeType: input.file.type,
    size: input.file.bytes.byteLength,
    head: input.file.bytes.subarray(0, 16),
  });

  const code = nextRevisionCode(await deps.repo.listRevisionCodes(input.drawingId));
  const key = `drawings/${input.projectId}/${input.drawingId}/${code}-${randomUUID()}.${checked.extension}`;

  await deps.storage.put(key, input.file.bytes);
  try {
    return await deps.repo.createRevision({
      drawingId: input.drawingId,
      revisionCode: code,
      fileLocation: key,
      originalFileName: checked.safeName,
      mimeType: checked.mimeType,
      sizeBytes: input.file.bytes.byteLength,
      note: input.note?.trim() || null,
      uploadedById: input.actor.id,
    });
  } catch (err) {
    await deps.storage.delete(key).catch(() => undefined); // no orphaned file if the DB write fails
    throw err instanceof DomainError
      ? err
      : new DomainError("Could not save the revision (another upload may have just created this revision code). Please retry.");
  }
}

async function mustGet(deps: DrawingDeps, id: string): Promise<RevisionRecord> {
  const rev = await deps.repo.getRevision(id);
  if (!rev) throw new DomainError("Revision not found.", "not_found");
  return rev;
}

export async function submitForReview(deps: DrawingDeps, revisionId: string, actor: Actor) {
  assertCanEdit(actor.role);
  const rev = await mustGet(deps, revisionId);
  assertTransition(rev.status, "UNDER_REVIEW");
  return deps.repo.updateRevision(revisionId, { status: "UNDER_REVIEW" });
}

export async function reviewRevision(
  deps: DrawingDeps,
  revisionId: string,
  decision: "APPROVED" | "REJECTED",
  actor: Actor,
  now: Date = new Date(),
) {
  assertCanApprove(actor.role);
  const rev = await mustGet(deps, revisionId);
  assertTransition(rev.status, decision);
  return deps.repo.updateRevision(revisionId, { status: decision, reviewerId: actor.id, reviewedAt: now });
}

/** Only an explicitly approved revision can be released. Never triggers anything in Odoo. */
export async function releaseForManufacturing(deps: DrawingDeps, revisionId: string, actor: Actor, now: Date = new Date()) {
  assertCanApprove(actor.role);
  const rev = await mustGet(deps, revisionId);
  assertReleasable(rev);
  return deps.repo.updateRevision(revisionId, { releasedAt: now, releasedById: actor.id });
}

export async function updateRevisionNote(deps: DrawingDeps, revisionId: string, note: string, actor: Actor) {
  assertCanEdit(actor.role);
  const rev = await mustGet(deps, revisionId);
  assertEditable(rev);
  return deps.repo.updateRevision(revisionId, { note: note.trim() || null });
}
