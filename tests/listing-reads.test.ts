import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { useTestCatalog } from './support/database';
import { draft } from './support/listing';

const { service } = useTestCatalog();

test('list search and page pagination never expose private records', async () => {
  const owner = randomUUID();
  for (let i = 0; i < 4; i++) {
    const row = await service.create(draft({ title: `Needle ${i}`, description: 'Rules' }), owner);
    if (i < 3) await service.publish({ id: row.id, expected_version: 1 }, owner);
  }
  const first = await service.list({ query: 'Needle', page_size: 2 }, null);
  expect(first.next_page).toBe(2);
  if (!first.next_page) throw new Error('Expected another page');
  const second = await service.list({ query: 'Needle', page_size: 2, page: first.next_page }, null);
  expect(new Set([...first.listings, ...second.listings].map(row => row.id)).size).toBe(3);
  expect(second.next_page).toBeNull();
  expect((await service.list({ query: 'Needle', owned_only: true }, owner)).listings).toHaveLength(4);
  await expect(service.list({ owned_only: true }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
  expect((await service.list({ query: 'Needle', page: 10 }, null)).listings).toEqual([]);
  for (const invalid of [{ page: 0 }, { page: 1.5 }, { page_size: 0 }, { page_size: 101 }]) {
    await expect(service.list(invalid, null)).rejects.toThrow();
  }
  expect((await service.list({ query: "%' OR 1=1 --" }, null)).listings).toHaveLength(0);
});

