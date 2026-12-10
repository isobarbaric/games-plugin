import { catalogService } from '../../../src/catalog-runtime';
import { createCatalogHandler } from '../../../src/mcp';
import { authenticate, authConfigFromEnvironment } from '../../../src/auth';

export const runtime = 'nodejs';
export const maxDuration = 30;
let authConfig: ReturnType<typeof authConfigFromEnvironment> | undefined;

export async function POST(request: Request): Promise<Response> {
  const resourceUrl = process.env.MCP_RESOURCE_URL;
  const connectionString = process.env.DATABASE_URL;
  if (!resourceUrl || !connectionString) return Response.json({ error: 'Server not configured' }, { status: 503 });
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(resourceUrl).origin) return new Response('Forbidden origin', { status: 403 });
  if (authConfig === undefined) authConfig = authConfigFromEnvironment();
  let owner: string | null;
  try { owner = await authenticate(request, authConfig); }
  catch {
    return Response.json({ error: 'Invalid authentication' }, { status: 401,
      headers: { 'WWW-Authenticate': `Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource', resourceUrl)}"` } });
  }
  const response = await createCatalogHandler(catalogService(), owner, resourceUrl)(request);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
