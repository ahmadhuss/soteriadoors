import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { getOdooConfig } from "../env";
import { DomainError } from "../errors";
import type { SessionUser } from "../auth/dal";
import { assertCanEdit } from "../auth/permissions";
import { calculateProjectCost } from "../costing";
import { DOOR_CATEGORY_LABEL } from "../domain";
import { dec, toFixed2 } from "../money";
import { isLiveConfigured, OdooClient } from "../odoo/client";
import {
  createDraftQuotation,
  DuplicateKeyError,
  reconcileQuotation,
  type QuotationDeps,
  type QuotationLineInput,
  type QuotationModeValue,
  type QuotationRecord,
  type QuotationStore,
} from "../quotation/service";
import { DEFAULT_LABOR_PER_DOOR, DEFAULT_MARKUP_PERCENT } from "../bom-template";
import { loadProductMap } from "./odoo-products";
import { getOdooSettings } from "./settings";
import { logActivity } from "./activity";

const toRecord = (q: Prisma.QuotationGetPayload<object>): QuotationRecord => ({
  id: q.id,
  projectId: q.projectId,
  reference: q.reference,
  mode: q.mode,
  status: q.status,
  syncState: q.syncState,
  odooModel: q.odooModel,
  odooOrderId: q.odooOrderId,
  externalReference: q.externalReference,
  lastSyncError: q.lastSyncError,
  lastSyncAt: q.lastSyncAt,
  subtotal: toFixed2(q.subtotal),
  idempotencyKey: q.idempotencyKey,
});

const prismaStore: QuotationStore = {
  async findByKey(projectId, key) {
    const q = await db.quotation.findUnique({ where: { projectId_idempotencyKey: { projectId, idempotencyKey: key } } });
    return q ? toRecord(q) : null;
  },
  async findById(id) {
    const q = await db.quotation.findUnique({ where: { id } });
    return q ? toRecord(q) : null;
  },
  async create(data) {
    try {
      const q = await db.quotation.create({
        data: {
          projectId: data.projectId,
          reference: data.reference,
          mode: data.mode,
          status: "PENDING",
          syncState: "NOT_SYNCED",
          idempotencyKey: data.idempotencyKey,
          subtotal: data.subtotal,
          currency: "USD",
          createdById: data.createdById,
          lines: {
            create: data.lines.map((l) => ({
              doorId: l.doorId,
              description: l.description,
              qty: l.qty,
              unitPrice: l.unitPrice,
              lineTotal: (Math.round(Number(l.unitPrice) * 100) * l.qty / 100).toFixed(2),
            })),
          },
        },
      });
      return toRecord(q);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new DuplicateKeyError();
      throw err;
    }
  },
  async update(id, patch) {
    return toRecord(await db.quotation.update({ where: { id }, data: patch }));
  },
};

export interface QuotationPreview {
  projectId: string;
  projectReference: string;
  customerName: string;
  customerOdooPartnerId: number | null;
  mode: QuotationModeValue;
  lines: (QuotationLineInput & { reference: string; lineTotal: string })[];
  subtotal: string;
  /** Reasons the quotation cannot be prepared yet. Empty means ready. */
  issues: string[];
  /** Doors left out because they are not approved yet. */
  excluded: { reference: string; reason: string }[];
}

export function currentMode(): QuotationModeValue {
  return isLiveConfigured(getOdooConfig()) ? "ODOO" : "LOCAL";
}

