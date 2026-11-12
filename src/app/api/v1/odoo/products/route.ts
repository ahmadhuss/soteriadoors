import { apiRoute, ok } from "@/lib/api/route";
import { searchOdooProducts } from "@/lib/server/odoo-products";

/** GET /api/v1/odoo/products?q= — Admin-only search of sellable products in the connected Odoo. */
export const GET = apiRoute({ auth: "configure" }, async ({ req, user }) => {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  return ok("Products retrieved successfully", "ODOO_PRODUCTS_RETRIEVED", await searchOdooProducts(user!, q));
});
