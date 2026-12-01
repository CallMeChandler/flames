import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("new member completes onboarding with mock verification and reaches discovery", async ({
  page,
}) => {
  const email = `e2e-${Date.now()}@example.test`;
  await signIn(page, email);
  await expect(page).toHaveURL(/\/onboarding/);

  // Details
  await page.getByLabel("First name").fill("Tester");
  await page.getByLabel("Date of birth").fill("2003-04-05");
  await page.getByLabel("Gender").selectOption("WOMAN");
  await page.getByLabel("I'm 18 or older.").check();
  await page.getByLabel("I agree to the community guidelines.").check();
  await page.getByLabel("I've read the privacy notice.").check();
  await page.getByRole("button", { name: "Continue" }).click();

  // Modes
  await expect(page.getByRole("heading", { name: "What are you here for?" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Spark/ }).click();
  await page.getByRole("checkbox", { name: /Circle/ }).click();
  await page.getByRole("checkbox", { name: /Hangouts/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Photos: three synthetic images through the real upload pipeline
  await expect(page.getByRole("heading", { name: "Add your photos" })).toBeVisible();
  const files = await Promise.all(
    ["#FF416C", "#A78BFA", "#FFAD66"].map(async (c, i) => ({
      name: `p${i}.png`,
      mimeType: "image/png",
      buffer: await sharp({ create: { width: 600, height: 750, channels: 3, background: c } })
        .png()
        .toBuffer(),
    })),
  );
  await page.getByLabel("Choose photos").setInputFiles(files);
  await expect(page.getByText("3/6 photos")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Continue" }).click();

  // Verify (mock provider, clearly labelled)
  await expect(page.getByRole("heading", { name: "Verify it's you" })).toBeVisible();
  await page.getByRole("button", { name: "I agree — start check" }).click();
  await expect(page.getByText(/Development simulator/)).toBeVisible();
  await page.getByRole("button", { name: "Simulate pass" }).click();
  await expect(page.getByText("You're Photo Verified.").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Prompts
  await expect(page.getByRole("heading", { name: "Three prompts" })).toBeVisible();
  for (let i = 1; i <= 3; i++) {
    const sel = page.getByLabel(`Prompt ${i}`);
    const value = await sel.locator("option:not([disabled])").nth(i).getAttribute("value");
    await sel.selectOption(value!);
    await page
      .getByLabel("Your answer")
      .nth(i - 1)
      .fill(`Answer number ${i} with some words`);
  }
  await page.getByRole("button", { name: "Continue" }).click();

  // Interests
  await expect(page.getByRole("heading", { name: "Your interests" })).toBeVisible();
  for (const name of ["Coding", "Chess", "Films"])
    await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Lifestyle: skip (private by default, nothing stored)
  await expect(page.getByRole("heading", { name: "Lifestyle & vibe" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();

  // Preferences
  await expect(page.getByRole("heading", { name: "Your preferences" })).toBeVisible();
  await page.getByRole("button", { name: "Man", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Privacy
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Finish
  await expect(page.getByText("Looking good.")).toBeVisible();
  await page.getByRole("button", { name: "Publish my profile" }).click();
  await expect(page).toHaveURL(/\/discover/);
  await expect(page.getByRole("heading", { name: "Spark" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});
