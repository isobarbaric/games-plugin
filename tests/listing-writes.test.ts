import { expect, test } from 'vitest';
import { ListingService } from '../src/service';
import type { Database } from '../src/database';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { database, service } = useTestCatalog();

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

