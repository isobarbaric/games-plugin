import { PGlite } from '@electric-sql/pglite';
import { beforeAll, afterAll } from 'vitest';
import { migrate } from '../../src/migrations';
import { ListingService } from '../../src/service';
import type { Database } from '../../src/database';

export function createTestDatabase() {
  const pg = new PGlite();
  const database: Database = {
    query: async (sql, values) => values ? pg.query(sql, values) : (await pg.exec(sql)).at(-1) ?? { rows: [] },
    transaction: work => pg.transaction(tx => work({
      query: async (sql, values) => values ? tx.query(sql, values) : (await tx.exec(sql)).at(-1) ?? { rows: [] },
    })),
  };
  return { pg, database };
}

export function useTestCatalog() {
  const { pg, database } = createTestDatabase();
  beforeAll(async () => { await migrate(database); }, 30000);
  afterAll(async () => { await pg.close(); });
  return { database, service: new ListingService(database) };
}
