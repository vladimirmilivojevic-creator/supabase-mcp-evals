-- Supabase compatibility layer for a plain Postgres (the live demo runs on Neon).
-- It recreates the small part of Supabase the migrations rely on, the same way Supabase does it:
-- the anon and authenticated roles, auth.users, and auth.uid() reading the request's JWT claims.
-- Never apply this to a Supabase project: there these objects already exist.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end;
$$;

-- The API server logs in as the owner and switches to these roles per request (like PostgREST).
grant anon, authenticated to current_user;
grant usage on schema public, extensions to anon, authenticated;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated;

create table if not exists auth.users (
  instance_id uuid,
  id uuid primary key,
  aud text,
  role text,
  email text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  created_at timestamptz,
  updated_at timestamptz,
  confirmation_token text,
  recovery_token text,
  email_change_token_new text,
  email_change text
);

create table if not exists auth.identities (
  id text primary key,
  user_id uuid references auth.users (id) on delete cascade,
  provider_id text,
  provider text,
  identity_data jsonb,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);

-- Same contract as Supabase: the user id is the `sub` claim of the request's JWT.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated;
