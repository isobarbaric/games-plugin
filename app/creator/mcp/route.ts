import { catalogService, hasCatalogDatabase } from '../../../src/catalog-runtime';
import { withCreator } from '../../../src/cloudflare-access';
import { createCatalogHandler } from '../../../src/mcp';

export const maxDuration = 30;
export async function POST(request: Request) {
  const resource = process.env.MCP_RESOURCE_URL;
  if (!resource || !hasCatalogDatabase()) return new Response('Catalog unavailable', {status:503});
  const origin = new URL(process.env.CREATOR_PORTAL_ORIGIN || resource).origin;
  if (request.headers.get('origin') !== origin) return new Response('Forbidden origin', {status:403});
  return withCreator(request, owner => createCatalogHandler(catalogService(), owner, resource)(request));
}
