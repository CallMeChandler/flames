import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

test.use({ reducedMotion: "reduce" });

async function jpeg(width: number) {
  return sharp({ create: { width, height: 400, channels: 3, background: "#3fa66b" } })
    .jpeg()
    .toBuffer();
}

test("member sends a GIF and a photo in a circle chat; a flagged photo is refused", async ({
  page,
}) => {
  await signIn(page, "ira.demo@example.test");
  await expect(page).toHaveURL(/\/discover/);
  await page.goto("/circles");
  const circle = page.getByRole("article").filter({ hasText: "Board Game Table" });
  await expect(circle.getByRole("heading")).toBeVisible();
  const join = circle.getByRole("button", { name: "Join" });
  if (await join.isVisible()) await join.click();
  await expect(circle.getByRole("button", { name: "Leave" })).toBeVisible();

  await page.goto("/chats");
  await page.getByRole("link", { name: /Board Game Table/ }).click();
  const log = page.getByRole("log", { name: "Messages" });
  // Wait for history to load (the loading skeleton has role=status) before counting images.
  await page.waitForLoadState("networkidle");
  await expect(log.getByRole("status")).toHaveCount(0);
  const before = await log.locator("img").count();

  await page.getByRole("button", { name: "Send a GIF" }).click();
  await page.getByLabel("Search GIFs").fill("hi");
  await page.getByRole("button", { name: "Send GIF: Demo wave" }).click();
  await expect(log.locator("img")).toHaveCount(before + 1);

  await page.locator('input[type="file"]').setInputFiles({
    name: "test.jpg",
    mimeType: "image/jpeg",
    buffer: await jpeg(640),
  });
  await expect(log.locator("img")).toHaveCount(before + 2);

  // Width ending in 7 is the mock scanner's "reject" signal.
  await page.locator('input[type="file"]').setInputFiles({
    name: "flagged.jpg",
    mimeType: "image/jpeg",
    buffer: await jpeg(647),
  });
  await expect(page.getByText(/can't be sent/)).toBeVisible();
  await expect(log.locator("img")).toHaveCount(before + 2);
});
