import { expect, test } from 'vitest';
import { createCatalogHandler } from '../src/mcp';
import { useTestCatalog } from './support/database';

const { service } = useTestCatalog();

test('plugin packaging verifies the real MCP server with read-only calls', async () => {
  const { verifyCatalog } = await import('../scripts/plugin/connection');
  const handler = createCatalogHandler(service, null, 'https://catalog.example/api/mcp');
  const invokedTools: string[] = [];
  await verifyCatalog(new URL('https://catalog.example/api/mcp'), async (input, init) => {
    const request = new Request(input, init);
    if (request.method === 'POST') {
      const message = await request.clone().json();
      if (message.method === 'tools/call') invokedTools.push(message.params.name);
    }
    return handler(request);
  });
  expect(invokedTools).toEqual(['list_game_listings']);
});
