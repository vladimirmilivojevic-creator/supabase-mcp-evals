import { defineConfig } from "vitest/config";

// Runs against a real local stack: `supabase start` + `supabase functions serve` (CI only).
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
