import { test, expect } from "@playwright/test";

test("rapid record changes settle with the right disc and cover", async ({
  page,
}) => {
  await page.goto("/");
  await page.click("#swap");
  await page.locator('.spine[aria-label^="Santa Tell Me"]').click();
  await page.locator("#next").click();
  await page.locator("#next").click();
  await expect(page.locator("h1")).toHaveText("The Christmas Song");
  await expect(page.locator("#cover img")).toHaveAttribute(
    "src",
    "/covers/42.jpg",
  );
  await expect(page.locator(".returning")).toHaveCount(0);
  await expect(page.locator(".spine.active")).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator("#disc")
        .evaluate(
          (el) =>
            el.getBoundingClientRect().right >
            document.querySelector("#cover").getBoundingClientRect().right + 20,
        ),
    )
    .toBe(true);
  await expect(page.locator("#arm")).toHaveCSS("opacity", "0");
});

test("touch swiping the wall and shelf keeps the room state", async ({
  page,
  hasTouch,
  browserName,
}) => {
  test.skip(
    !hasTouch || browserName !== "chromium",
    "Uses Chromium touch input",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".tile.focus")).toHaveCount(1);
  const client = await page.context().newCDPSession(page);
  for (const selector of ["#gallery", "#rack"]) {
    const area = page.locator(selector);
    const { x, y, width, height } = await area.boundingBox();
    const before = await area.evaluate((e) => e.scrollLeft);
    const centered = await page.locator(".tile.focus").getAttribute("data-id");
    for (let i = 0; i <= 10; i++) {
      const pt = {
        x: Math.round(x + width * (0.8 - i * 0.05)),
        y: Math.round(y + height * 0.6),
      };
      await client.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [pt],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    if (selector === "#gallery")
      await expect(page.locator(".tile.focus")).not.toHaveAttribute(
        "data-id",
        centered,
      );
    else
      await expect
        .poll(() => area.evaluate((e) => e.scrollLeft))
        .toBeGreaterThan(before + 20);
  }
  await expect(page.locator("#background")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator("#gallery")).toBeVisible();
});
