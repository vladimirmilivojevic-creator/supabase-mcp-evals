# Edge Functions

Supabase Edge Functions are TypeScript functions that run on the Deno-based Supabase Edge Runtime, close to the user. Each function is a folder in `supabase/functions/` with an `index.ts` entry that calls `Deno.serve`.

## Creating and running functions

`supabase functions new mcp` creates a function. `supabase functions serve` runs all functions locally at `http://127.0.0.1:54321/functions/v1/<name>`. `supabase functions deploy mcp` deploys one function to the linked project.

## JWT verification

By default the platform checks that every request carries a valid JWT before the function runs. Set `verify_jwt = false` for a function (or deploy with `--no-verify-jwt`) when the function authenticates callers itself, for example an MCP server that forwards the caller's token to Postgres, or a webhook that checks a signature.

## Secrets and environment

Set secrets with `supabase secrets set NAME=value` and read them with `Deno.env.get('NAME')`. `SUPABASE_URL` is available in every function without setting it.

## Dependencies

Import npm packages with the `npm:` prefix, for example `npm:@supabase/supabase-js@2`, or map bare names in a `deno.json` file next to the function. Code shared between functions lives in `supabase/functions/_shared/`.

## CORS

Functions called from a browser must answer the `OPTIONS` preflight and add `Access-Control-Allow-Origin` and `Access-Control-Allow-Headers` to every response, including error responses.
