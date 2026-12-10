import { expect, test } from 'vitest';
import { createCatalogHandler } from '../src/mcp';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { service } = useTestCatalog();

async function rpc(owner: string | null, method: string, params: object) {
  const handler = createCatalogHandler(service, owner, 'https://catalog.example/api/mcp');
  const response = await handler(new Request('https://catalog.example/api/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-03-26' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }));
  const body = await response.text();
  const data = body.split('\n').find(line => line.startsWith('data: '));
  return JSON.parse(data ? data.slice(6) : body);
}

test('HTTP MCP discovers exactly six tools and validates tool calls', async () => {
  const tools = await rpc(null, 'tools/list', {});
  expect(tools.result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
    'create_game_listing', 'get_game_listing', 'list_game_listings', 'publish_game_listing', 'unpublish_game_listing', 'update_game_listing',
  ]);
  const denied = await rpc(null, 'tools/call', { name: 'create_game_listing', arguments: draft(), _meta: { 'openai/subject': 'forged' } });
  expect(denied.result.isError).toBe(true);
  expect(denied.result._meta['mcp/www_authenticate']).toHaveLength(1);
  const created = await rpc('mcp-owner', 'tools/call', { name: 'create_game_listing', arguments: draft() });
  expect(created.result.structuredContent.data.owner_id).toBe('mcp-owner');
  const invalid = await rpc('mcp-owner', 'tools/call', { name: 'create_game_listing', arguments: { ...draft(), play_mode: 'unknown' } });
  expect(invalid.result?.isError || invalid.error).toBeTruthy();
});

