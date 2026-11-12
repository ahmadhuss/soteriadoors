import { apiRoute, ok, readJson } from "@/lib/api/route";
import { getProductMappings, saveProductMappings } from "@/lib/server/odoo-products";

/** GET /api/v1/odoo/product-mapping — the Odoo product chosen for each door category. */
export const GET = apiRoute({ auth: "read" }, async () => ok("Product mapping retrieved successfully", "PRODUCT_MAPPING_RETRIEVED", await getProductMappings()));

/** PUT /api/v1/odoo/product-mapping — Admin-only. */
export const PUT = apiRoute({ auth: "configure" }, async ({ req, user }) => {
  await saveProductMappings(user!, await readJson(req));
  return ok("Product mapping saved", "PRODUCT_MAPPING_SAVED", await getProductMappings());
});
