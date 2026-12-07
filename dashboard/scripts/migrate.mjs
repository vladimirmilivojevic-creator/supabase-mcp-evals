// Applies the project's Supabase migrations and seeds to a plain Postgres (Neon) for the live demo.
// Runs before `next build` on Vercel (MIGRATE_ON_BUILD=1); otherwise it does nothing.
// Order: compat layer, migrations (each once, tracked like the Supabase CLI does), seeds (idempotent).

import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

if (process.env.MIGRATE_ON_BUILD !== "1") {
  console.log("migrate: skipped (MIGRATE_ON_BUILD is not 1)");
  process.exit(0);
}

const root = new URL("../../supabase/", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf-8");
const sqlFiles = (dir) =>
  readdirSync(new URL(dir, root))
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => `${dir}${name}`);

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

async function inTransaction(sql, after) {
  await client.query("begin");
  try {
    await client.query(sql);
    if (after) await after();
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

await client.query(`
  create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  );`);
const { rows } = await client.query("select version from supabase_migrations.schema_migrations");
const applied = new Set(rows.map((row) => row.version));

for (const path of ["compat/supabase-compat.sql", ...sqlFiles("migrations/")]) {
  const version = path
    .split("/")
    .pop()
    .replace(/\.sql$/, "");
  if (applied.has(version)) continue;
  await inTransaction(read(path), () =>
    client.query("insert into supabase_migrations.schema_migrations (version) values ($1)", [version]),
  );
  console.log(`migrate: applied ${path}`);
}

for (const path of ["seed.sql", ...sqlFiles("seed/")]) {
  await inTransaction(read(path));
  console.log(`migrate: seeded ${path}`);
}

await client.end();
