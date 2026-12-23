import { expect, test, type Page, type Route } from "@playwright/test";
import { shoot } from "./helpers";

// Edge cases from the review of the live site: a lower new rent, a very large increase (the
// chart must not clip or overlap text), the demo working when the backend can't be reached,
// per-field form errors, and /b/<bad id>.

/** The demo's backend call: <AMPLIFY_BACKEND_URL>/rest/rpc/demo_preview. */
const DEMO_RPC = /\/rest\/rpc\/demo_preview(\?|$)/;

async function fillDemo(page: Page, current: string, next: string, bedrooms = "1") {
  await page.getByLabel(/Current rent/).fill(current);
  await page.getByLabel(/New rent/).fill(next);
  await page.getByLabel("Bedrooms").selectOption(bedrooms);
  await page.getByRole("button", { name: "Light my window" }).click();
}

type Box = { x: number; y: number; width: number; height: number };

/** Every <text> in the chart lies inside the svg's box, and no two tick labels overlap. */
async function expectChartTextInside(page: Page) {
  const chart = page.getByTestId("band-chart");
  await expect(chart).toBeVisible();
  const { svg, texts } = await chart.evaluate((el) => {
    const r = (b: DOMRect) => ({ x: b.x, y: b.y, width: b.width, height: b.height });
    return {
      svg: r(el.getBoundingClientRect()),
      texts: Array.from(el.querySelectorAll("text")).map((t) => ({
        text: t.textContent ?? "",
        y: Number(t.getAttribute("y")),
        box: r(t.getBoundingClientRect()),
      })),
    };
  });
  expect(texts.length).toBeGreaterThan(3);
  const tol = 0.5;
  for (const { text, box } of texts) {
    expect(box.width, `"${text}" has no width`).toBeGreaterThan(0);
    expect(box.x, `"${text}" is clipped on the left`).toBeGreaterThanOrEqual(svg.x - tol);
    expect(box.x + box.width, `"${text}" is clipped on the right`).toBeLessThanOrEqual(svg.x + svg.width + tol);
    expect(box.y, `"${text}" is clipped at the top`).toBeGreaterThanOrEqual(svg.y - tol);
    expect(box.y + box.height, `"${text}" is clipped at the bottom`).toBeLessThanOrEqual(svg.y + svg.height + tol);
  }
  const tickRow = Math.max(...texts.map((t) => t.y).filter((y) => y < 100)); // the axis labels' row
  const tickBoxes: Box[] = texts.filter((t) => t.y === tickRow).map((t) => t.box).sort((a, b) => a.x - b.x);
  expect(tickBoxes.length).toBeLessThanOrEqual(7);
  for (let i = 1; i < tickBoxes.length; i++) {
    expect(tickBoxes[i].x, "tick labels overlap").toBeGreaterThanOrEqual(tickBoxes[i - 1].x + tickBoxes[i - 1].width);
  }
}

test("demo: a lower new rent is refused with a clear message, and nothing is sent", async ({ page }) => {
  let calls = 0;
  page.on("request", (r) => {
    if (DEMO_RPC.test(r.url()) && r.method() === "POST") calls++;
  });
  await page.goto("/demo");
  await fillDemo(page, "2150", "1900");
  await expect(page.getByTestId("new-rent-error")).toContainText("lower than your current rent");
  await expect(page.getByTestId("new-rent-error")).toContainText("N1");
  await expect(page.getByLabel(/New rent/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByTestId("current-rent-error")).toHaveCount(0);
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "locked");
  await expect(page.getByTestId("lit-count")).toContainText("4 of 24");
  expect(calls).toBe(0);
});

test("demo: the same rent (0%) is allowed", async ({ page }) => {
  await page.goto("/demo");
  await fillDemo(page, "2150", "2150");
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "unlocked");
  await expect(page.getByTestId("compare-sentence")).toContainText("0–1%");
});

test("demo: both rent fields invalid shows a message under each", async ({ page }) => {
  await page.goto("/demo");
  await page.getByLabel(/Current rent/).fill("abc");
  await page.getByLabel(/New rent/).fill("");
  await page.getByRole("button", { name: "Light my window" }).click();
  await expect(page.getByTestId("current-rent-error")).toContainText("current monthly rent");
  await expect(page.getByTestId("new-rent-error")).toContainText("new monthly rent");
  await expect(page.getByTestId("bedrooms-error")).toBeVisible();
  await expect(page.getByLabel(/Current rent/)).toBeFocused();
});

