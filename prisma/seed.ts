/**
 * Idempotent seed — sample project data for local development. Safe to re-run: existing records are kept,
 * missing ones are created.
 */
import "dotenv/config";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { BOM_STARTER_COMPONENTS } from "../src/lib/bom-template";
import { calculateProjectCost } from "../src/lib/costing";
import { ruleBasedExtract } from "../src/lib/extraction/rule-extractor";
import { quotationFingerprint, quotationReference } from "../src/lib/quotation/service";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || "./storage");

export const SEED_PASSWORD = "Atome-Local-2026!";
export const FIXTURE_SPEC =
  "Level 1 corridor: Door D-101, 4 units, 2100mm high x 900mm wide, fire resistance noted as 60 minutes. Hinges required. Lockset and closer selections to be confirmed. Door D-102, 3 units, 2100 x 800mm, 30-minute requirement. Handle set not specified.";

const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

/** Minimal valid one-page PDF used as a placeholder drawing file. */
function makePdf(title: string, subtitle: string): Uint8Array {
  const content = [
    "0.45 0.04 0.72 rg 40 700 515 4 re f",
    "BT /F1 22 Tf 40 740 Td (" + title + ") Tj ET",
    "BT /F1 12 Tf 40 670 Td (" + subtitle + ") Tj ET",
    "BT /F1 10 Tf 40 640 Td (Preliminary drawing - issued for review.) Tj ET",
    "0.2 w 120 300 m 120 560 l 280 560 l 280 300 l S",
    "BT /F1 10 Tf 150 430 Td (D-101  2100 x 900) Tj ET",
  ].join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => (out += `${String(off).padStart(10, "0")} 00000 n \n`));
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

async function upsertUser(email: string, name: string, role: "ADMIN" | "REVIEWER") {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return existing;
  return db.user.create({ data: { email, name, role, passwordHash: await bcrypt.hash(SEED_PASSWORD, 10) } });
}

type DoorSeed = {
  reference: string;
  category: "FIRE_RATED" | "SMOKE_RATED" | "STANDARD";
  qty: number;
  heightMm: number;
  widthMm: number;
  fireRating: string | null;
  frameMaterial: string | null;
  notes?: string;
  reviewStatus: "DRAFT" | "APPROVED";
  hardware: { category: "HINGE" | "LOCKSET" | "HANDLE" | "CLOSER" | "SEAL"; description: string; quantityPerDoor: number }[];
};

async function seedDoors(projectId: string, doors: DoorSeed[]) {
  for (const d of doors) {
    const { hardware, ...fields } = d;
    const door = await db.door.upsert({
      where: { projectId_reference: { projectId, reference: d.reference } },
      update: {},
      create: { projectId, ...fields },
      include: { _count: { select: { hardware: true, bomLines: true } } },
    });
    if (door._count.hardware === 0) {
      await db.doorHardware.createMany({ data: hardware.map((h) => ({ doorId: door.id, ...h, verified: false })) });
    }
    if (door._count.bomLines === 0) {
      await db.bOMLine.createMany({
        data: BOM_STARTER_COMPONENTS.map((c, i) => ({
          doorId: door.id,
          componentName: c.componentName,
          qtyPerDoor: c.qtyPerDoor,
          unitCost: c.unitCost,
          notes: "Preliminary estimate",
          isEstimate: true,
          position: i,
        })),
      });
    }
  }
}

async function addActivityOnce(projectId: string, events: { type: string; summary: string; actorId: string; at: Date }[]) {
  if ((await db.activityEvent.count({ where: { projectId } })) > 0) return;
  await db.activityEvent.createMany({
    data: events.map((e) => ({ projectId, actorId: e.actorId, type: e.type, summary: e.summary, createdAt: e.at })),
  });
}

