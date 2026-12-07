export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export const usd = (x: number | null) => (x === null ? "n/a" : `$${x < 0.01 ? x.toFixed(5) : x.toFixed(4)}`);

export const shortSha = (sha: string | null) => (sha ? sha.slice(0, 7) : "local");

export function formatDate(iso: string): string {
  const text = new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${text} UTC`;
}

export const USERS = {
  alice: { name: "Alice", org: "Acme Robotics", email: "alice@acme.test" },
  bob: { name: "Bob", org: "Globex Health", email: "bob@globex.test" },
  anon: { name: "Anonymous", org: "not signed in", email: null },
} as const;

export type DemoUser = keyof typeof USERS;
