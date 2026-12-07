# This project's MCP server

The Supabase MCP Evals server exposes a Supabase project to AI agents over the Model Context Protocol. It runs as a Supabase Edge Function named `mcp` and every tool is read-only.

## Tools

The server has three tools. `list_tables` returns every table in the `public` schema with its columns, whether RLS is enabled, how many policies it has and how many rows the caller can see. `safe_query` runs one read-only SQL `SELECT` as the caller. `search_docs` finds documentation chunks by meaning using pgvector.

## Authentication and RLS

The server never uses the secret key. It forwards the caller's `Authorization` header to Postgres, so every query runs as `anon` or as the signed-in user, and Row Level Security decides which rows come back. Two users asking the same question can get different, correct answers.

## safe_query limits

`safe_query` accepts a single statement that starts with `SELECT` or `WITH`. It returns at most 50 rows by default and never more than 200 (`max_rows`). Each query has a 3 second statement timeout and runs in a read-only transaction, so `INSERT`, `UPDATE`, `DELETE` and DDL fail even if they are hidden inside a function call.

## search_docs results

`search_docs` embeds the question with `gte-small`, returns up to 10 chunks (5 by default) and gives each chunk its page title, section, URL and similarity score.

## Connecting a client

The endpoint is `https://<project-ref>.supabase.co/functions/v1/mcp`. It speaks Streamable HTTP and is stateless: every request is served by a fresh server instance. Clients send `Accept: application/json, text/event-stream`.