async function seedRevision(drawingId: string, projectRef: string, code: string, status: "APPROVED" | "UNDER_REVIEW", note: string, userId: string, reviewerId: string | null) {
  const existing = await db.drawingRevision.findUnique({ where: { drawingId_revisionCode: { drawingId, revisionCode: code } } });
  if (existing) return;
  const key = `drawings/seed/${projectRef}/door-schedule-plan-rev-${code.toLowerCase()}.pdf`;
  const bytes = makePdf(`Level 1 Door Plan - Rev ${code}`, `Project ${projectRef}`);
  await rm(path.join(STORAGE_DIR, key), { force: true });
  await mkdir(path.dirname(path.join(STORAGE_DIR, key)), { recursive: true });
  await writeFile(path.join(STORAGE_DIR, key), bytes);
  await db.drawingRevision.create({
    data: {
      drawingId,
      revisionCode: code,
      fileLocation: key,
      originalFileName: `level-1-door-plan-rev-${code.toLowerCase()}.pdf`,
      mimeType: "application/pdf",
      sizeBytes: bytes.byteLength,
      note,
      status,
      uploadedById: userId,
      reviewerId: status === "APPROVED" ? reviewerId : null,
      reviewedAt: status === "APPROVED" ? hoursAgo(30) : null,
      createdAt: code === "A" ? hoursAgo(72) : hoursAgo(20),
    },
  });
}