test("demo: a 25% increase renders without clipped or overlapping chart text", async ({ page }) => {
  await page.goto("/demo");
  await fillDemo(page, "2150", "2700");
  const panel = page.getByTestId("results-panel");
  await expect(panel).toHaveAttribute("data-state", "unlocked");
  await expect(panel).toContainText("between 1% and 6%");
  await expect(page.getByTestId("band-chart-you")).toContainText("25–26% →");
  await page.waitForTimeout(1300); // let the lock animation finish
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(vp);
    await expectChartTextInside(page);
  }
  await shoot(page, "demo-25pct");
});

test("demo: a typical increase also keeps every chart label inside", async ({ page }) => {
  await page.goto("/demo");
  await fillDemo(page, "2100", "2200");
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "unlocked");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectChartTextInside(page);
});

async function expectFallbackResult(page: Page) {
  const panel = page.getByTestId("results-panel");
  await expect(panel).toHaveAttribute("data-state", "unlocked");
  await expect(page.getByTestId("demo-fallback")).toHaveText(
    "The server didn't answer, so this result was worked out in your browser from the same sample data.",
  );
  // Exactly what demo_preview returns for these numbers (see the first demo test)
  await expect(page.getByTestId("lit-count")).toContainText("5 of 24");
  await expect(page.getByTestId("median-rent")).toContainText("$2,100–$2,199");
  await expect(page.getByTestId("above-guideline")).toHaveText("3 of 5");
  await expect(panel).toContainText("between 1% and 5%");
  await expect(page.getByTestId("compare-sentence")).toContainText("same band as the building's middle increase (4–5%)");
}

test("demo: when the backend can't be reached, the result is worked out in the browser", async ({ page }) => {
  await page.route(DEMO_RPC, (route) => route.abort("failed"));
  await page.goto("/demo");
  await fillDemo(page, "2100", "2200");
  await expectFallbackResult(page);
  await shoot(page, "demo-fallback");
});

test("demo: a 5xx from the backend also falls back to the browser", async ({ page }) => {
  await page.route(DEMO_RPC, (route: Route) => {
    const req = route.request();
    const origin = req.headers()["origin"] ?? "*";
    const cors = {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": req.headers()["access-control-request-headers"] ?? "*",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ status: 503, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify({ message: "unavailable" }) });
  });
  await page.goto("/demo");
  await fillDemo(page, "2100", "2200");
  await expectFallbackResult(page);
});

test("/b/<bad id> shows a proper not-found page with a way home", async ({ page }) => {
  await page.goto("/b/not-a-building");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Building not found");
  await expect(page.getByTestId("building-not-found")).toContainText("isn't a building address");
  const home = page.getByRole("link", { name: "Go to the start" });
  await expect(home).toHaveAttribute("href", "/");
  await home.click();
  await expect(page).toHaveURL(/\/$/);
});

test("demo: pressing the button while the sample is still being read submits once it's done", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/read-notice", async (route) => {
    await held;
    await route.fulfill({ json: { current_rent: 2150, new_rent: 2245, effective_date: "2027-03-01" } });
  });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Use a sample N1 notice" }).click();
  await page.getByRole("button", { name: "Light my window" }).click();
  await expect(page.getByText("Reading the notice, then using its numbers…")).toBeVisible();
  await expect(page.getByTestId("current-rent-error")).toHaveCount(0);
  release();
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "unlocked");
  await expect(page.getByTestId("above-guideline")).toHaveText("3 of 5");
});

test("demo: numbers read from the visitor's own photo are never submitted before they check them", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/api/read-notice", async (route) => {
    await held;
    await route.fulfill({ json: { current_rent: 2150, new_rent: 2245, effective_date: "2027-03-01" } });
  });
  await page.goto("/demo");
  await page.locator('input[type="file"]').setInputFiles("public/sample-n1.png");
  await page.getByRole("button", { name: "Light my window" }).click();
  await expect(page.getByText("Still reading your photo.")).toBeVisible();
  release();
  await expect(page.getByLabel(/New rent/)).toHaveValue("2245");
  await expect(page.getByText("Please check the numbers against your notice")).toBeVisible();
  await expect(page.getByTestId("results-panel")).toHaveAttribute("data-state", "locked");
});
