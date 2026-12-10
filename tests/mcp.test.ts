import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { POST } from '../app/api/mcp/route';
import { withCatalog } from '../src/catalog-runtime';
import { ListingService } from '../src/service';
import { expect, test, vi } from 'vitest';
import { createCatalogHandler } from '../src/mcp';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { service, database } = useTestCatalog();

async function rpc(owner: string | null, method: string, params: object) {
  const handler = createCatalogHandler(service, owner, 'https://catalog.example/api/mcp');
  return requestRpc(handler, method, params);
}

async function requestRpc(handler: (request: Request) => Promise<Response>, method: string, params: object) {
  const response = await handler(new Request('https://catalog.example/api/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-03-26' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }));
  const body = await response.text();
  const data = body.split('\n').find(line => line.startsWith('data: '));
  return JSON.parse(data ? data.slice(6) : body);
}

test('HTTP MCP discovers the catalog and upload tools and validates tool calls', async () => {
  const tools = await rpc(null, 'tools/list', {});
  expect(tools.result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
    'complete_game_upload', 'create_game', 'get_game', 'list_games', 'prepare_game_upload', 'publish_game', 'unpublish_game', 'update_game',
  ]);
  const denied = await rpc(null, 'tools/call', { name: 'create_game', arguments: draft(), _meta: { 'openai/subject': 'forged' } });
  expect(denied.result.isError).toBe(true);
  expect(denied.result._meta['mcp/www_authenticate']).toHaveLength(1);
  const created = await rpc('mcp-owner', 'tools/call', { name: 'create_game', arguments: draft() });
  expect(created.result.structuredContent.data.owner_id).toBe('mcp-owner');
  const invalid = await rpc('mcp-owner', 'tools/call', { name: 'create_game', arguments: { ...draft(), play_mode: 'unknown' } });
  expect(invalid.result?.isError || invalid.error).toBeTruthy();
});

test('catalog advertises sidebar and conversation entrypoints and serves a self-contained MCP app', async () => {
  const tools = await rpc(null, 'tools/list', {});
  const list = tools.result.tools.find((tool: { name: string }) => tool.name === 'list_games');
  expect(list.title).toBe('Sidequest');
  expect(list.icons.map((icon: { theme: string }) => icon.theme)).toEqual(['light', 'dark']);
  expect(list.icons[0].src).toMatch(/^data:image\/svg\+xml;base64,/);
  expect(list._meta['openai/ui'].entrypoints).toEqual([{ type: 'global' }, { type: 'thread' }]);
  expect(list._meta.ui.resourceUri).toBe('ui://sidequest/browse');
  const resource = await rpc(null, 'resources/read', { uri: list._meta.ui.resourceUri });
  expect(resource.result.contents[0].mimeType).toBe('text/html;profile=mcp-app');
  expect(resource.result.contents[0].text).toContain('<title>Sidequest</title>');
  expect(resource.result.contents[0]._meta.ui.csp.connectDomains).toEqual([]);
  expect(resource.result.contents[0]._meta.ui.csp.resourceDomains).toEqual(['https://catalog.example']);
  for (const uri of ['ui://sidequest/browse-v5', 'ui://sidequest/browse-v6']) {
    const previous = await rpc(null, 'resources/read', { uri });
    expect(previous.result.contents[0]).toEqual({ ...resource.result.contents[0], uri });
  }
  const emptyInput = await rpc(null, 'tools/call', { name: 'list_games', arguments: {} });
  expect(emptyInput.result.isError).not.toBe(true);
});

test('open catalog accepts anonymous editing and uploads for existing and new listings', async () => {
  vi.stubEnv('CATALOG_EDITING', 'open');
  vi.stubEnv('MCP_RESOURCE_URL', 'https://catalog.example/api/mcp');
  try {
    const objects = new Map<string, Buffer>();
    const catalog = new ListingService(database, () => ({
      async uploadUrl(key) { return key; },
      async read(key) { return objects.get(key)!; },
      async put(key, _mime, bytes) { objects.set(key, bytes); },
    }));
    async function call(name: string, args: object) {
      const reply = await withCatalog(catalog, () => requestRpc(POST, 'tools/call', { name, arguments: args }));
      expect(reply.result.isError).not.toBe(true);
      return reply.result.structuredContent.data;
    }
    const old = await catalog.create(draft(), 'previous-creator');
    const created = await call('create_game', draft({ title: 'Quiz Pop!' }));
    expect(created.status).toBe('draft');
    expect((await call('list_games', { owned_only: true })).listings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: old.id }), expect.objectContaining({ id: created.id }),
    ]));
    const edited = await call('update_game', { id: old.id, expected_version: old.version, changes: {description: 'Party trivia'} });
    const bytes = readFileSync(new URL('../games/quiz-pop/1/quiz-pop.html', import.meta.url));
    const upload = await call('prepare_game_upload', { game_id: old.id, sha256: createHash('sha256').update(bytes).digest('hex'),
      asset: { role: 'cartridge', content_type: 'text/html', size_bytes: bytes.length, min_players: 1, max_players: 4 } });
    objects.set(upload.url, bytes);
    const attached = await call('complete_game_upload', {game_id: old.id, upload_id: upload.upload_id, expected_version: edited.version});
    const published = await call('publish_game', {id: old.id, expected_version: attached.version});
    expect((await call('get_game', { id: old.id })).status).toBe('published');
    expect((await call('unpublish_game', {id: old.id, expected_version: published.version})).status).toBe('unpublished');
  } finally { vi.unstubAllEnvs(); }
});
