import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { migrate } from '../src/migrations';
import type { Database } from '../src/database';
import { createTestDatabase, useTestCatalog } from './support/database';

const { database } = useTestCatalog();

test('migration is repeatable and constraints survive direct SQL callers', async () => {
  await migrate(database);
  expect((await database.query('SELECT * FROM schema_migrations')).rows).toHaveLength(1);
  await expect(database.query(`INSERT INTO game_listings (id,owner_id,title,play_mode) VALUES ($1,'alice','Bad','three')`, [randomUUID()])).rejects.toThrow();
  await expect(database.query(`INSERT INTO game_listings (id,owner_id,title,play_mode,status) VALUES ($1,'alice','Bad','solo','published')`, [randomUUID()])).rejects.toThrow();
});


test('an interrupted initial migration rolls back and can be retried', async () => {
  const { pg: isolated, database: isolatedDatabase } = createTestDatabase();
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

