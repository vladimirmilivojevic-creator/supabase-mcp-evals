# API keys

A Supabase project has two kinds of API keys. They decide which Postgres role a request starts with, before any user JWT is considered.

## Publishable key

The publishable key (prefix `sb_publishable_`, formerly the `anon` key) is safe to ship in a browser or mobile app. Requests with it run as the `anon` role until a user signs in; after sign-in, the user's JWT switches the role to `authenticated`. RLS policies protect the data.

## Secret key

The secret key (prefix `sb_secret_`, formerly the `service_role` key) maps to the `service_role` role and bypasses Row Level Security. Keep it on the server only: in Edge Functions, CI secrets or a backend. Never commit it and never send it to a browser.

## Rotating keys

Create a new secret key, deploy it to every server that needs it, then delete the old key. Publishable keys can be rotated the same way. Because user sessions are signed with the JWT signing keys and not with API keys, rotating API keys does not log users out.
