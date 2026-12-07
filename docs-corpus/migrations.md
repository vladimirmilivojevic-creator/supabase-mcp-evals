# Database migrations

Supabase projects keep their schema in SQL migration files under `supabase/migrations/`. Each file name starts with a timestamp, so migrations run in a fixed order everywhere.

## Creating a migration

`supabase migration new create_tickets` creates an empty, timestamped file. Write plain SQL in it: tables, indexes, RLS policies, functions and grants. Keep each migration focused on one change.

## Applying migrations locally

`supabase start` runs the local stack, and `supabase db reset` drops the local database, applies every migration and then loads the seed files. Seed files are listed in the project config and contain demo or test data, never production data.

## Deploying migrations

`supabase link --project-ref <ref>` connects the folder to a hosted project. `supabase db push` applies the migrations that the hosted database has not seen yet; it never edits migrations that already ran. Add `--include-seed` only for demo projects.

## Testing the schema

Run database tests in CI against a fresh local stack so a broken migration or policy fails the pull request before it reaches production.
