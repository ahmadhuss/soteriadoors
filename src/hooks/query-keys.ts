/** Central TanStack Query key factory — keeps invalidation precise and typo-free. */
import type { ProjectListParams } from "@/contracts";

export const queryKeys = {
  session: ["session"] as const,
  dashboard: ["dashboard"] as const,
  integrations: ["integrations"] as const,
  productMapping: ["product-mapping"] as const,
  odooSettings: ["odoo-settings"] as const,
  odooProducts: (query: string) => ["odoo-products", query] as const,
  projects: {
    all: ["projects"] as const,
    list: (params: ProjectListParams) => ["projects", "list", params] as const,
    detail: (id: string) => ["projects", "detail", id] as const,
  },
  specification: (projectId: string) => ["specification", projectId] as const,
  extractionMethods: ["extraction-methods"] as const,
  doors: (projectId: string) => ["doors", projectId] as const,
  drawings: (projectId: string) => ["drawings", projectId] as const,
  costing: (projectId: string) => ["costing", projectId] as const,
  quotationPreview: (projectId: string) => ["quotation-preview", projectId] as const,
  quotations: (projectId: string) => ["quotations", projectId] as const,
};