async function main() {
  const admin = await upsertUser("admin@atome.test", "Alex Admin", "ADMIN");
  const reviewer = await upsertUser("reviewer@atome.test", "Riley Reviewer", "REVIEWER");

  // --users-only: just the two accounts, for starting a completely empty workspace.
  if (process.argv.includes("--users-only")) {
    console.log("Seeded users only.");
    console.log(`  Reviewer: reviewer@atome.test / ${SEED_PASSWORD}`);
    console.log(`  Admin:    admin@atome.test / ${SEED_PASSWORD}`);
    return;
  }

  const buildGroup = await db.customer.upsert({
    where: { name: "Harbourline Construction Ltd" },
    update: {},
    create: { name: "Harbourline Construction Ltd", contactEmail: "procurement@harbourline.test", phone: "+1 512 555 0101" },
  });
  const interiors = await db.customer.upsert({
    where: { name: "Northgate Interiors Ltd" },
    update: {},
    create: { name: "Northgate Interiors Ltd", contactEmail: "projects@northgate.test", phone: "+1 303 555 0102" },
  });

  // ---------------------------------------------------------------- PRJ-1001
  const p1 = await db.project.upsert({
    where: { reference: "PRJ-1001" },
    update: {},
    create: {
      reference: "PRJ-1001",
      name: "Riverside Commercial Office",
      customerId: buildGroup.id,
      location: "Austin, TX",
      description: "Commercial office fit-out: corridor and meeting-room doors, Level 1.",
      startDate: daysFromNow(-14),
      targetDate: daysFromNow(21),
      status: "SPECIFICATION_REVIEW",
    },
  });

  await seedDoors(p1.id, [
    {
      reference: "D-101", category: "FIRE_RATED", qty: 4, heightMm: 2100, widthMm: 900,
      fireRating: "60-minute rating (as specified)", frameMaterial: "Timber leaf, steel frame",
      reviewStatus: "DRAFT",
      hardware: [
        { category: "HINGE", description: "Butt hinges, stainless", quantityPerDoor: 3 },
        { category: "LOCKSET", description: "Mortice lockset — selection to be confirmed", quantityPerDoor: 1 },
        { category: "CLOSER", description: "Overhead closer — selection to be confirmed", quantityPerDoor: 1 },
      ],
    },
    {
      reference: "D-102", category: "FIRE_RATED", qty: 3, heightMm: 2100, widthMm: 800,
      fireRating: "30-minute rating (as specified)", frameMaterial: "Timber leaf, timber frame",
      reviewStatus: "DRAFT",
      hardware: [
        { category: "HINGE", description: "Butt hinges, stainless", quantityPerDoor: 3 },
        { category: "HANDLE", description: "Lever handle set — not specified", quantityPerDoor: 1 },
        { category: "SEAL", description: "Perimeter seal set", quantityPerDoor: 1 },
      ],
    },
    {
      reference: "D-103", category: "SMOKE_RATED", qty: 2, heightMm: 2100, widthMm: 900,
      fireRating: null, frameMaterial: "Solid-core timber leaf", reviewStatus: "DRAFT",
      hardware: [
        { category: "HINGE", description: "Butt hinges", quantityPerDoor: 3 },
        { category: "SEAL", description: "Smoke seal set", quantityPerDoor: 1 },
      ],
    },
  ]);

  await db.projectCostEstimate.upsert({
    where: { projectId: p1.id },
    update: {},
    create: { projectId: p1.id, laborCostPerDoor: "120.00", markupPercent: "25.00", currency: "USD" },
  });

  if (!(await db.specification.findFirst({ where: { projectId: p1.id } }))) {
    await db.specification.create({
      data: {
        projectId: p1.id,
        sourceText: FIXTURE_SPEC,
        extractionMode: "RULE_BASED",
        parsedDraft: ruleBasedExtract(FIXTURE_SPEC) as object,
        status: "NEEDS_REVIEW",
        createdAt: hoursAgo(48),
      },
    });
  }

  const plan = await db.drawing.upsert({
    where: { projectId_title: { projectId: p1.id, title: "Level 1 Door Plan" } },
    update: {},
    create: { projectId: p1.id, title: "Level 1 Door Plan" },
  });
  await seedRevision(plan.id, "PRJ-1001", "A", "APPROVED", "Initial issue for review.", admin.id, reviewer.id);
  await seedRevision(plan.id, "PRJ-1001", "B", "UNDER_REVIEW", "Updated door swings after markup. Awaiting approval.", admin.id, null);

  await addActivityOnce(p1.id, [
    { type: "project.created", summary: "Project PRJ-1001 “Riverside Commercial Office” was created", actorId: admin.id, at: hoursAgo(96) },
    { type: "drawing.revision_uploaded", summary: "Drawing revision A uploaded (level-1-door-plan-rev-a.pdf)", actorId: admin.id, at: hoursAgo(72) },
    { type: "drawing.approved", summary: "Riley Reviewer approved revision A of “Level 1 Door Plan”", actorId: reviewer.id, at: hoursAgo(30) },
    { type: "specification.extracted", summary: "Rule-based extraction produced 2 draft door(s) for review", actorId: admin.id, at: hoursAgo(48) },
    { type: "drawing.revision_uploaded", summary: "Drawing revision B uploaded (level-1-door-plan-rev-b.pdf)", actorId: admin.id, at: hoursAgo(20) },
  ]);

  // ---------------------------------------------------------------- PRJ-1002
  const p2 = await db.project.upsert({
    where: { reference: "PRJ-1002" },
    update: {},
    create: {
      reference: "PRJ-1002",
      name: "North Quay Office Renovation",
      customerId: interiors.id,
      location: "Denver, CO",
      description: "Office renovation with an approved door schedule and a draft quotation.",
      startDate: daysFromNow(-30),
      targetDate: daysFromNow(45),
      status: "QUOTATION",
    },
  });

  await seedDoors(p2.id, [
    {
      reference: "N-201", category: "STANDARD", qty: 6, heightMm: 2040, widthMm: 820, fireRating: null,
      frameMaterial: "Hollow-core leaf, timber frame", reviewStatus: "APPROVED",
      hardware: [
        { category: "HINGE", description: "Butt hinges", quantityPerDoor: 3 },
        { category: "HANDLE", description: "Lever handle set", quantityPerDoor: 1 },
      ],
    },
    {
      reference: "N-202", category: "FIRE_RATED", qty: 2, heightMm: 2100, widthMm: 900,
      fireRating: "30-minute rating (as specified)", frameMaterial: "Timber leaf, steel frame", reviewStatus: "APPROVED",
      hardware: [
        { category: "HINGE", description: "Butt hinges, stainless", quantityPerDoor: 3 },
        { category: "CLOSER", description: "Overhead closer", quantityPerDoor: 1 },
      ],
    },
    {
      reference: "N-203", category: "SMOKE_RATED", qty: 1, heightMm: 2100, widthMm: 900, fireRating: null,
      frameMaterial: "Solid-core leaf", reviewStatus: "APPROVED",
      hardware: [{ category: "SEAL", description: "Smoke seal set", quantityPerDoor: 1 }],
    },
  ]);

  await db.projectCostEstimate.upsert({
    where: { projectId: p2.id },
    update: {},
    create: { projectId: p2.id, laborCostPerDoor: "110.00", markupPercent: "22.00", currency: "USD" },
  });

  if (!(await db.specification.findFirst({ where: { projectId: p2.id } }))) {
    const doors2 = await db.door.findMany({ where: { projectId: p2.id }, orderBy: { reference: "asc" } });
    await db.specification.create({
      data: {
        projectId: p2.id,
        sourceText: "North Quay renovation schedule: N-201 x6 standard, N-202 x2 fire-rated (30 minutes), N-203 x1 smoke-rated.",
        extractionMode: "RULE_BASED",
        parsedDraft: {
          doors: doors2.map((d) => ({
            reference: d.reference, category: d.category, quantity: d.qty, heightMm: d.heightMm, widthMm: d.widthMm,
            fireRating: d.fireRating, frameMaterial: d.frameMaterial, hardwareNotes: "", hardware: [], missingFields: [],
          })),
          ambiguities: [],
        },
        status: "APPROVED",
        reviewerId: reviewer.id,
        reviewedAt: hoursAgo(60),
        createdAt: hoursAgo(80),
      },
    });
  }

  // One local draft quotation (not synced, no Odoo id).
  const doors2 = await db.door.findMany({
    where: { projectId: p2.id },
    include: { bomLines: { orderBy: { position: "asc" } } },
    orderBy: { reference: "asc" },
  });
  const cost = calculateProjectCost(
    doors2.map((d) => ({ doorId: d.id, reference: d.reference, qty: d.qty, bom: d.bomLines.map((l) => ({ componentName: l.componentName, qtyPerDoor: l.qtyPerDoor.toString(), unitCost: l.unitCost.toString() })) })),
    { laborCostPerDoor: "110.00", markupPercent: "22.00" },
  );
  const qLines = doors2.map((d) => {
    const c = cost.doors.find((x) => x.doorId === d.id)!;
    return { doorId: d.id, doorCategory: d.category, description: `${d.reference}`, qty: d.qty, unitPrice: c.unitSellingPrice.toFixed(2) };
  });
  const key = quotationFingerprint(p2.id, "LOCAL", qLines);
  await db.quotation.upsert({
    where: { projectId_idempotencyKey: { projectId: p2.id, idempotencyKey: key } },
    update: {},
    create: {
      projectId: p2.id,
      reference: quotationReference("LOCAL", "PRJ-1002", key),
      status: "DRAFT",
      mode: "LOCAL",
      syncState: "NOT_SYNCED",
      idempotencyKey: key,
      subtotal: cost.saleTotal.toFixed(2),
      currency: "USD",
      createdById: admin.id,
      createdAt: hoursAgo(10),
      lines: { create: qLines.map((l) => ({ doorId: l.doorId, description: l.description, qty: l.qty, unitPrice: l.unitPrice, lineTotal: (Number(l.unitPrice) * l.qty).toFixed(2) })) },
    },
  });

  await addActivityOnce(p2.id, [
    { type: "project.created", summary: "Project PRJ-1002 “North Quay Office Renovation” was created", actorId: admin.id, at: hoursAgo(120) },
    { type: "specification.approved", summary: "Riley Reviewer approved the reviewed schedule (3 door line(s))", actorId: reviewer.id, at: hoursAgo(60) },
    { type: "costing.saved", summary: "Preliminary BOM and cost estimate saved", actorId: admin.id, at: hoursAgo(24) },
    { type: "quotation.created", summary: "Draft quotation created (local, not synced)", actorId: admin.id, at: hoursAgo(10) },
  ]);

  console.log("Seed complete.");
  console.log(`  Reviewer: reviewer@atome.test / ${SEED_PASSWORD}`);
  console.log(`  Admin:    admin@atome.test / ${SEED_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error("Seed failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
