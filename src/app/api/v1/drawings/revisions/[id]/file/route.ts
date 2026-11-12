import { apiRoute } from "@/lib/api/route";
import { readRevisionFile } from "@/lib/server/drawings";

/**
 * GET /api/v1/drawings/revisions/:id/file — authenticated download of ANY revision (old revisions
 * stay available). Files live in non-public storage and are only served here. On error the standard
 * JSON envelope is returned; on success the raw file with safe headers.
 */
export const GET = apiRoute<{ id: string }>({ auth: "read" }, async ({ req, params }) => {
  const { revision, data } = await readRevisionFile(params.id);
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  const safeName = revision.originalFileName.replace(/[^A-Za-z0-9._ ()-]/g, "_");
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": revision.mimeType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
});
