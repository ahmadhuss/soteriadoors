import type {
  DoorCategory,
  HardwareCategory,
  ProjectStatus,
  QuotationMode,
  ReviewStatus,
  RevisionStatus,
  SpecificationStatus,
  SyncState,
} from "@/generated/prisma/enums";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export const TECHNICAL_DISCLAIMER =
  "Technical approval required; AI suggestions are not compliance certification.";

export const INDICATIVE_NOTE =
  "Ratings, hardware selections and costs shown here are indicative and unverified; they do not establish product certification.";

export const PROJECT_STATUS_ORDER: ProjectStatus[] = [
  "DRAFT",
  "SPECIFICATION_REVIEW",
  "QUOTATION",
  "APPROVED",
  "MANUFACTURING",
  "DISPATCHED",
  "COMPLETED",
];

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  DRAFT: "Draft",
  SPECIFICATION_REVIEW: "Specification Review",
  QUOTATION: "Quotation",
  APPROVED: "Approved",
  MANUFACTURING: "Manufacturing",
  DISPATCHED: "Dispatched",
  COMPLETED: "Completed",
};

export const PROJECT_STATUS_TONE: Record<ProjectStatus, Tone> = {
  DRAFT: "neutral",
  SPECIFICATION_REVIEW: "warning",
  QUOTATION: "info",
  APPROVED: "success",
  MANUFACTURING: "primary",
  DISPATCHED: "primary",
  COMPLETED: "success",
};

/** Statuses counted as "active" on the dashboard (everything not yet completed or still a bare draft). */
export const ACTIVE_PROJECT_STATUSES: ProjectStatus[] = [
  "SPECIFICATION_REVIEW",
  "QUOTATION",
  "APPROVED",
  "MANUFACTURING",
  "DISPATCHED",
];

export const DOOR_CATEGORY_LABEL: Record<DoorCategory, string> = {
  FIRE_RATED: "Fire-rated door",
  SMOKE_RATED: "Smoke-rated door",
  STANDARD: "Standard door",
  OTHER: "Other",
};

export const HARDWARE_CATEGORY_LABEL: Record<HardwareCategory, string> = {
  HINGE: "Hinge",
  LOCKSET: "Lockset",
  HANDLE: "Handle",
  CLOSER: "Closer",
  SEAL: "Seal",
  OTHER: "Other",
};

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
};

export const REVIEW_STATUS_TONE: Record<ReviewStatus, Tone> = {
  DRAFT: "warning",
  APPROVED: "success",
};

export const SPEC_STATUS_LABEL: Record<SpecificationStatus, string> = {
  NEEDS_REVIEW: "Needs Human Review",
  DRAFT_SAVED: "Draft Saved — Needs Human Review",
  APPROVED: "Approved",
  RETURNED: "Returned for Changes",
};

export const SPEC_STATUS_TONE: Record<SpecificationStatus, Tone> = {
  NEEDS_REVIEW: "warning",
  DRAFT_SAVED: "warning",
  APPROVED: "success",
  RETURNED: "danger",
};

export const REVISION_STATUS_LABEL: Record<RevisionStatus, string> = {
  DRAFT: "Draft",
  UNDER_REVIEW: "Under Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const REVISION_STATUS_TONE: Record<RevisionStatus, Tone> = {
  DRAFT: "neutral",
  UNDER_REVIEW: "info",
  APPROVED: "success",
  REJECTED: "danger",
};

export const SYNC_STATE_LABEL: Record<SyncState, string> = {
  NOT_SYNCED: "Not synced",
  SYNCED: "Synced to Odoo",
  FAILED: "Sync failed",
  NEEDS_RECONCILIATION: "Needs reconciliation",
};

export const SYNC_STATE_TONE: Record<SyncState, Tone> = {
  NOT_SYNCED: "warning",
  SYNCED: "success",
  FAILED: "danger",
  NEEDS_RECONCILIATION: "danger",
};

export const QUOTATION_MODE_LABEL: Record<QuotationMode, string> = {
  LOCAL: "Local draft",
  ODOO: "Odoo",
};

export const DOOR_CATEGORIES = Object.keys(DOOR_CATEGORY_LABEL) as DoorCategory[];
export const HARDWARE_CATEGORIES = Object.keys(HARDWARE_CATEGORY_LABEL) as HardwareCategory[];

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", { day: "2-digit", month: "short", year: "numeric" }).format(
    typeof d === "string" ? new Date(d) : d,
  );
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(typeof d === "string" ? new Date(d) : d);
}
