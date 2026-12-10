import { readCatalogHtml } from "../../src/catalog-ui";
export const runtime = "nodejs";
export async function GET() {
  if (process.env.CATALOG_PREVIEW !== "1")
    return new Response("Not found", { status: 404 });
  return new Response(await readCatalogHtml(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
