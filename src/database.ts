import pg from 'pg';

export interface QueryResult { rows: Record<string, unknown>[] }
export interface Connection { query(sql: string, values?: unknown[]): Promise<QueryResult> }
export interface Database extends Connection { transaction<T>(work: (connection: Connection) => Promise<T>): Promise<T> }

export function createDatabase(connectionString: string, maxUses?: number): Database {
  const pool = new pg.Pool({ connectionString, maxUses, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 });
  return {
    query: (sql, values) => pool.query(sql, values),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
  };
}
