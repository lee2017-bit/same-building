import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { createUser, deleteBuilding, deleteUser, shoot, signInThroughUi, type TestUser } from "./helpers";

// Five neighbours: A creates the building, B..E join through the invite link, everyone submits
// through the UI, and the building unlocks at 5. Users are created verified with the local CLI
// and deleted afterwards together with the test building.

const RUN = randomBytes(4).toString("hex");
const RENTS: [string, string, string][] = [
  ["2000", "2038", "1"], // +1.90% (exactly the guideline: not above)
  ["2150", "2250", "2"], // +4.65%
  ["1800", "1840", "1"], // +2.22%
  ["2500", "2545", "2"], // +1.80%
  ["2300", "2415", "3"], // +5.00%
];

const users: TestUser[] = [];
let buildingId: number | null = null;

test.beforeAll(() => {
  for (const label of ["a", "b", "c", "d", "e"]) users.push(createUser(RUN, label));
});

test.afterAll(() => {
  if (buildingId != null) deleteBuilding(buildingId);
  for (const u of users) deleteUser(u.email);
});

async function newPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  return ctx.newPage();
}

async function submitRent(page: Page, [current, next, bedrooms]: [string, string, string]): Promise<string> {
  await page.getByLabel(/Current rent/).fill(current);
  await page.getByLabel(/New rent/).fill(next);
  await page.getByLabel("Bedrooms").selectOption(bedrooms);
  await page.getByRole("button", { name: "Share privately" }).click();
  const code = page.getByTestId("withdraw-code");
  await expect(code).toHaveValue(/^wd-[0-9a-f]{32}$/);
  await expect(page.getByTestId("withdraw-code-panel")).toContainText("shown only once");
  return code.inputValue();
}

test("five neighbours share and the building unlocks at 5", async ({ browser }) => {
  // ---- A: sign in, create the building, copy the invite link
  const a = await newPage(browser);
  await a.goto("/buildings/new");
  await expect(a).toHaveURL(/\/signin\?next=%2Fbuildings%2Fnew/);
  await signInThroughUi(a, users[0]);
  await expect(a.getByRole("heading", { name: "Start your building" })).toBeVisible();
  await a.getByLabel("Building name").fill(`E2E Tower ${RUN}`);
  await a.getByLabel("Number of units in the building").fill("12");
  await a.getByRole("button", { name: "Create building" }).click();

  const inviteField = a.getByTestId("invite-link");
  await expect(inviteField).toHaveValue(/\/join\/sb-[0-9a-f]{32}$/);
  await expect(a.getByText("It won't be shown again.")).toBeVisible();
  const invitePath = new URL(await inviteField.inputValue()).pathname;

  await a.getByRole("link", { name: /go to the building/ }).click();
  await expect(a).toHaveURL(/\/b\/\d+$/);
  buildingId = Number(a.url().match(/\/b\/(\d+)/)![1]);
  await expect(a.getByTestId("building-name")).toHaveText(`E2E Tower ${RUN}`);
  await expect(a.getByTestId("results-panel")).toHaveAttribute("data-state", "locked");

  await submitRent(a, RENTS[0]);
  await expect(a.getByTestId("lit-count")).toContainText("1 of 12");

  // ---- B..E: open the invite link, sign in, join
  const others: Page[] = [];
  for (let i = 1; i < 5; i++) {
    const p = await newPage(browser);
    await p.goto(invitePath);
    await expect(p).toHaveURL(/\/signin\?next=/);
    await signInThroughUi(p, users[i]);
    await expect(p).toHaveURL(new RegExp(`/b/${buildingId}\\?joined=1$`));
    await expect(p.getByText(/You've joined/)).toBeVisible();
    others.push(p);
  }

  // B, C, D share: still locked at 4
  for (let i = 0; i < 3; i++) await submitRent(others[i], RENTS[i + 1]);

  const e = others[3];
  await e.reload();
  await expect(e.getByTestId("lit-count")).toContainText("4 of 12");
  await expect(e.getByTestId("results-panel")).toHaveAttribute("data-state", "locked");
  await expect(e.getByTestId("lock")).toContainText("4 of 5 so far");
  await shoot(e, "building-locked");

  // E shares: the 5th unlocks it
  const code = await submitRent(e, RENTS[4]);
  expect(code).toMatch(/^wd-/);
  await expect(e.getByTestId("results-panel")).toHaveAttribute("data-state", "unlocked");

  // A (no withdraw-code panel on screen) sees the unlocked picture
  await a.reload();
  const panel = a.getByTestId("results-panel");
  await expect(panel).toHaveAttribute("data-state", "unlocked");
  await expect(a.getByTestId("lit-count")).toContainText("5 of 12");
  // rent bands 2000/2100/1800/2500/2300 -> median 2100; increase bands 1,4,2,1,5 -> q1 1, median 2, q3 4
  await expect(a.getByTestId("median-rent")).toContainText("$2,100–$2,199");
  await expect(a.getByTestId("above-guideline")).toHaveText("3 of 5");
  await expect(panel).toContainText("Above Ontario's 2027 guideline (1.9%)");
  await expect(panel).toContainText("between 1% and 5%");
  await expect(a.getByTestId("next-update")).toContainText("update at 8 submissions");
  await expect(a.getByTestId("already-shared")).toBeVisible();
  await expect(a.getByRole("button", { name: "Share privately" })).toHaveCount(0);
  await shoot(a, "building-unlocked");

  for (const p of [a, ...others]) await p.context().close();
});
