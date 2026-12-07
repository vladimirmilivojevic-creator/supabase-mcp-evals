// Server-side data access. Runs come from two public Postgres functions (eval_runs, eval_run)
// called through the Data API. Without a configured project, the bundled sample run is shown.

import sampleRun from "./sample-run.json";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import type { EvalRun, RunListItem } from "./types";

export interface Loaded<T> {
  data: T;
  sample: boolean;
}

const SAMPLE = sampleRun as unknown as EvalRun;

async function rpc<T>(fn: string, params: Record<string, string>): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}?${query}`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${fn} failed: ${response.status}`);
  return (await response.json()) as T;
}

export async function getRuns(): Promise<Loaded<RunListItem[]>> {
  if (SUPABASE_URL) {
    try {
      const runs = await rpc<RunListItem[]>("eval_runs", { max_runs: "30" });
      if (runs.length > 0) return { data: runs, sample: false };
    } catch (error) {
      console.error(error);
    }
  }
  return { data: [SAMPLE], sample: true };
}

export async function getRun(id: string): Promise<Loaded<EvalRun> | null> {
  if (id === SAMPLE.id) return { data: SAMPLE, sample: true };
  if (!SUPABASE_URL || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const run = await rpc<EvalRun | null>("eval_run", { run_id: id });
  return run ? { data: run, sample: false } : null;
}
