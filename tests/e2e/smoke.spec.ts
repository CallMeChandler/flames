import { expect, test } from "@playwright/test";
import { clearMail } from "./helpers";

test("landing explains privacy, 18+ and install, with no CSP violations", async ({ page }) => {
  const violations: string[] = [];
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      /Content Security Policy|CSP/i.test(m.text()) &&
      violations.push(m.text()),
  );
  const res = await page.goto("/");
  expect(res?.headers()["content-security-policy"]).toContain("nonce-");
  expect(res?.headers()["permissions-policy"]).toContain("geolocation=()");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("More than");
  await expect(page.getByText(/18\+/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Install it like an app" })).toBeVisible();
  await expect(page.getByText(/No live location/)).toBeVisible();
  expect(violations).toEqual([]);
});

test("keyboard: skip link is first focusable element", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

test("APIs reject unauthenticated and cross-site requests", async ({ request, baseURL }) => {
  const crushes = await request.get("/api/crushes");
  expect(crushes.status()).toBe(401);
  expect((await crushes.json()).code).toBe("UNAUTHENTICATED");
  const cross = await request.post("/api/likes", {
    headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
    data: {},
  });
  expect(cross.status()).toBe(403);
  const admin = await request.get("/api/admin/audit");
  expect(admin.status()).toBe(401);
  expect(baseURL).toBeTruthy();
});

test("protected pages redirect to sign-in", async ({ page }) => {
  await page.goto("/discover");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("an email typed before the page finishes loading still gets a code", async ({ page }) => {
  // Slow phones: the user can type before JavaScript has loaded and taken over the form.
  const email = `early-${Date.now()}@example.test`;
  await clearMail(email);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  // Hold back JavaScript only (CSS still loads, so the server-rendered form is visible).
  await page.route(/\/_next\/static\/chunks\/.*\.js(\?|$)/, async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/sign-in", { waitUntil: "commit" });
  await page.getByLabel("Email").waitFor();
  await page.getByLabel("Email").fill(email);
  release();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox." })).toBeVisible();
});
