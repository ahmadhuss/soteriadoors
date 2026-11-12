/**
 * Shared API contracts (pure types — safe for client and server).
 * The REST routes under /api/v1 return these inside the standard response envelope, and the
 * axios services in src/services consume them.
 */
import type { ExtractedDraft } from "@/lib/extraction/schema";

export type { ExtractedDraft, ExtractedDoor, ExtractedHardware } from "@/lib/extraction/schema";
export type {
  DoorCategory,
  HardwareCategory,
  ProjectStatus,
  QuotationMode,
  QuotationStatus,
  ReviewStatus,
  RevisionStatus,
  Role,
  SpecificationStatus,
  SyncState,
  ExtractionMode,
} from "@/generated/prisma/enums";
import type {
  DoorCategory,
  ExtractionMode,
  HardwareCategory,
  ProjectStatus,
  QuotationMode,
  QuotationStatus,
  ReviewStatus,
  RevisionStatus,
  Role,
  SpecificationStatus,
  SyncState,
} from "@/generated/prisma/enums";

/* ------------------------------------------------------------------ envelope */

export interface ApiEnvelope<T = unknown> {
  http_status_code: number;
  status_code: number;
  status: string;
  status_message: "success" | "error";
  message: string;
  code: string;
  requestId: string;
  data?: T;
}

