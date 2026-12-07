# Auth and JWTs

Supabase Auth issues a JSON Web Token (JWT) when a user signs in. The Data API, Storage and Realtime read the token to decide which Postgres role and which user the request belongs to.

## Claims that matter for RLS

The `sub` claim is the user id and is what `auth.uid()` returns. The `role` claim is `authenticated` for signed-in users. `auth.jwt()` returns all claims as JSON, for example to read custom claims in a policy.

## Signing keys

New projects sign JWTs with asymmetric keys (ES256 or RS256). Anyone can verify a token with the public keys published at the project's JWKS endpoint, `/auth/v1/.well-known/jwks.json`, without sharing a secret.

## Sessions

A session has a short-lived access token (one hour by default) and a refresh token. Client libraries refresh the access token automatically. Signing out revokes the refresh token; an access token stays valid until it expires.

## Forwarding a user's token

A server that acts for a user, such as an Edge Function or an MCP server, should create its Supabase client with the user's `Authorization` header instead of the secret key. Then RLS applies to the server's queries exactly as it does in the browser.
