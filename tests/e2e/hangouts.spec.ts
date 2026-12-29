import { expect, test } from "@playwright/test";
import pg from "pg";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("someone free right now puts up a note and another member joins from it", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Local dev DB only: a note left by an earlier run would block a new one.
  const db = new pg.Client({
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://flames:flames-local-only@127.0.0.1:54329/flames_dev",
  });
  await db.connect();
  await db.query(`UPDATE hangout SET status = 'CANCELLED' WHERE quick`);
  await db.end();

  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  await signIn(host, "kabir.demo@example.test");
  await host.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await host.goto("/hangouts");
  await host.getByRole("button", { name: /Free right now/ }).click();
  await host.getByRole("button", { name: "Sutta break", exact: true }).click();
  await host.getByRole("button", { name: "Pahan", exact: true }).click();
  await host.getByRole("button", { name: "Put it up" }).click();
  const mine = host.getByRole("region", { name: "Free right now" });
  await expect(mine.getByText("You, sutta break")).toBeVisible();
  await expect(host.getByRole("button", { name: /Free right now/ })).toBeHidden();

  await signIn(guest, "ira.demo@example.test");
  await guest.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await guest.goto("/hangouts");
  await guest.getByRole("button", { name: "Join Kabir at Pahan" }).click();
  await expect(guest.getByText("You're in. Head to Pahan.")).toBeVisible();
  await expect(guest.getByText("2 of 5 going")).toBeVisible();

  await guest.getByRole("tab", { name: "Map" }).click();
  await guest.getByRole("button", { name: /^Pahan: [1-9]/ }).click();
  await expect(guest.getByRole("heading", { name: "Pahan" })).toBeVisible();
  await expect(guest.getByRole("link", { name: "OpenStreetMap contributors" })).toBeVisible();
});

test("with Hangouts switched off, the page offers to turn it on instead of a form that fails", async ({
  page,
}) => {
  await signIn(page, "meher.demo@example.test");
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto("/hangouts");
  await expect(page.getByRole("heading", { name: "Hangouts is off" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Free right now/ })).toBeHidden();
});

test("an admin places a spot by clicking the map", async ({ page }) => {
  await signIn(page, "admin.demo@example.test");
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto("/admin");
  await page.getByRole("button", { name: "Hotspots", exact: true }).click();
  const name = `Test Spot ${Date.now()}`;
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Description").fill("Made by the browser test.");
  const map = page.getByRole("group", { name: "Campus map of hangout spots" });
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width * 0.25, y: box.height * 0.75 } });
  await expect(page.getByLabel("Across (0 to 1000)")).toHaveValue(/^2[45]\d$/);
  await expect(page.getByLabel("Down (0 to 1000)")).toHaveValue(/^7[45]\d$/);
  await page.getByRole("button", { name: "Save spot" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name, exact: true })).toBeHidden();
});
