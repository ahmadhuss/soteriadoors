import "server-only";
import type { DashboardDto, ProjectDetailDto } from "@/contracts";
import { db } from "../db";
import { ACTIVE_PROJECT_STATUSES, PROJECT_STATUS_ORDER } from "../domain";
import { iso, toProjectSummary } from "./dto";

/** All counts come straight from the local database. */
export async function getDashboard(): Promise<DashboardDto> {
  const [total, active, pendingSpecs, pendingRevisions, draftQuotations, grouped, activity, upcoming, projects] = await Promise.all([
    db.project.count(),
    db.project.count({ where: { status: { in: ACTIVE_PROJECT_STATUSES } } }),
    db.specification.count({ where: { status: { in: ["NEEDS_REVIEW", "DRAFT_SAVED"] } } }),
    db.drawingRevision.count({ where: { status: "UNDER_REVIEW" } }),
    db.quotation.count({ where: { status: "DRAFT" } }),
    db.project.groupBy({ by: ["status"], _count: { _all: true } }),
    db.activityEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { project: { select: { reference: true } }, actor: { select: { name: true } } },
    }),
    db.project.findMany({
      where: { targetDate: { not: null }, status: { notIn: ["COMPLETED", "DISPATCHED"] } },
      orderBy: { targetDate: "asc" },
      take: 5,
    }),
    db.project.findMany({
      include: { customer: true, _count: { select: { doors: true } } },
      orderBy: { reference: "asc" },
      take: 6,
    }),
  ]);

  const byStatus = new Map(grouped.map((g) => [g.status, g._count._all]));
  return {
    counts: {
      totalProjects: total,
      activeProjects: active,
      // Pending reviews = specification drafts awaiting a reviewer + drawing revisions under review.
      pendingReviews: pendingSpecs + pendingRevisions,
      draftQuotations,
    },
    statusBreakdown: PROJECT_STATUS_ORDER.map((status) => ({ status, count: byStatus.get(status) ?? 0 })),
    recentActivity: activity.map((a) => ({
      id: a.id,
      projectId: a.projectId,
      projectReference: a.project?.reference ?? null,
      type: a.type,
      summary: a.summary,
      actorName: a.actor?.name ?? null,
      createdAt: a.createdAt.toISOString(),
    })),
    upcoming: upcoming.map((p) => ({
      id: p.id,
      reference: p.reference,
      name: p.name,
      targetDate: iso(p.targetDate)!,
      status: p.status,
    })),
    projects: projects.map(toProjectSummary),
  };
}

export async function getProjectDetail(id: string): Promise<ProjectDetailDto | null> {
  const p = await db.project.findUnique({
    where: { id },
    include: {
      customer: true,
      costEstimate: true,
      _count: { select: { doors: true } },
      specifications: { orderBy: { createdAt: "desc" }, take: 1 },
      doors: { select: { reviewStatus: true, qty: true, _count: { select: { bomLines: true } } } },
      drawings: { include: { revisions: { select: { status: true, releasedAt: true } } } },
      quotations: { orderBy: { createdAt: "desc" }, select: { reference: true, syncState: true } },
    },
  });
  if (!p) return null;

  const revisions = p.drawings.flatMap((d) => d.revisions);
  const latestQuotation = p.quotations[0];
  return {
    ...toProjectSummary(p),
    description: p.description,
    customerEmail: p.customer.contactEmail,
    workflow: {
      specification: {
        status: p.specifications[0]?.status ?? null,
        extractionMode: p.specifications[0]?.extractionMode ?? null,
      },
      doors: {
        total: p.doors.length,
        approved: p.doors.filter((d) => d.reviewStatus === "APPROVED").length,
        units: p.doors.reduce((n, d) => n + d.qty, 0),
      },
      drawings: {
        total: p.drawings.length,
        approvedRevisions: revisions.filter((r) => r.status === "APPROVED").length,
        releasedRevisions: revisions.filter((r) => r.releasedAt).length,
      },
      costing: { saved: Boolean(p.costEstimate), componentLines: p.doors.reduce((n, d) => n + d._count.bomLines, 0) },
      quotations: {
        total: p.quotations.length,
        latestReference: latestQuotation?.reference ?? null,
        latestSyncState: latestQuotation?.syncState ?? null,
      },
    },
  };
}
