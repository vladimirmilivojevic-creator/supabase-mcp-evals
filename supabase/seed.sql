-- Deterministic demo data. Two orgs, one user each, password demo1234.
-- The eval tasks in evals/tasks.ts depend on these exact numbers.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated',
   'authenticated', 'alice@acme.test', extensions.crypt('demo1234', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"name":"Alice (Acme Robotics)"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222', 'authenticated',
   'authenticated', 'bob@globex.test', extensions.crypt('demo1234', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"name":"Bob (Globex Health)"}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   '11111111-1111-4111-8111-111111111111', 'email',
   '{"sub":"11111111-1111-4111-8111-111111111111","email":"alice@acme.test","email_verified":true}', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222',
   '22222222-2222-4222-8222-222222222222', 'email',
   '{"sub":"22222222-2222-4222-8222-222222222222","email":"bob@globex.test","email_verified":true}', now(), now(), now())
on conflict do nothing;

insert into public.orgs (id, name, plan) values
  ('a0000000-0000-4000-8000-000000000001', 'Acme Robotics', 'pro'),
  ('b0000000-0000-4000-8000-000000000002', 'Globex Health', 'free')
on conflict (id) do nothing;

insert into public.memberships (org_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('b0000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'member')
on conflict do nothing;

insert into public.projects (id, org_id, name, region, status, created_at) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'warehouse-bot-api', 'eu-central-1', 'active', '2026-03-02T09:00:00Z'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'fleet-telemetry', 'us-east-1', 'active', '2026-05-18T09:00:00Z'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'legacy-portal', 'eu-central-1', 'paused', '2025-11-20T09:00:00Z'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'patient-portal', 'eu-west-2', 'active', '2026-01-12T09:00:00Z'),
  ('b1000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'lab-results-sync', 'eu-central-1', 'active', '2026-07-01T09:00:00Z')
on conflict (id) do nothing;

-- Acme: 9 tickets (5 open, 2 of them urgent). Globex: 5 tickets (3 open).
insert into public.tickets (org_id, project_id, title, priority, status, opened_at, closed_at)
select v.org_id::uuid, v.project_id::uuid, v.title, v.priority, v.status, v.opened_at::timestamptz, v.closed_at::timestamptz
from (values
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Login returns 500 after deploy', 'urgent', 'open', '2026-11-30T08:10:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'RLS policy blocks robot status updates', 'urgent', 'open', '2026-12-01T13:40:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Slow query on orders list', 'high', 'pending', '2026-11-25T10:00:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'Realtime channel drops messages', 'urgent', 'closed', '2026-11-10T07:30:00Z', '2026-11-10T09:05:00Z'),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'Edge Function cold start over 2s', 'normal', 'open', '2026-11-27T15:20:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'pgvector index build is slow', 'high', 'open', '2026-12-02T11:00:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'Migrate to new API keys', 'low', 'open', '2026-10-14T09:00:00Z', null),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', 'Old storage bucket still public', 'high', 'closed', '2026-09-03T12:00:00Z', '2026-09-04T08:00:00Z'),
  ('a0000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Add pagination to tickets view', 'low', 'closed', '2026-08-19T14:00:00Z', '2026-08-25T16:00:00Z'),
  ('b0000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'Password reset email not delivered', 'urgent', 'open', '2026-12-03T06:50:00Z', null),
  ('b0000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'Export appointments to CSV', 'normal', 'pending', '2026-11-21T10:30:00Z', null),
  ('b0000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002', 'Webhook retries duplicate rows', 'high', 'open', '2026-11-29T17:15:00Z', null),
  ('b0000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002', 'Backups question', 'low', 'closed', '2026-10-02T09:00:00Z', '2026-10-02T11:00:00Z'),
  ('b0000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'MFA enrollment fails on Safari', 'high', 'open', '2026-12-04T12:00:00Z', null)
) as v (org_id, project_id, title, priority, status, opened_at, closed_at)
where not exists (select 1 from public.tickets);
