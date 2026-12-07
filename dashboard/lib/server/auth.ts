import "server-only";
import { createHash } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { getPool, type Claims } from "./db";

const ISSUER = "supabase-mcp-evals-demo";

// Demo sessions only. The signing key comes from DEMO_JWT_SECRET, or is derived from the
// server-only database URL so the demo needs no extra secret.
function signingKey(): Uint8Array {
  const secret =
    process.env.DEMO_JWT_SECRET ??
    createHash("sha256")
      .update(`demo-jwt:${process.env.DATABASE_URL ?? ""}`)
      .digest("hex");
  return new TextEncoder().encode(secret);
}

export class Unauthorized extends Error {}

/** Checks the password against auth.users (bcrypt via pgcrypto) and returns a one-hour JWT. */
export async function login(email: string, password: string): Promise<string | null> {
  const { rows } = await getPool().query<{ id: string; email: string }>(
    `select id, email from auth.users
     where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)`,
    [email, password],
  );
  if (rows.length === 0) return null;
  return new SignJWT({ email: rows[0].email, role: "authenticated" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(rows[0].id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(signingKey());
}

/** No header means anonymous; a header with a bad or expired token is rejected. */
export async function claimsFrom(authorization: string | null | undefined): Promise<Claims | null> {
  if (!authorization) return null;
  const token = /^Bearer\s+(\S+)$/i.exec(authorization)?.[1];
  if (!token) throw new Unauthorized("expected a Bearer token");
  try {
    const { payload } = await jwtVerify(token, signingKey(), { issuer: ISSUER });
    return { sub: String(payload.sub), email: String(payload.email), role: "authenticated" };
  } catch {
    throw new Unauthorized("invalid or expired token");
  }
}
