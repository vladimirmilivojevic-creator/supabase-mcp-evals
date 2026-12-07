// Server-side data access. Runs come from two public Postgres functions (eval_runs, eval_run),
// called directly over pg on the self-hosted demo, or through the Supabase Data API.
// With neither configured, the bundled sample run is shown.

import sampleRun from "./sample-run.json";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { hasDatabase, queryAsCaller } from "./server/db";
import type { EvalRun, RunListItem } from "./types";

export interface Loaded<T> {
  data: T;
  sample: boolean;
}

const SAMPLE = sampleRun as unknown as EvalRun;

async function rpc<T>(fn: "eval_runs" | "eval_run", arg: string): Promise<T> {
  if (hasDatabase()) {
    const sql = fn === "eval_runs" ? "select public.eval_runs($1) as r" : "select public.eval_run($1) as r";
    const rows = await queryAsCaller<{ r: T }[]>(null, sql, [arg]);
    return rows[0].r;
  }
  const param = fn === "eval_runs" ? "max_runs" : "run_id";
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}?${param}=${encodeURIComponent(arg)}`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${fn} failed: ${response.status}`);
  return (await response.json()) as T;
}

const configured = () => hasDatabase() || Boolean(SUPABASE_URL);

export async function getRuns(): Promise<Loaded<RunListItem[]>> {
  if (configured()) {
    try {
      const runs = (await rpc<RunListItem[] | null>("eval_runs", "30")) ?? [];
      if (runs.length > 0) return { data: runs, sample: false };
    } catch (error) {
      console.error(error);
    }
  }
  return { data: [SAMPLE], sample: true };
}

export async function getRun(id: string): Promise<Loaded<EvalRun> | null> {
  if (id === SAMPLE.id) return { data: SAMPLE, sample: true };
  if (!configured() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const run = await rpc<EvalRun | null>("eval_run", id);
  return run ? { data: run, sample: false } : null;
}
