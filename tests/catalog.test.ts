import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, afterAll, expect, test } from 'vitest';
import { SignJWT, generateKeyPair, exportJWK, createLocalJWKSet } from 'jose';
import { migrate } from '../src/migrations';
import { ListingService } from '../src/service';
import { createCatalogHandler } from '../src/mcp';
import { authenticate } from '../src/auth';
import type { Database } from '../src/database';
import { PlayMode, type CreateInput } from '../src/model';

const pg = new PGlite();
const database: Database = {
  query: async (sql, values) => values ? pg.query(sql, values) : (await pg.exec(sql)).at(-1) ?? { rows: [] },
  transaction: work => pg.transaction(tx => work({ query: async (sql, values) => values ? tx.query(sql, values) : (await tx.exec(sql)).at(-1) ?? { rows: [] } })),
};
const service = new ListingService(database);
const draft = (overrides: Partial<CreateInput> = {}): CreateInput => ({ title: 'Chess', play_mode: PlayMode.Multiplayer, request_key: randomUUID(), ...overrides });
beforeAll(async () => { await migrate(database); }, 30000);
afterAll(async () => { await pg.close(); });

test('migration is repeatable and constraints survive direct SQL callers', async () => {
  await migrate(database);
  expect((await database.query('SELECT * FROM schema_migrations')).rows).toHaveLength(1);
  await expect(database.query(`INSERT INTO game_listings (id,owner_id,title,play_mode) VALUES ($1,'alice','Bad','three')`, [randomUUID()])).rejects.toThrow();
  await expect(database.query(`INSERT INTO game_listings (id,owner_id,title,play_mode,status) VALUES ($1,'alice','Bad','solo','published')`, [randomUUID()])).rejects.toThrow();
});

test('ownership, lifecycle, no-op and stale edits are enforced', async () => {
  const listing = await service.create(draft(), 'alice');
  expect(listing).toMatchObject({ status: 'draft', version: 1, tags: [], description: null });
  await expect(service.get(listing.id, 'bob')).rejects.toMatchObject({ code: 'not_found' });
  await expect(service.update({ id: listing.id, expected_version: 1, changes: { title: 'Stolen' } }, 'bob')).rejects.toMatchObject({ code: 'not_found' });
  await expect(service.publish({ id: listing.id, expected_version: 1 }, 'alice')).rejects.toMatchObject({ code: 'validation_error' });
  await expect(service.unpublish({ id: listing.id, expected_version: 1 }, 'alice')).rejects.toMatchObject({ code: 'invalid_transition' });
  const edited = await service.update({ id: listing.id, expected_version: 1, changes: { description: 'Move pieces.', tags: [' Board ', 'board'] } }, 'alice');
  expect(edited.version).toBe(2);
  expect(edited.tags).toEqual(['board']);
  await expect(service.update({ id: listing.id, expected_version: 1, changes: { title: 'Stale' } }, 'alice')).rejects.toMatchObject({ code: 'conflict' });
  const published = await service.publish({ id: listing.id, expected_version: 2 }, 'alice');
  expect((await service.get(listing.id, null)).status).toBe('published');
  expect((await service.publish({ id: listing.id, expected_version: 2 }, 'alice')).version).toBe(published.version);
  await expect(service.update({ id: listing.id, expected_version: 3, changes: { description: null } }, 'alice')).rejects.toMatchObject({ code: 'validation_error' });
  await service.unpublish({ id: listing.id, expected_version: 3 }, 'alice');
  await expect(service.get(listing.id, null)).rejects.toMatchObject({ code: 'not_found' });
  expect((await service.get(listing.id, 'alice')).version).toBe(4);
});

test('create retries are owner-scoped and payload-bound', async () => {
  const input = draft();
  const first = await service.create(input, 'retry-owner');
  expect((await service.create(input, 'retry-owner')).id).toBe(first.id);
  await expect(service.create({ ...input, title: 'Different' }, 'retry-owner')).rejects.toMatchObject({ code: 'conflict' });
  expect((await service.create(input, 'other-owner')).id).not.toBe(first.id);
  await expect(service.create(input, null)).rejects.toMatchObject({ code: 'unauthenticated' });
  const forgedInput = { ...input, owner_id: 'forged' };
  await expect(service.create(forgedInput, 'retry-owner')).rejects.toThrow();
});

