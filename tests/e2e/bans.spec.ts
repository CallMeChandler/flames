import { expect, test } from "@playwright/test";
import { clearMail, latestOtp, signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

test("an admin bans an email address, and it can't get a sign-in code until the ban is lifted", async ({
  page,
  browser,
}) => {
  const local = `ban${Date.now()}`;
  const email = `${local}@example.test`;
  await signIn(page, "admin.demo@example.test");
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto("/admin");
  await page.getByRole("button", { name: "Bans", exact: true }).click();
  await page.getByLabel("Email address or account ID").fill(email);
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Nobody has joined with this address")).toBeVisible();
  await page.getByRole("button", { name: "Ban this address" }).click();
  await page.getByRole("button", { name: "Ban", exact: true }).click();
  const lift = page.getByRole("button", { name: `Lift ban on ${email}` });
  await expect(lift).toBeVisible();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  // A "+tag" doesn't get around it.
  const alias = `${local}+again@example.test`;
  const ask = async (address: string) => {
    await clearMail(address);
    await other.goto("/sign-in");
    await other.getByLabel("Email").fill(address);
    await other.getByRole("button", { name: "Send code" }).click();
    await expect(other.getByRole("heading", { name: "Check your inbox." })).toBeVisible();
  };
  await ask(alias);
  await expect(latestOtp(alias)).rejects.toThrow("no otp");

  await lift.click();
  await page.getByRole("button", { name: "Lift ban", exact: true }).last().click();
  await expect(lift).toBeHidden();
  await ask(alias);
  expect(await latestOtp(alias)).toMatch(/^\d{6}$/);
  await ctx.close();
});
