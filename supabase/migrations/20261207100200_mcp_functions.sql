-- SQL behind the MCP tools. Every function is SECURITY INVOKER: it runs as the caller's role
-- (anon or authenticated, with their JWT claims), so Row Level Security decides what it sees.

create function public.mcp_list_tables()
returns table (
  table_name text,
  description text,
  rls_enabled boolean,
  policy_count int,
  visible_rows bigint,
  columns jsonb
)
language plpgsql
stable
security invoker
set search_path = ''
set statement_timeout = '3s'
as $$
declare
  t record;
begin
  for t in
    select c.oid, c.relname::text as name, c.relrowsecurity,
           obj_description(c.oid, 'pg_class') as descr
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
    order by c.relname
  loop
    table_name := t.name;
    description := t.descr;
    rls_enabled := t.relrowsecurity;
    policy_count := (select count(*)::int from pg_catalog.pg_policy p where p.polrelid = t.oid);
    columns := (
      select coalesce(jsonb_agg(jsonb_build_object(
               'name', a.attname,
               'type', pg_catalog.format_type(a.atttypid, a.atttypmod)) order by a.attnum), '[]'::jsonb)
      from pg_catalog.pg_attribute a
      where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
    );
    -- Counting as the caller shows the effect of RLS: same table, different numbers per user.
    if pg_catalog.has_table_privilege(t.oid, 'SELECT') then
      execute format('select count(*) from public.%I', t.name) into visible_rows;
    else
      visible_rows := null;
    end if;
    return next;
  end loop;
end;
$$;

grant execute on function public.mcp_list_tables() to anon, authenticated;

-- Runs one read-only SELECT as the caller. Layers, from cheapest to strongest:
--   1. shape check (one statement, starts with SELECT/WITH)
--   2. the query is wrapped as a subquery, so data-modifying CTEs are rejected by Postgres
--   3. the transaction is switched to read-only before the query runs
--   4. the caller's role only has SELECT grants, and RLS filters rows
create function public.mcp_safe_query(query text, max_rows int default 50)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, extensions
set statement_timeout = '3s'
as $$
declare
  cleaned text := regexp_replace(btrim(query), ';\s*$', '');
  row_cap int := least(greatest(coalesce(max_rows, 50), 1), 200);
  result_rows jsonb;
begin
  if cleaned = '' then
    raise exception 'query is empty';
  end if;
  if position(';' in cleaned) > 0 then
    raise exception 'only one statement is allowed';
  end if;
  if cleaned !~* '^(select|with)\s' then
    raise exception 'only SELECT queries are allowed';
  end if;
  -- set_config could rewrite request.jwt.claims mid-query and make auth.uid() return another
  -- user; the others run SQL built from strings, which would bypass these checks.
  if cleaned ~* '(set_config|query_to_xml|cursor_to_xml|dblink|lo_import|lo_export|pg_read_|pg_ls_dir)' then
    raise exception 'this function is not allowed in safe_query';
  end if;

  perform pg_catalog.set_config('transaction_read_only', 'on', true);

  execute format(
    'select coalesce(jsonb_agg(to_jsonb(q)), ''[]''::jsonb) from (select * from (%s) as user_query limit %s) as q',
    cleaned, row_cap + 1
  ) into result_rows;

  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb)
             from (select r from jsonb_array_elements(result_rows) with ordinality as e(r, i) where i <= row_cap) s),
    'row_count', least(jsonb_array_length(result_rows), row_cap),
    'truncated', jsonb_array_length(result_rows) > row_cap
  );
end;
$$;

grant execute on function public.mcp_safe_query(text, int) to anon, authenticated;
