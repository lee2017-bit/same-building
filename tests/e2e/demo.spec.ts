import { expect, test } from "@playwright/test";
import { shoot } from "./helpers";

test("landing page explains the promise and links to the demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("without anyone seeing yours");
  await expect(page.getByRole("link", { name: "Try the demo building" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start your building" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Read exactly what is stored/ })).toHaveAttribute("href", "/privacy");
  await shoot(page, "landing");
});

test("demo: the visitor's numbers unlock the sample building", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Try the demo building" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByTestId("sample-badge")).toHaveText(/sample data/i);
  await expect(page.getByTestId("lit-count")).toContainText("4 of 24");
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "locked");
  await shoot(page, "demo-before");

  await page.getByLabel(/Current rent/).fill("2100");
  await page.getByLabel(/New rent/).fill("2200");
  await page.getByLabel("Bedrooms").selectOption("1");
  await page.getByRole("button", { name: "Light my window" }).click();

  const panel = page.getByTestId("results-panel");
  await expect(panel).toHaveAttribute("data-state", "unlocked");
  await expect(page.getByTestId("lit-count")).toContainText("5 of 24");
  // Demo rows (bands 1900/2200/2400/1700 and 4/1/5/1) plus the visitor (2100, +4.76%):
  await expect(page.getByTestId("median-rent")).toContainText("$2,100–$2,199");
  await expect(page.getByTestId("above-guideline")).toHaveText("3 of 5");
  await expect(panel).toContainText("Above Ontario's 2027 guideline (1.9%)");
  await expect(page.getByTestId("guideline-year")).toContainText("took effect in 2026 has a 2.1% guideline");
  await expect(panel).toContainText("between 1% and 5%");
  await expect(page.getByTestId("demo-fallback")).toHaveCount(0); // the server answered
  await expect(page.getByTestId("compare-sentence")).toContainText("same band as the building's middle increase (4–5%)");
  await expect(page.getByTestId("demo-not-stored")).toContainText("nothing you typed was stored");
  await expect(panel).not.toContainText(/minimum|maximum|lowest:|highest:/i);
  await page.waitForTimeout(1300); // let the lock animation finish
  await shoot(page, "demo-after");
});

test("demo: the sample notice fills the form (reader or fallback)", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Use a sample N1 notice" }).click();
  // Without Bedrock (local stack, CI) the route answers 503 and the form says so.
  await expect(page.getByText(/sample notice/i).first()).toBeVisible();
  await expect(page.getByLabel(/Current rent/)).toHaveValue("2150");
  await expect(page.getByLabel(/New rent/)).toHaveValue("2245");
});

test("notice reader answers 503 when Bedrock is not configured", async ({ request }) => {
  test.skip(!!process.env.BEDROCK_REGION, "Bedrock is configured in this environment");
  const res = await request.post("/api/read-notice", { multipart: { file: { name: "x.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50]) } } });
  expect(res.status()).toBe(503);
  expect((await res.json()).error).toMatch(/isn't available/);
});

test("privacy page shows the threat model", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy, in plain words");
  await expect(page.getByText("This is not end-to-end encryption.").first()).toBeAttached();
  await shoot(page, "privacy");
});
