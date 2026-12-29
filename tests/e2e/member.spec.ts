import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("demo member discovers, sticks a sticker on an answer, manages crushes and sees hangouts", async ({
  page,
}) => {
  await signIn(page, "ira.demo@example.test");
  await expect(page).toHaveURL(/\/discover/);
  const profile = page.getByRole("article").first();
  await expect(profile).toBeVisible();
  await expect(profile.getByText("Photo Verified").first()).toBeVisible();

  // Tap to put a sticker on an answer, write a note, send
  await profile
    .getByRole("button", { name: /Put a sticker on .*'s answer/ })
    .first()
    .click();
  await page.getByLabel("Note").fill("Love this answer");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/likes") && r.ok());
  await page.getByRole("button", { name: /^Send to / }).click();
  await saved;
  await expect(page.getByLabel("Note")).toBeHidden();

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

test("stickers can be dragged on and peeled off, and a turned page can be turned back", async ({
  page,
}) => {
  await signIn(page, "kabir.demo@example.test");
  await expect(page).toHaveURL(/\/discover/);
  const next = page.getByRole("button", { name: /^Next page, after / });
  await expect(next).toBeVisible();

  const sticker = (await page.getByRole("button", { name: "Wah! sticker" }).boundingBox())!;
  const photo = (await page.getByRole("group", { name: /'s photos$/ }).boundingBox())!;
  await page.mouse.move(sticker.x + 30, sticker.y + 30);
  await page.mouse.down();
  await page.mouse.move(sticker.x + 40, sticker.y - 60, { steps: 5 });
  await page.mouse.move(photo.x + photo.width / 2, photo.y + 120, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByLabel("Note")).toBeVisible();
  await page.getByRole("button", { name: "Peel it off" }).click();
  await expect(page.getByLabel("Note")).toBeHidden();

  const first = (await next.getAttribute("aria-label"))!.replace("Next page, after ", "");
  await next.click();
  await expect(next).not.toHaveAccessibleName(`Next page, after ${first}`);
  await page.getByRole("button", { name: `Go back to ${first}` }).click();
  await expect(next).toHaveAccessibleName(`Next page, after ${first}`);
});
