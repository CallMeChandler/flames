import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

/**
 * Two people, two browser sessions: a message sent by one appears for the other without a reload.
 * Runs against whichever realtime adapter the server is configured with (dev SSE or Ably).
 */
test("a message appears live for the other member without reloading", async ({ browser }) => {
  test.setTimeout(180_000);
  const ira = await (await browser.newContext()).newPage();
  const vihaan = await (await browser.newContext()).newPage();

  // Vihaan owns the seeded "Board Game Table" circle; Ira joins it.
  await signIn(ira, "ira.demo@example.test");
  await expect(ira).toHaveURL(/\/discover/);
  await ira.goto("/circles");
  const circle = ira.getByRole("article").filter({ hasText: "Board Game Table" });
  await expect(circle.getByRole("heading")).toBeVisible();
  const join = circle.getByRole("button", { name: "Join" });
  if (await join.isVisible()) await join.click();
  await expect(circle.getByRole("button", { name: "Leave" })).toBeVisible();

  await signIn(vihaan, "vihaan.demo@example.test");
  await vihaan.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  for (const p of [ira, vihaan]) {
    await p.goto("/chats");
    await p.getByRole("link", { name: /Board Game Table/ }).click();
    await p.waitForLoadState("networkidle");
  }

  const text = `live check ${Date.now()}`;
  await ira.getByLabel("Message", { exact: true }).fill(text);
  await ira.getByRole("button", { name: "Send", exact: true }).click();
  // No reload on Vihaan's side: this only passes if the realtime event arrives.
  await expect(vihaan.getByRole("log", { name: "Messages" }).getByText(text)).toBeVisible({
    timeout: 20_000,
  });
});