/** Everything is recomputed from the database — never from client-supplied numbers. */
export async function buildQuotationPreview(projectId: string): Promise<QuotationPreview | null> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      customer: true,
      costEstimate: true,
      doors: { include: { bomLines: { orderBy: { position: "asc" } } }, orderBy: { reference: "asc" } },
    },
  });
  if (!project) return null;

  // A quotation covers only APPROVED doors; the rest are listed as not included (partial approval).
  const approvedDoors = project.doors.filter((d) => d.reviewStatus === "APPROVED");
  const excluded = project.doors.filter((d) => d.reviewStatus !== "APPROVED").map((d) => ({ reference: d.reference, reason: "Not approved yet" }));

  const issues: string[] = [];
  if (project.doors.length === 0) issues.push("The project has no doors yet.");
  else if (approvedDoors.length === 0) issues.push("No doors are approved yet. Approve at least one door (in the specification review or on the Doors page) to quote it.");
  const noBom = approvedDoors.filter((d) => d.bomLines.length === 0);
  if (noBom.length) issues.push(`Add preliminary BOM components for: ${noBom.map((d) => d.reference).join(", ")}.`);
  // In Odoo mode every door category being quoted needs an Odoo product chosen on the Integrations page.
  if (currentMode() === "ODOO") {
    const map = await loadProductMap();
    const unmapped = [...new Set(approvedDoors.filter((d) => !map[d.category]).map((d) => DOOR_CATEGORY_LABEL[d.category]))];
    if (unmapped.length) issues.push(`No Odoo product is chosen for: ${unmapped.join(", ")}. An admin can choose it on the Integrations page.`);
  }
  if (!project.costEstimate) issues.push("Save the cost estimate (labor and markup) on the costing page.");

  const result = calculateProjectCost(
    approvedDoors.map((d) => ({
      doorId: d.id,
      reference: d.reference,
      qty: d.qty,
      bom: d.bomLines.map((l) => ({ componentName: l.componentName, qtyPerDoor: dec(l.qtyPerDoor), unitCost: dec(l.unitCost) })),
    })),
    {
      laborCostPerDoor: project.costEstimate?.laborCostPerDoor ?? DEFAULT_LABOR_PER_DOOR,
      markupPercent: project.costEstimate?.markupPercent ?? DEFAULT_MARKUP_PERCENT,
    },
  );

  const lines = approvedDoors.map((d) => {
    const cost = result.doors.find((r) => r.doorId === d.id)!;
    return {
      doorId: d.id,
      doorCategory: d.category,
      reference: d.reference,
      description: `${d.reference} — ${DOOR_CATEGORY_LABEL[d.category]}, ${d.heightMm} × ${d.widthMm} mm`,
      qty: d.qty,
      unitPrice: cost.unitSellingPrice.toFixed(2),
      lineTotal: cost.saleTotal.toFixed(2),
    };
  });

  return {
    projectId: project.id,
    projectReference: project.reference,
    customerName: project.customer.name,
    customerOdooPartnerId: project.customer.odooPartnerId,
    mode: currentMode(),
    lines,
    subtotal: result.saleTotal.toFixed(2),
    issues,
    excluded,
  };
}

async function buildDeps(mode: QuotationModeValue): Promise<QuotationDeps> {
  if (mode === "ODOO") return { store: prismaStore, odoo: new OdooClient({ ...getOdooConfig(), productMap: await loadProductMap(), allowCreateCustomer: (await getOdooSettings()).createCustomers }) };
  return { store: prismaStore };
}

export async function submitQuotation(actor: SessionUser, projectId: string) {
  assertCanEdit(actor.role);
  const preview = await buildQuotationPreview(projectId);
  if (!preview) throw new DomainError("Project not found.", "not_found");
  if (preview.issues.length) throw new DomainError(preview.issues[0], "not_ready");

  const outcome = await createDraftQuotation(await buildDeps(preview.mode), {
    projectId,
    projectReference: preview.projectReference,
    customerName: preview.customerName,
    customerOdooPartnerId: preview.customerOdooPartnerId,
    mode: preview.mode,
    lines: preview.lines.map(({ doorId, doorCategory, description, qty, unitPrice }) => ({ doorId, doorCategory, description, qty, unitPrice })),
    actorId: actor.id,
  });

  if (!outcome.duplicate) {
    await db.$transaction(async (tx) => {
      await tx.project.updateMany({ where: { id: projectId, status: { in: ["DRAFT", "SPECIFICATION_REVIEW"] } }, data: { status: "QUOTATION" } });
      await logActivity(tx, {
        projectId,
        actorId: actor.id,
        type: "quotation.created",
        summary: `Draft quotation ${outcome.quotation.reference} created (${outcome.quotation.mode === "LOCAL" ? "local, not synced" : outcome.quotation.syncState})`,
      });
    });
  }
  return outcome;
}

export async function reconcile(actor: SessionUser, quotationId: string) {
  assertCanEdit(actor.role);
  const q = await db.quotation.findUnique({ where: { id: quotationId } });
  if (!q) throw new DomainError("Quotation not found.", "not_found");
  const outcome = await reconcileQuotation(await buildDeps("ODOO"), quotationId);
  await logActivity(db, {
    projectId: q.projectId,
    actorId: actor.id,
    type: "quotation.reconciled",
    summary: `Quotation ${q.reference} reconciliation: ${outcome.message}`,
  });
  return outcome;
}

export async function listQuotations(projectId: string) {
  return db.quotation.findMany({
    where: { projectId },
    include: { lines: true, createdBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
}
