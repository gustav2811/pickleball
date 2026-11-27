import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

/**
 * Neon Postgres via node-postgres on the pooled DATABASE_URL.
 * On Vercel (Fluid compute) the pool is shared across requests and
 * attachDatabasePool lets Vercel close idle clients before the function suspends.
 */
let pool: Pool | undefined;

function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Missing environment variable DATABASE_URL");
    pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 5000 });
    attachDatabasePool(pool);
  }
  return pool;
}

/** A lazy query: runs when awaited, or as part of sql.transaction([...]). */
export class Query implements PromiseLike<unknown[]> {
  constructor(
    readonly text: string,
    readonly values: unknown[],
  ) {}

  then<R1 = unknown[], R2 = never>(
    onfulfilled?: ((rows: unknown[]) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): Promise<R1 | R2> {
    return getPool()
      .query(this.text, this.values)
      .then((res) => res.rows as unknown[])
      .then(onfulfilled, onrejected);
  }
}

export interface Sql {
  (strings: TemplateStringsArray, ...values: unknown[]): Query;
  /** Run all queries in a single transaction and return each result set. */
  transaction(queries: Query[]): Promise<unknown[][]>;
}

const tag = (strings: TemplateStringsArray, ...values: unknown[]): Query =>
  new Query(
    strings.reduce((text, part, i) => text + part + (i < values.length ? `$${i + 1}` : ""), ""),
    values,
  );

async function transaction(queries: Query[]): Promise<unknown[][]> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const results: unknown[][] = [];
    for (const q of queries) results.push((await client.query(q.text, q.values)).rows as unknown[]);
    await client.query("COMMIT");
    return results;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export const sql: Sql = Object.assign(tag, { transaction });
