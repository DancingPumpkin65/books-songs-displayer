import { test, expect } from "@playwright/test";

test("background fades to black and back", async ({ page, hasTouch }) => {
  await page.goto("/");
  const background = page.getByRole("button", { name: "Black background" });
  const activate = () =>
    hasTouch ? page.touchscreen.tap(12, 12) : page.mouse.click(12, 12);
  await background.evaluate((element) => {
    element.addEventListener(
      "transitionstart",
      () => {
        setTimeout(() => {
          element.dataset.sample = getComputedStyle(element).backgroundColor;
        }, 300);
      },
      { once: true },
    );
  });
  await activate();
  await expect(background).toHaveAttribute("aria-pressed", "true");
  await expect(background).toHaveAttribute("data-sample", /rgb/);
  expect(["rgb(255, 255, 255)", "rgb(0, 0, 0)"]).not.toContain(
    await background.getAttribute("data-sample"),
  );
  await expect(background).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await activate();
  await expect(background).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("keyboard and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  const background = page.getByRole("button", { name: "Black background" });
  await expect(background).toHaveCSS("transition-duration", "0s");
  await expect(background).toHaveCSS("background-color", "rgb(0, 0, 0)");
});
