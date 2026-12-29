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
  await expect(page.getByRole("heading", { name: "Tape in some photos" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Check it's you" })).toBeVisible();
  await page.getByRole("button", { name: "I agree, start the check" }).click();
  await expect(page.getByText(/Development simulator/)).toBeVisible();
  await page.getByRole("button", { name: "Simulate pass" }).click();
  await expect(page.getByText("You're Photo Verified.").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Prompts
  await expect(page.getByRole("heading", { name: "Answer three questions" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "What are you into?" })).toBeVisible();
  for (const name of ["Coding", "Chess", "Films"])
    await page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Lifestyle: skip (private by default, nothing stored)
  await expect(page.getByRole("heading", { name: "Lifestyle" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();

  // Preferences
  await expect(page.getByRole("heading", { name: "Who do you want to meet?" })).toBeVisible();
  await page.getByRole("button", { name: "Man", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Privacy
  await expect(page.getByRole("heading", { name: "Who can see what" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Finish
  await expect(page.getByText("Looking good.")).toBeVisible();
  await page.getByRole("button", { name: "Publish my profile" }).click();
  await expect(page).toHaveURL(/\/discover/);
  await expect(page.getByRole("heading", { name: "Spark" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});

test("a photo added after verifying gets its own check before onboarding continues", async ({
  page,
}) => {
  await signIn(page, `e2e-reverify-${Date.now()}@example.test`);
  await page.getByLabel("First name").fill("Retry");
  await page.getByLabel("Date of birth").fill("2002-02-02");
  await page.getByLabel("Gender").selectOption("MAN");
  await page.getByLabel("I'm 18 or older.").check();
  await page.getByLabel("I agree to the community guidelines.").check();
  await page.getByLabel("I've read the privacy notice.").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /Circle/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Mock provider hook: a width ending in 1 finds no face, so that photo goes to human review.
  const photo = async (width: number, c: string, name: string) => ({
    name,
    mimeType: "image/png",
    buffer: await sharp({ create: { width, height: 750, channels: 3, background: c } })
      .png()
      .toBuffer(),
  });
  await expect(page.getByRole("heading", { name: "Tape in some photos" })).toBeVisible();
  await page
    .getByLabel("Choose photos")
    .setInputFiles([
      await photo(600, "#FF416C", "a.png"),
      await photo(600, "#A78BFA", "b.png"),
      await photo(601, "#FFAD66", "c.png"),
    ]);
  await expect(page.getByText("3/6 photos")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("button", { name: "I agree, start the check" }).click();
  await page.getByRole("button", { name: "Simulate pass" }).click();
  // Verified, but only two photos count: Continue stays off and points back to photos.
  await expect(page.getByText("2 of your photos are approved")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: "Add photos" }).first().click();

  await expect(page.getByText(/waiting for a person to review/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add 1 more" })).toBeDisabled();
  await page.getByLabel("Choose photos").setInputFiles([await photo(600, "#34D399", "d.png")]);
  await expect(page.getByText("4/6 photos")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Continue" }).click();

  // The new photo needs its own live check, even though the account is already verified.
  await expect(page.getByText(/You added a new photo since your last check/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: "I agree, start the check" }).click();
  await page.getByRole("button", { name: "Simulate pass" }).click();
  await expect(page.getByText("You're Photo Verified.").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Answer three questions" })).toBeVisible();
});
