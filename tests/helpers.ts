import { randomUUID } from "node:crypto";
import type { FileStorage } from "@/lib/drawings/storage";
import type { DrawingRepo, RevisionRecord } from "@/lib/drawings/service";
import { DuplicateKeyError, type QuotationRecord, type QuotationStore } from "@/lib/quotation/service";

export class MemoryStorage implements FileStorage {
  files = new Map<string, Uint8Array>();
  async put(key: string, data: Uint8Array) {
    if (this.files.has(key)) throw new Error("exists");
    this.files.set(key, data);
  }
  async get(key: string) {
    const f = this.files.get(key);
    if (!f) throw new Error("missing");
    return Buffer.from(f);
  }
  async delete(key: string) {
    this.files.delete(key);
  }
}

export class MemoryDrawingRepo implements DrawingRepo {
  revisions: RevisionRecord[] = [];
  async listRevisionCodes(drawingId: string) {
    return this.revisions.filter((r) => r.drawingId === drawingId).map((r) => r.revisionCode);
  }
  async createRevision(d: Parameters<DrawingRepo["createRevision"]>[0]) {
    if (this.revisions.some((r) => r.drawingId === d.drawingId && r.revisionCode === d.revisionCode)) {
      throw new Error("unique violation");
    }
    const rec: RevisionRecord = {
      id: randomUUID(),
      drawingId: d.drawingId,
      revisionCode: d.revisionCode,
      fileLocation: d.fileLocation,
      originalFileName: d.originalFileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      note: d.note,
      status: "DRAFT",
      reviewerId: null,
      reviewedAt: null,
      releasedAt: null,
      releasedById: null,
    };
    this.revisions.push(rec);
    return rec;
  }
  async getRevision(id: string) {
    return this.revisions.find((r) => r.id === id) ?? null;
  }
  async updateRevision(id: string, patch: Partial<RevisionRecord>) {
    const r = this.revisions.find((x) => x.id === id)!;
    Object.assign(r, patch);
    return r;
  }
}

export class MemoryQuotationStore implements QuotationStore {
  rows: QuotationRecord[] = [];
  async findByKey(projectId: string, key: string) {
    return this.rows.find((r) => r.projectId === projectId && r.idempotencyKey === key) ?? null;
  }
  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null;
  }
  async create(d: Parameters<QuotationStore["create"]>[0]) {
    if (this.rows.some((r) => r.projectId === d.projectId && r.idempotencyKey === d.idempotencyKey)) {
      throw new DuplicateKeyError();
    }
    const rec: QuotationRecord = {
      id: randomUUID(),
      projectId: d.projectId,
      reference: d.reference,
      mode: d.mode,
      status: "PENDING",
      syncState: "NOT_SYNCED",
      odooModel: null,
      odooOrderId: null,
      externalReference: null,
      lastSyncError: null,
      lastSyncAt: null,
      subtotal: d.subtotal,
      idempotencyKey: d.idempotencyKey,
    };
    this.rows.push(rec);
    return rec;
  }
  async update(id: string, patch: Partial<QuotationRecord>) {
    const r = this.rows.find((x) => x.id === id)!;
    Object.assign(r, patch);
    return r;
  }
}

export const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 1, 2, 3]);
export const pdfFile = (name = "plan.pdf", extra = 0) => ({
  name,
  type: "application/pdf",
  bytes: new Uint8Array([...PDF_BYTES, ...new Array(extra).fill(7)]),
});
export const REVIEWER = { id: "u-rev", role: "REVIEWER" as const };
export const ADMIN = { id: "u-admin", role: "ADMIN" as const };