test('list search and cursor pagination never expose private records', async () => {
  const owner = randomUUID();
  for (let i = 0; i < 4; i++) {
    const row = await service.create(draft({ title: `Needle ${i}`, description: 'Rules' }), owner);
    if (i < 3) await service.publish({ id: row.id, expected_version: 1 }, owner);
  }
  const first = await service.list({ query: 'Needle', limit: 2 }, null);
  if (!first.next_cursor) throw new Error('Expected another page');
  const second = await service.list({ query: 'Needle', limit: 2, cursor: first.next_cursor }, null);
  expect(new Set([...first.listings, ...second.listings].map(row => row.id)).size).toBe(3);
  expect(second.next_cursor).toBeNull();
  expect((await service.list({ query: 'Needle', owned_only: true }, owner)).listings).toHaveLength(4);
  await expect(service.list({ owned_only: true }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
  await expect(service.list({ query: 'other', cursor: first.next_cursor }, null)).rejects.toMatchObject({ code: 'validation_error' });
  expect((await service.list({ query: "%' OR 1=1 --" }, null)).listings).toHaveLength(0);
});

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

test('JWT verification requires signature, issuer, audience and expiry', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const config = { issuer: 'https://issuer.example', audience: 'catalog', keys };
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice')
    .setIssuer(config.issuer).setAudience(config.audience).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  const request = new Request('https://catalog.example', { headers: { Authorization: `Bearer ${token}` } });
  expect(await authenticate(request, config)).toBe(JSON.stringify([config.issuer, 'alice']));
  await expect(authenticate(request, { ...config, audience: 'wrong' })).rejects.toThrow();
  await expect(authenticate(request, { ...config, issuer: 'https://wrong.example' })).rejects.toThrow();
  await expect(authenticate(request, null)).rejects.toThrow();
  expect(await authenticate(new Request('https://catalog.example', { headers: { 'x-user-id': 'forged' } }), config)).toBeNull();
});

test('concurrent edits with the same observed version cannot both win', async () => {
  const listing = await service.create(draft(), 'concurrent-owner');
  const outcomes = await Promise.allSettled(['First', 'Second'].map(title => service.update({
    id: listing.id, expected_version: 1, changes: { title },
  }, 'concurrent-owner')));
  expect(outcomes.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1);
  expect(outcomes.filter(outcome => outcome.status === 'rejected')).toHaveLength(1);
  expect((await service.get(listing.id, 'concurrent-owner')).version).toBe(2);
});

test('failed creation rolls back both the listing and request record', async () => {
  const failingDatabase: Database = { ...database, transaction: work => database.transaction(connection => work({
    query: (sql, values) => {
      if (sql.startsWith('INSERT INTO listing_create_requests')) throw new Error('Injected request-record failure');
      return connection.query(sql, values);
    },
  })) };
  const input = draft();
  await expect(new ListingService(failingDatabase).create(input, 'rollback-owner')).rejects.toThrow('Injected');
  expect((await service.list({ owned_only: true }, 'rollback-owner')).listings).toHaveLength(0);
  await service.create(input, 'rollback-owner');
  expect((await service.list({ owned_only: true }, 'rollback-owner')).listings).toHaveLength(1);
});

test('expired and differently signed tokens are rejected', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const config = { issuer: 'https://issuer.example', audience: 'catalog', keys: createLocalJWKSet({ keys: [await exportJWK(publicKey)] }) };
  const forgedKeys = await generateKeyPair('RS256');
  const forged = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice').setIssuer(config.issuer)
    .setAudience(config.audience).setIssuedAt().setExpirationTime('5m').sign(forgedKeys.privateKey);
  await expect(authenticate(new Request('https://catalog.example', { headers: { Authorization: `Bearer ${forged}` } }), config)).rejects.toThrow();
  const alreadyExpired = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('alice').setIssuer(config.issuer)
    .setAudience(config.audience).setIssuedAt(1).setExpirationTime(2).sign(privateKey);
  await expect(authenticate(new Request('https://catalog.example', { headers: { Authorization: `Bearer ${alreadyExpired}` } }), config)).rejects.toThrow();
});

test('an interrupted initial migration rolls back and can be retried', async () => {
  const isolated = new PGlite();
  const isolatedDatabase: Database = {
    query: async (sql, values) => values ? isolated.query(sql, values) : (await isolated.exec(sql)).at(-1) ?? { rows: [] },
    transaction: work => isolated.transaction(tx => work({
      query: async (sql, values) => values ? tx.query(sql, values) : (await tx.exec(sql)).at(-1) ?? { rows: [] },
    })),
  };
  try {
    const interrupted: Database = { ...isolatedDatabase, transaction: work => isolatedDatabase.transaction(connection => work({
      query: (sql, values) => {
        if (sql.startsWith('INSERT INTO schema_migrations')) throw new Error('Interrupted migration');
        return connection.query(sql, values);
      },
    })) };
    await expect(migrate(interrupted)).rejects.toThrow('Interrupted migration');
    expect((await isolatedDatabase.query("SELECT to_regclass('game_listings') AS name")).rows[0].name).toBeNull();
    await migrate(isolatedDatabase);
    expect((await isolatedDatabase.query('SELECT * FROM schema_migrations')).rows).toHaveLength(1);
  } finally { await isolated.close(); }
});

test('plugin packaging verifies the real MCP server with read-only calls', async () => {
  const { verifyCatalog } = await import('../scripts/plugin-package');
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
