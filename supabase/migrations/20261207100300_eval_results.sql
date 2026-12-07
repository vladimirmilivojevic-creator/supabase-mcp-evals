-- Eval results for the dashboard. They live in their own schema, so the MCP tools never list them
-- and the Data API exposes only the three functions below.

create schema if not exists evals;

create table evals.runs (
  id uuid primary key,
  created_at timestamptz not null default now(),
  source text not null check (source in ('ci', 'local')),
  git_sha text,
  git_ref text,
  model text not null,
  repeats int not null check (repeats > 0),
  summary jsonb not null,
  tasks jsonb not null
);

create table evals.trials (
  run_id uuid not null references evals.runs (id) on delete cascade,
  task_id text not null,
  mode text not null check (mode in ('tools', 'baseline')),
  repeat int not null,
  passed boolean not null,
  tokens_in int not null,
  tokens_out int not null,
  tool_calls int not null,
  latency_ms int not null,
  answer text not null,
  error text,
  transcript jsonb not null,
  primary key (run_id, task_id, mode, repeat)
);

-- CI holds the token; only its SHA-256 is stored here.
create table evals.ingest_keys (
  sha256 text primary key,
  label text not null
);

insert into evals.ingest_keys (sha256, label)
values ('9ea06c86fb920e8b66ddf7619cc65cc92c60db5bda8dfc1bb576aae10ec1b081', 'github-actions');

revoke all on schema evals from anon, authenticated;

create function public.eval_runs(max_runs int default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select id, created_at, source, git_sha, git_ref, model, repeats, summary
    from evals.runs
    order by created_at desc
    limit least(greatest(max_runs, 1), 100)
  ) r;
$$;

create function public.eval_run(run_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(r) || jsonb_build_object('trials', (
    select coalesce(jsonb_agg(to_jsonb(t) - 'run_id' order by t.task_id, t.mode, t.repeat), '[]'::jsonb)
    from evals.trials t where t.run_id = r.id
  ))
  from evals.runs r
  where r.id = eval_run.run_id;
$$;

create function public.ingest_eval_run(token text, run jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  new_id uuid := (run ->> 'id')::uuid;
begin
  if not exists (
    select 1 from evals.ingest_keys k
    where k.sha256 = encode(sha256(convert_to(token, 'UTF8')), 'hex')
  ) then
    raise exception 'invalid ingest token' using errcode = '28000';
  end if;

  insert into evals.runs (id, created_at, source, git_sha, git_ref, model, repeats, summary, tasks)
  values (
    new_id,
    coalesce((run ->> 'created_at')::timestamptz, now()),
    run ->> 'source',
    run ->> 'git_sha',
    run ->> 'git_ref',
    run ->> 'model',
    (run ->> 'repeats')::int,
    run -> 'summary',
    run -> 'tasks'
  );

  insert into evals.trials (run_id, task_id, mode, repeat, passed, tokens_in, tokens_out,
                            tool_calls, latency_ms, answer, error, transcript)
  select new_id, t.task_id, t.mode, t.repeat, t.passed, t.tokens_in, t.tokens_out,
         t.tool_calls, t.latency_ms, t.answer, t.error, coalesce(t.transcript, '[]'::jsonb)
  from jsonb_to_recordset(run -> 'trials') as t (
    task_id text, mode text, repeat int, passed boolean, tokens_in int, tokens_out int,
    tool_calls int, latency_ms int, answer text, error text, transcript jsonb
  );

  return new_id;
end;
$$;

revoke all on function public.eval_runs(int) from public;
revoke all on function public.eval_run(uuid) from public;
revoke all on function public.ingest_eval_run(text, jsonb) from public;
grant execute on function public.eval_runs(int) to anon, authenticated;
grant execute on function public.eval_run(uuid) to anon, authenticated;
grant execute on function public.ingest_eval_run(text, jsonb) to anon;
