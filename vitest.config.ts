import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["evals/**/*.ts", "scripts/chunk-docs.ts", "supabase/functions/_shared/**/*.ts"],
      // CLI entry points and network glue are covered by the integration tests and the eval job.
      exclude: ["evals/types.ts", "evals/mcp-toolbox.ts"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 85, functions: 85, statements: 85, branches: 80 },
    },
  },
});
