import "server-only";
import pg from "pg";

let pool: pg.Pool | null = null;

export const hasDatabase = () => Boolean(process.env.DATABASE_URL);

export function getPool(): pg.Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  // Serverless functions are short-lived and many: keep the pool small.
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10_000 });
  return pool;
}

export interface Claims {
  sub: string;
  email: string;
  role: "authenticated";
}

/**
 * Runs one query as the caller, the way PostgREST does on Supabase: inside a transaction,
 * switch to the anon or authenticated role and expose the JWT claims to auth.uid().
 * The transaction is always rolled back; nothing here writes.
 */
export async function queryAsCaller<T>(claims: Claims | null, sql: string, params: unknown[]): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query(claims ? "set local role authenticated" : "set local role anon");
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims ?? { role: "anon" }),
    ]);
    const { rows } = await client.query(sql, params);
    return rows as T;
  } finally {
    await client.query("rollback").catch(() => {});
    client.release();
  }
}
