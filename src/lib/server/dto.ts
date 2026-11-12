import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type {
  DoorDto,
  DrawingDto,
  ProjectSummaryDto,
  QuotationDto,
  SpecificationDto,
} from "@/contracts";
import { RULE_BASED_LABEL } from "../extraction/rule-extractor";
import { extractedDraftSchema } from "../extraction/schema";
import { toFixed2 } from "../money";

export const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

type ProjectWithCustomer = Prisma.ProjectGetPayload<{ include: { customer: true; _count: { select: { doors: true } } } }>;

export function toProjectSummary(p: ProjectWithCustomer): ProjectSummaryDto {
  return {
    id: p.id,
    reference: p.reference,
    name: p.name,
    customer: p.customer.name,
    location: p.location,
    status: p.status,
    startDate: iso(p.startDate),
    targetDate: iso(p.targetDate),
    doorLines: p._count.doors,
    updatedAt: p.updatedAt.toISOString(),
  };
}

type SpecWithReviewer = Prisma.SpecificationGetPayload<{ include: { reviewer: { select: { name: true } } } }>;

export function toSpecification(s: SpecWithReviewer): SpecificationDto {
  const parsed = extractedDraftSchema.safeParse(s.parsedDraft);
  return {
    id: s.id,
    projectId: s.projectId,
    sourceText: s.sourceText,
    extractionMode: s.extractionMode,
    aiModel: s.aiModel,
    approvedDoors: s.approvedRefs ?? [],
    extractionLabel: s.extractionMode === "RULE_BASED" ? RULE_BASED_LABEL : `AI-assisted extraction${s.aiModel ? ` (${s.aiModel})` : ""} — unverified draft`,
    status: s.status,
    reviewNote: s.reviewNote,
    reviewerName: s.reviewer?.name ?? null,
    reviewedAt: iso(s.reviewedAt),
    createdAt: s.createdAt.toISOString(),
    draft: parsed.success
      ? parsed.data
      : { doors: [], ambiguities: ["The stored draft could not be read; extract the specification again."] },
  };
}

type DoorWithHardware = Prisma.DoorGetPayload<{ include: { hardware: true } }>;

export function toDoor(d: DoorWithHardware): DoorDto {
  return {
    id: d.id,
    projectId: d.projectId,
    reference: d.reference,
    category: d.category,
    qty: d.qty,
    heightMm: d.heightMm,
    widthMm: d.widthMm,
    fireRating: d.fireRating,
    frameMaterial: d.frameMaterial,
    notes: d.notes,
    reviewStatus: d.reviewStatus,
    hardware: d.hardware.map((h) => ({
      id: h.id,
      category: h.category,
      description: h.description,
      quantityPerDoor: h.quantityPerDoor,
      verified: h.verified,
    })),
  };
}

type DrawingFull = Prisma.DrawingGetPayload<{
  include: {
    door: { select: { reference: true } };
    revisions: {
      include: {
        reviewer: { select: { name: true } };
        releasedBy: { select: { name: true } };
        uploadedBy: { select: { name: true } };
      };
    };
  };
}>;

export function toDrawing(d: DrawingFull): DrawingDto {
  return {
    id: d.id,
    projectId: d.projectId,
    title: d.title,
    doorReference: d.door?.reference ?? null,
    revisions: d.revisions.map((r) => ({
      id: r.id,
      drawingId: r.drawingId,
      revisionCode: r.revisionCode,
      originalFileName: r.originalFileName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      note: r.note,
      status: r.status,
      uploadedByName: r.uploadedBy?.name ?? null,
      reviewerName: r.reviewer?.name ?? null,
      reviewedAt: iso(r.reviewedAt),
      releasedAt: iso(r.releasedAt),
      releasedByName: r.releasedBy?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

type QuotationFull = Prisma.QuotationGetPayload<{ include: { lines: true; createdBy: { select: { name: true } } } }>;

export function toQuotation(q: QuotationFull): QuotationDto {
  return {
    id: q.id,
    projectId: q.projectId,
    reference: q.reference,
    mode: q.mode,
    status: q.status,
    syncState: q.syncState,
    odooModel: q.odooModel,
    odooOrderId: q.odooOrderId,
    subtotal: toFixed2(q.subtotal),
    currency: q.currency,
    lastSyncError: q.lastSyncError,
    lastSyncAt: iso(q.lastSyncAt),
    createdAt: q.createdAt.toISOString(),
    createdByName: q.createdBy?.name ?? null,
    lines: q.lines.map((l) => ({
      description: l.description,
      qty: l.qty,
      unitPrice: toFixed2(l.unitPrice),
      lineTotal: toFixed2(l.lineTotal),
    })),
  };
}
