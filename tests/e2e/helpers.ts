import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import type { Page } from "@playwright/test";

export const ROOT = path.resolve(__dirname, "..", "..");
export const SHOTS = path.join(ROOT, "e2e-screenshots");
export const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** Full-page screenshots at phone and desktop sizes: e2e-screenshots/<name>-<w>x<h>.png */
export async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  const original = page.viewportSize();
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${vp.width}x${vp.height}.png`), fullPage: true });
  }
  if (original) await page.setViewportSize(original);
}

// ---- local stack helpers (same approach as tests/privacy.test.mjs) ----
const cli = (args: string[], input?: string) =>
  execFileSync("aws", ["amplifygen3", "local", ...args], { cwd: ROOT, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

export type TestUser = { email: string; password: string };

/** A verified test user, created with `local backend user create --email-verified` (password on stdin). */
export function createUser(run: string, label: string): TestUser {
  const email = `sb-e2e-${run}-${label}@example.com`;
  const password = randomBytes(18).toString("base64url");
  cli(["backend", "user", "create", "--email", email, "--email-verified"], password);
  return { email, password };
}

export function deleteUser(email: string) {
  try {
    cli(["backend", "user", "delete", "--email", email, "--yes"]);
  } catch (e) {
    console.error(`could not delete ${email}: ${(e as Error).message}`);
  }
}

/** Deletes a test building by key as the local admin (cascades to its rows). */
export function deleteBuilding(id: number) {
  cli(["db", "query", `delete from public.buildings where id = ${Number(id)}`, "--output", "json"]);
}

/** Fill the sign-in form the app shows at /signin. */
export async function signInThroughUi(page: Page, user: TestUser) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
