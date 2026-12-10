import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Database } from './database';

export async function migrate(database: Database): Promise<void> {
  await database.transaction(async connection => {
    await connection.query('SELECT pg_advisory_xact_lock(901241)');
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const id of ['001_listings', '002_game_assets']) {
      const sql = await readFile(new URL(`../migrations/${id}.sql`, import.meta.url), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await connection.query('SELECT checksum FROM schema_migrations WHERE id=$1', [id]);
      if (existing.rows.length) {
        if (existing.rows[0].checksum !== checksum) throw new Error('Applied migration checksum changed; add a forward migration.');
        continue;
      }
      await connection.query(sql);
      await connection.query('INSERT INTO schema_migrations (id, checksum) VALUES ($1,$2)', [id, checksum]);
    }
  });
}
