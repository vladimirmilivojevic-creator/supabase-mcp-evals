# Row Level Security

Row Level Security (RLS) is a Postgres feature that filters rows per request. In Supabase every table exposed through the Data API should have RLS enabled; without policies, an RLS-enabled table returns no rows to the `anon` and `authenticated` roles.

## Enabling RLS

Run `alter table public.tickets enable row level security;` for each table. Once RLS is on, access is denied by default and each policy opens a narrow path. Policies are combined with OR when several apply to the same command.

## Writing policies

A policy names the command (`select`, `insert`, `update`, `delete` or `all`), the roles it applies to and a condition. `using` filters the rows a user can read or change; `with check` validates new rows on insert and update. Example: `create policy "members read tickets" on public.tickets for select to authenticated using (private.is_member(org_id));`

## auth.uid() and performance

`auth.uid()` returns the user id from the request's JWT. Wrap it as `(select auth.uid())` inside policies so Postgres evaluates it once per statement instead of once per row. Index the columns that policies filter on, such as `org_id` or `user_id`.

## Roles that bypass RLS

The `service_role` Postgres role has the BYPASSRLS attribute, so queries made with the secret (service role) key ignore every policy. Use it only on trusted servers, never in a browser or a mobile app. The `postgres` superuser also bypasses RLS.

## Helper functions in policies

When a policy needs to look at another table that has its own RLS, use a `security definer` function in a schema that is not exposed through the API, for example `private.is_member(org_id)`. Set `search_path = ''` on the function so it cannot be tricked by objects in other schemas.
