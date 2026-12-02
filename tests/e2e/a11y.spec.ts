import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * Automated WCAG 2.1 A/AA checks with axe-core on the main screens. This catches roughly a third
 * of accessibility issues (contrast, names, roles, landmarks); it is not a substitute for the
 * manual screen-reader pass listed in docs/BUILD_STATUS.md.
 */
test.use({ reducedMotion: "reduce" });

async function audit(page: Page, label: string) {
  await page.waitForLoadState("networkidle");
  // Let skeletons resolve so we audit real content.
  await page.waitForTimeout(500);
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // Next.js dev-only overlay/indicator isn't part of the product.
    .exclude("nextjs-portal")
    .analyze();
  const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const summary = serious.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .map((n) => n.target.join(" "))
        .slice(0, 3)
        .join(", ")}`,
  );
  expect(summary, `${label}: serious/critical axe violations`).toEqual([]);
}

test("public pages have no serious accessibility violations", async ({ page }) => {
  for (const path of ["/", "/sign-in", "/privacy", "/guidelines"]) {
    await page.goto(path);
    await audit(page, path);
  }
});

test("member screens have no serious accessibility violations", async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, "ira.demo@example.test");
  await expect(page).toHaveURL(/\/discover/);
  const reveal = page.getByRole("dialog");
  if (await reveal.isVisible({ timeout: 2000 }).catch(() => false))
    await reveal.getByRole("button", { name: "Keep exploring" }).click();
  for (const path of [
    "/discover",
    "/likes",
    "/crush",
    "/hangouts",
    "/circles",
    "/chats",
    "/double-dates",
    "/notifications",
    "/me",
    "/settings",
    "/game",
  ]) {
    await page.goto(path);
    await audit(page, path);
  }
});

test("admin console has no serious accessibility violations", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, "admin.demo@example.test");
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  await page.goto("/admin");
  await audit(page, "/admin overview");
  for (const tab of ["Report queue", "Missed connections", "Hotspots", "Audit log"]) {
    await page.getByRole("button", { name: tab }).click();
    await audit(page, `/admin ${tab}`);
  }
});

test.describe("dark theme", () => {
  test.use({ colorScheme: "dark" });
  test("key screens pass in dark mode", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await audit(page, "/ (dark)");
    await signIn(page, "kabir.demo@example.test");
    await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
    for (const path of ["/discover", "/chats", "/hangouts", "/settings"]) {
      await page.goto(path);
      await audit(page, `${path} (dark)`);
    }
  });
});
