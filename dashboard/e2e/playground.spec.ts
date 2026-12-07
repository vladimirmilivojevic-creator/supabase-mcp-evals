import { expect, test, type Page } from "@playwright/test";

// Needs a backend: a local Supabase stack, or Postgres with DATABASE_URL (the self-hosted demo).
test.skip(!process.env.E2E_PLAYGROUND, "set E2E_PLAYGROUND=1 with a running backend");

async function runQuery(page: Page, sql: string) {
  await page.getByLabel("safe_query: one read-only SELECT").fill(sql);
  await page.getByRole("button", { name: "Run safe_query" }).click();
}

test("the same query returns different rows for Alice and Bob (RLS)", async ({ page }) => {
  await page.goto("/playground");
  await expect(page.getByTestId("server-health")).toContainText("online", { timeout: 30_000 });

  await page.getByRole("button", { name: "Log in as Alice (Acme Robotics)" }).click();
  await expect(page.getByTestId("session")).toContainText("Connected as Alice");
  await runQuery(page, "select name from projects order by name");
  await expect(page.getByTestId("result-table")).toContainText("warehouse-bot-api");

  await page.getByRole("button", { name: "Log in as Bob (Globex Health)" }).click();
  await expect(page.getByTestId("session")).toContainText("Connected as Bob");
  await runQuery(page, "select name from projects order by name");
  await expect(page.getByTestId("result-table")).toContainText("patient-portal");
  await expect(page.getByTestId("result-table")).not.toContainText("warehouse-bot-api");
});

test("writes are rejected and docs search finds the handbook", async ({ page }) => {
  await page.goto("/playground");
  await page.getByRole("button", { name: "Stay anonymous" }).click();
  await expect(page.getByTestId("session")).toContainText("Connected as Anonymous");

  await runQuery(page, "update tickets set status = 'closed'");
  await expect(page.getByTestId("tool-error")).toContainText("only SELECT");

  await page.getByRole("button", { name: "Search docs" }).click();
  await expect(page.getByTestId("tool-result")).toContainText(
    "Support handbook (demo org) › First-response targets",
  );
});
