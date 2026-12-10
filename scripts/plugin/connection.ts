import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { z } from 'zod';
import { expectedTools } from './contract';

export async function verifyCatalog(endpoint: URL, fetchImplementation: typeof fetch = fetch): Promise<void> {
  const client = new Client({ name: 'games-catalog-package-check', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(endpoint, {
    fetch: (url, init) => fetchImplementation(url, { ...init, redirect: 'error',
      signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(15000)]) }),
  });
  try {
    await client.connect(transport);
    const discovery = await client.listTools();
    const names = discovery.tools.map(tool => tool.name).sort();
    if (JSON.stringify(names) !== JSON.stringify([...expectedTools].sort()) || discovery.nextCursor) {
      throw new Error('Endpoint does not expose exactly the six Games Catalog tools.');
    }
    const result = await client.callTool({ name: 'list_game_listings', arguments: { page_size: 1 } });
    if (result.isError) throw new Error('Public catalog read failed; check database configuration and migrations.');
    z.object({ data: z.object({ listings: z.array(z.object({ id: z.uuid(), title: z.string() })), next_page: z.number().int().positive().nullable() }) })
      .parse(result.structuredContent);
  } finally { await client.close(); }
}
