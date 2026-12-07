import { expect, test } from "@playwright/test";

test("overview shows headline numbers, the gate and every task", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Does the MCP server make agents better?" })).toBeVisible();
  await expect(page.getByText("With MCP tools", { exact: true })).toBeVisible();
  await expect(page.getByText("No-tool baseline", { exact: true })).toBeVisible();
  await expect(page.getByTestId("gate-checks").getByRole("listitem")).toHaveCount(3);
  await expect(page.getByTestId("task-table").locator("tbody tr")).toHaveCount(12);
});

test("a run page lists trials with transcripts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "transcripts →" }).click();
  await expect(page.getByRole("heading", { name: "Trials" })).toBeVisible();
  const firstTrial = page.locator("details").first();
  await firstTrial.locator("summary").click();
  await expect(firstTrial).toHaveAttribute("open", "");
});

test("unknown runs are a 404", async ({ page }) => {
  const response = await page.goto("/runs/not-a-run");
  expect(response?.status()).toBe(404);
});
