import Link from "next/link";
import { REPO_URL } from "@/lib/config";

export function Header() {
  return (
    <header className="border-b border-line bg-surface-1">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-3 w-3 rounded-sm bg-accent" aria-hidden />
          Supabase MCP Evals
        </Link>
        <Link href="/" className="text-sm text-muted hover:text-ink">
          Results
        </Link>
        <Link href="/playground" className="text-sm text-muted hover:text-ink">
          Playground
        </Link>
        <a href={REPO_URL} className="ml-auto text-sm text-muted hover:text-ink">
          GitHub ↗
        </a>
      </nav>
    </header>
  );
}
