import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".tile.focus")).toHaveCount(1);
});
test("browse a record, spin, switch to a book and return", async ({
  page,
  hasTouch,
}) => {
  const press = async (selector) =>
    hasTouch ? page.locator(selector).tap() : page.locator(selector).click();
  await press(".tile.focus");
  await expect(page.locator("h1")).toHaveText(/stupid song/i);
  await press("#play");
  await expect(page.locator("#youtube")).toHaveAttribute(
    "href",
    /Olivia%20Rodrigo%20stupid%20song/i,
  );
  await press("#spin");
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  await press("#play");
  await press("#next");
  await expect(page.locator("h1")).not.toHaveText(/stupid song/i);
  await press("#prev");
  await press('.spine[aria-label="Dune — Frank Herbert"]');
  await expect(page.locator("#disc")).toBeHidden();
  await expect(page.locator("h1")).toHaveText("Dune");
  await press("#wall");
  await expect(page.locator(".tile.focus")).toHaveAccessibleName(
    /stupid song/i,
  );
  await press("#swap");
  await expect(page.locator(".tile.focus")).toHaveAccessibleName(/Dune/);
  await expect(page.locator("#background")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});
for (const kind of ["book", "song"]) {
  test(kind + " lookup, save, upload, restore and remove", async ({ page }) => {
    await page.route("https://itunes.apple.com/**", (route) =>
      route.fulfill({
        json: {
          results: [
            {
              trackName: "My Song",
              artistName: "Someone",
              artworkUrl100: "/covers/4.jpg",
            },
          ],
        },
      }),
    );
    await page.route("https://openlibrary.org/**", (route) =>
      route.fulfill({
        json: {
          docs: [
            {
              title: "My Book",
              author_name: ["Someone"],
              cover_i: 123,
              key: "/works/123",
            },
          ],
        },
      }),
    );
    await page.route("https://covers.openlibrary.org/**", (route) =>
      route.fulfill({
        path: "public/covers/28.jpg",
        contentType: "image/jpeg",
      }),
    );
    await page.click("#add");
    await page.selectOption("select", kind);
    await page.fill("#query", "My");
    await page.press("#query", "Enter");
    await page.click("#results button");
    const original = await page.getAttribute("#preview img", "src");
    await page.click("#save");
    await expect(page.locator("h1")).toHaveText(/My /);
    await page.click("#cover");
    await page.setInputFiles("#upload", "public/covers/1.jpg");
    await expect(page.locator("#restore")).toBeVisible();
    await page.click("#save");
    await expect(page.locator("dialog")).toBeHidden();
    await page.reload();
    await page.click("#library");
    await page.fill("#filter", "Someone");
    await page.click("#items button:first-child");
    await expect(page.locator("#cover img")).toHaveAttribute(
      "src",
      /^data:image/,
    );
    await page.click("#edit");
    await page.click("#restore");
    await page.click("#save");
    await expect(page.locator("#cover img")).toHaveAttribute("src", original);
    await page.click("#edit");
    await page.click("#remove");
    await page.click("#remove");
    await expect(page.locator("dialog")).toBeHidden();
    await expect(page.locator('.spine[aria-label*="Someone"]')).toHaveCount(0);
    await expect(page.locator('.tile[aria-label*="Someone"]')).toHaveCount(0);
  });
}
test("no overflow and no collisions", async ({ page }) => {
  await page.click("#shelf");
  const result = await page.evaluate(() => {
    const rect = (s) => document.querySelector(s).getBoundingClientRect();
    const overlap = (a, b) =>
      a.right > b.left &&
      b.right > a.left &&
      a.bottom > b.top &&
      b.bottom > a.top;
    const parts = ["header", "#cover", "#info", "#player", ".active"];
    return parts.flatMap((s, i) =>
      parts
        .slice(i + 1)
        .filter((t) => overlap(rect(s), rect(t)))
        .map((t) => s + t),
    );
  });
  expect(result).toEqual([]);
});
