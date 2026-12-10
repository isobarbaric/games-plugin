import { withCreator } from '../../../src/cloudflare-access';
import { readCatalogHtml } from '../../../src/catalog-ui';

export function GET(request: Request) {
  return withCreator(request, async () => new Response(await readCatalogHtml(), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer' },
  }));
}
