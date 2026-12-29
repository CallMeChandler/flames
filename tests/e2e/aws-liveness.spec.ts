import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

/**
 * OPT-IN (E2E_AWS_LIVENESS=1, server running with VERIFICATION_PROVIDER=aws): checks the real
 * AWS Face Liveness wiring in a browser using Chromium's fake camera. It cannot pass liveness
 * (there is no face); it proves the session is created, the browser gets scoped credentials,
 * the detector loads under our CSP, and the camera stream connects to the Rekognition streaming
 * endpoint in the configured region. Real faces must be tested on real phones.
 */
test.skip(!process.env.E2E_AWS_LIVENESS, "opt-in: set E2E_AWS_LIVENESS=1");
test.use({
  reducedMotion: "reduce",
  permissions: ["camera"],
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
});

test("AWS Face Liveness loads, gets scoped credentials and streams to Rekognition", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const csp: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text());
  });
  const sockets: string[] = [];
  page.on("websocket", (ws) => sockets.push(ws.url()));

  await signIn(page, `aws-${Date.now()}@example.test`);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("First name").fill("Tester");
  await page.getByLabel("Date of birth").fill("2003-04-05");
  await page.getByLabel("Gender").selectOption("WOMAN");
  await page.getByLabel("I'm 18 or older.").check();
  await page.getByLabel("I agree to the community guidelines.").check();
  await page.getByLabel("I've read the privacy notice.").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: /Circle/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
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

  await expect(page.getByRole("heading", { name: "Check it's you" })).toBeVisible();
  const session = page.waitForResponse((r) => r.url().includes("/api/verification/session"));
  await page.getByRole("button", { name: "I agree, start the check" }).click();
  const res = await session;
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { client?: { provider?: string; region?: string } };
  expect(body.client?.provider).toBe("aws");

  // The detector UI loads; start the check if it asks.
  const start = page.getByRole("button", { name: /start video check|start/i }).first();
  if (await start.isVisible({ timeout: 30_000 }).catch(() => false)) await start.click();

  // The camera stream connects to the regional Rekognition streaming endpoint.
  await expect
    .poll(() => sockets.find((u) => u.includes(`streaming-rekognition.${body.client?.region}`)), {
      timeout: 90_000,
    })
    .toBeTruthy();
  expect(csp, "CSP violations").toEqual([]);
});