export interface Pagination {
  nextCursor: string | null;
  hasMore: boolean;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export interface ValidationFieldsData {
  fields: Record<string, string[]>;
}

/* ------------------------------------------------------------------ auth */

export interface SessionUserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface LoginInput {
  email: string;
  password: string;
}

/* ------------------------------------------------------------------ projects */

export interface ProjectSummaryDto {
  id: string;
  reference: string;
  name: string;
  customer: string;
  location: string | null;
  status: ProjectStatus;
  startDate: string | null;
  targetDate: string | null;
  doorLines: number;
  updatedAt: string;
}

export interface WorkflowSummaryDto {
  specification: { status: SpecificationStatus | null; extractionMode: ExtractionMode | null };
  doors: { total: number; approved: number; units: number };
  drawings: { total: number; approvedRevisions: number; releasedRevisions: number };
  costing: { saved: boolean; componentLines: number };
  quotations: { total: number; latestReference: string | null; latestSyncState: SyncState | null };
}

export interface ProjectDetailDto extends ProjectSummaryDto {
  description: string | null;
  customerEmail: string | null;
  workflow: WorkflowSummaryDto;
}

/** Form values; dates are YYYY-MM-DD strings. */
export interface ProjectInputDto {
  reference: string;
  name: string;
  customerName: string;
  location: string;
  description: string;
  startDate: string;
  targetDate: string;
  status: ProjectStatus;
}

export interface ProjectListParams {
  q?: string;
  status?: ProjectStatus | "";
  limit?: number;
  cursor?: string;
}

/* ------------------------------------------------------------------ dashboard */

export interface DashboardDto {
  counts: { totalProjects: number; activeProjects: number; pendingReviews: number; draftQuotations: number };
  statusBreakdown: { status: ProjectStatus; count: number }[];
  recentActivity: {
    id: string;
    projectId: string | null;
    projectReference: string | null;
    type: string;
    summary: string;
    actorName: string | null;
    createdAt: string;
  }[];
  upcoming: { id: string; reference: string; name: string; targetDate: string; status: ProjectStatus }[];
  projects: ProjectSummaryDto[];
}

/* ------------------------------------------------------------------ specifications */

export interface SpecificationDto {
  id: string;
  projectId: string;
  sourceText: string;
  extractionMode: ExtractionMode;
  extractionLabel: string;
  /** The AI model that produced the draft; null for rule-based extraction. */
  aiModel: string | null;
  /** Door marks of this draft that were approved individually. */
  approvedDoors: string[];
  status: SpecificationStatus;
  reviewNote: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  draft: ExtractedDraft;
}

/** How requirements are extracted: deterministic rules, or AI (function calling). */
export type ExtractionMethod = "rules" | "ai";

export interface ExtractionMethodsDto {
  rules: { available: true };
  ai: { available: boolean; model: string | null; fallbackModel: string | null };
}

/* ------------------------------------------------------------------ doors */

export interface HardwareDto {
  id: string;
  category: HardwareCategory;
  description: string;
  quantityPerDoor: number;
  verified: boolean;
}

export interface DoorDto {
  id: string;
  projectId: string;
  reference: string;
  category: DoorCategory;
  qty: number;
  heightMm: number;
  widthMm: number;
  fireRating: string | null;
  frameMaterial: string | null;
  notes: string | null;
  reviewStatus: ReviewStatus;
  hardware: HardwareDto[];
}

export interface HardwareInputDto {
  category: HardwareCategory;
  description: string;
  quantityPerDoor: number;
  verified: boolean;
}

export interface DoorInputDto {
  reference: string;
  category: DoorCategory;
  qty: number;
  heightMm: number;
  widthMm: number;
  fireRating: string;
  frameMaterial: string;
  notes: string;
  hardware: HardwareInputDto[];
}

/* ------------------------------------------------------------------ drawings */

export interface RevisionDto {
  id: string;
  drawingId: string;
  revisionCode: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  note: string | null;
  status: RevisionStatus;
  uploadedByName: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  releasedAt: string | null;
  releasedByName: string | null;
  createdAt: string;
}

export interface DrawingDto {
  id: string;
  projectId: string;
  title: string;
  doorReference: string | null;
  revisions: RevisionDto[];
}

/* ------------------------------------------------------------------ costing */

export interface BomLineDto {
  componentName: string;
  qtyPerDoor: string;
  unitCost: string;
  notes: string;
}

export interface CostingDoorDto {
  id: string;
  reference: string;
  category: DoorCategory;
  qty: number;
  heightMm: number;
  widthMm: number;
  reviewStatus: ReviewStatus;
  lines: BomLineDto[];
}

export interface CostingDto {
  laborCostPerDoor: string;
  markupPercent: string;
  currency: string;
  hasSavedEstimate: boolean;
  doors: CostingDoorDto[];
}

export interface CostingInputDto {
  laborCostPerDoor: string;
  markupPercent: string;
  doors: { doorId: string; lines: BomLineDto[] }[];
}

/* ------------------------------------------------------------------ quotations */

export interface QuotationPreviewDto {
  projectId: string;
  projectReference: string;
  customerName: string;
  mode: QuotationMode;
  lines: { doorId: string; reference: string; description: string; qty: number; unitPrice: string; lineTotal: string }[];
  subtotal: string;
  issues: string[];
  /** Doors not included because they are not approved yet. */
  excluded: { reference: string; reason: string }[];
}

export interface QuotationDto {
  id: string;
  projectId: string;
  reference: string;
  mode: QuotationMode;
  status: QuotationStatus;
  syncState: SyncState;
  odooModel: string | null;
  odooOrderId: number | null;
  subtotal: string;
  currency: string;
  lastSyncError: string | null;
  lastSyncAt: string | null;
  createdAt: string;
  createdByName: string | null;
  lines: { description: string; qty: number; unitPrice: string; lineTotal: string }[];
}

export interface CreateQuotationResultDto {
  quotation: QuotationDto;
  duplicate: boolean;
}

/* ------------------------------------------------------------------ integrations */

export interface IntegrationsDto {
  ai: { state: "Configured" | "Not configured"; model: string | null; fallbackModel: string | null };
  odoo: {
    mode: "Not connected" | "Live" | "Connection Error";
    detail: string;
    canTest: boolean;
  };
}

export interface OdooTestResultDto {
  ok: boolean;
  message: string;
}

/** A sellable Odoo product, as listed by the product picker. */
export interface OdooProductDto {
  id: number;
  name: string;
  code: string | null;
  price: string | null;
}

/** The Odoo product chosen for one door category (null = none chosen yet). */
export interface ProductMappingDto {
  category: DoorCategory;
  product: { id: number; name: string } | null;
}

export interface ProductMappingInputDto {
  mappings: { category: DoorCategory; product: { id: number; name: string } | null }[];
}

/** Odoo behaviour switches managed from the Integrations page. */
export interface OdooSettingsDto {
  /** When on, Atome creates the customer in Odoo if no customer with that name exists. */
  createCustomers: boolean;
}
