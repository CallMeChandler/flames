import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("demo member discovers, likes a prompt, manages crushes and sees hangouts", async ({
  page,
}) => {
  await signIn(page, "ira.demo@example.test");
  await expect(page).toHaveURL(/\/discover/);
  // A pending one-time match celebration (if any) is shown first; it must be dismissible.
  const reveal = page.getByRole("dialog", { name: /wasn't just you|connections just click/ });
  if (await reveal.isVisible({ timeout: 3000 }).catch(() => false)) {
    await reveal.getByRole("button", { name: "Keep exploring" }).click();
    await expect(reveal).toBeHidden();
  }
  const profile = page.getByRole("article").first();
  await expect(profile).toBeVisible();
  await expect(profile.getByText("Photo Verified").first()).toBeVisible();

  // Like a prompt with a comment
  await profile
    .getByRole("button", { name: /Like .*'s answer/ })
    .first()
    .click();
  await page.getByLabel("Comment").fill("Love this answer");
  await page.getByRole("button", { name: "Send like" }).click();
  await expect(
    page.getByText(/Like sent to|It's mutual/).or(page.getByRole("dialog")),
  ).toBeVisible();

  // Crush list is private: add via search
  await page.goto("/crush");
  await expect(page.getByRole("heading", { name: "Crush list" })).toBeVisible();
  await page.getByLabel("Find someone").fill("Ka");
  const add = page.getByRole("button", { name: "Add" }).first();
  if (await add.isVisible().catch(() => false)) {
    await add.click();
    await expect(page.getByText(/of 5/)).toBeVisible();
  }

  // Hangouts feed and map
  await page.getByRole("link", { name: "Hangouts" }).click();
  await expect(page.getByRole("heading", { name: "Hangouts" })).toBeVisible();
  await page.getByRole("tab", { name: "Map" }).click();
  await expect(page.getByRole("group", { name: /Campus map/ })).toBeVisible();

  // Layout: no horizontal overflow at 375px
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
});
