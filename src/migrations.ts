import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Database } from './database';

export async function migrate(database: Database): Promise<void> {
  const sql = await readFile(new URL('../migrations/001_listings.sql', import.meta.url), 'utf8');
  const checksum = createHash('sha256').update(sql).digest('hex');
  await database.transaction(async connection => {
    await connection.query('SELECT pg_advisory_xact_lock(901241)');
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    const existing = await connection.query('SELECT checksum FROM schema_migrations WHERE id=$1', ['001_listings']);
    if (existing.rows.length) {
      if (existing.rows[0].checksum !== checksum) throw new Error('Applied migration checksum changed; add a forward migration.');
      return;
    }
    await connection.query(sql);
    await connection.query('INSERT INTO schema_migrations (id, checksum) VALUES ($1,$2)', ['001_listings', checksum]);
  });
}
