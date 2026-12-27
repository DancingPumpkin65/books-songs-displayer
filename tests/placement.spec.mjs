import { test, expect } from "@playwright/test";

test("the rows swap, use separate media and remember their placement", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".spine.book")).toHaveCount(42);
  await expect(page.locator(".tile.song")).toHaveCount(40);
  await expect(page.locator(".spine.song,.tile.book")).toHaveCount(0);
  const bookWidth = (await page.locator(".spine.book").first().boundingBox())
    .width;
  await page.click("#swap");
  await expect(page.locator(".spine.song")).toHaveCount(40);
  await expect(page.locator(".tile.book")).toHaveCount(42);
  const edge = await page.locator(".sleeve-edge").first().boundingBox();
  expect(edge.width).toBeLessThan(bookWidth * 0.35);
  expect(edge.width).toBeLessThan(edge.height * 0.055);
  await expect(page.locator(".sleeve-face img")).toHaveCount(40);
  const geometry = await page
    .locator("#spines .spine.song")
    .evaluateAll((nodes) =>
      nodes
        .map((el) => {
          const slot = el.getBoundingClientRect();
          const face = el.querySelector(".sleeve-face").getBoundingClientRect();
          const edge = el.querySelector(".sleeve-edge").getBoundingClientRect();
          return {
            x: slot.x + slot.width / 2,
            width: face.width,
            height: edge.height,
            back: face.x,
            front: edge.x,
          };
        })
        .filter((r) => r.x > innerWidth * 0.08 && r.x < innerWidth * 0.92),
    );
  expect(geometry[0].back).toBeGreaterThan(geometry[0].front);
  expect(geometry.at(-1).back).toBeLessThan(geometry.at(-1).front);
  for (const sleeve of [geometry[0], geometry.at(-1)]) {
    expect(sleeve.width).toBeGreaterThan(sleeve.height * 0.19);
    expect(sleeve.width).toBeLessThan(sleeve.height * 0.4);
  }
  await page.reload();
  await expect(page.locator("#swap")).toHaveAttribute("aria-pressed", "true");
  await page.click(".tile.focus");
  await expect(page.locator("#pages")).toBeVisible();
  await expect(page.locator("#disc")).toBeHidden();
  await expect(page.locator("#play")).toBeHidden();
  await page.click("#openBook");
  await expect(page.locator("#openBook")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#titlePage span")).toHaveText("Dune");
  await page.click("#bookplate");
  await expect(page.locator("#openBook")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.click("#next");
  await expect(page.locator("h1")).toHaveText("The Great Gatsby");
  await page.click("#swap");
  await expect(page.locator(".tile.song.focus")).toHaveCount(1);
  await expect(page.locator("#background")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("both walls move from right to left, pause and respond to keyboard input", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(
    () =>
      document.querySelector("#track")?.getAnimations().length === 0 &&
      !!document.querySelector(".tile.focus"),
  );
  for (const type of ["song", "book"]) {
    const tile = page.locator(".tile.focus");
    const current = await tile.getAttribute("data-id");
    const cover = page.locator('.tile[data-id="' + current + '"]');
    await expect(cover).toHaveClass(new RegExp(type));
    const x = (await cover.boundingBox()).x;
    await expect
      .poll(async () => (await cover.boundingBox()).x)
      .toBeLessThan(x - 6);
    await page.click("#motion");
    await expect(page.locator("#motion")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const pausedX = (await cover.boundingBox()).x;
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    expect((await cover.boundingBox()).x).toBeCloseTo(pausedX, 1);
    await page.focus("#gallery");
    const previous = await tile.getAttribute("data-id");
    await page.keyboard.press("ArrowRight");
    await expect(tile).not.toHaveAttribute("data-id", previous);
    await page.click("#motion");
    if (type === "song") {
      await page.click("#swap");
      await page.waitForFunction(
        () =>
          document.querySelector(".tile.focus")?.getAnimations().length === 0,
      );
    }
  }
});

test("profile name and picture stay local and the name appears in the book", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.click("#library");
  await page.fill("#name", "Rin");
  await page.setInputFiles("#avatar", "public/covers/3.jpg");
  await expect(page.locator("#library img")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await page.reload();
  await expect(page.locator("#library span")).toHaveText("Rin");
  await expect(page.locator("#library img")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await page.click(".spine.book");
  await page.click("#openBook");
  await expect(page.locator("#bookplate span")).toHaveText("Rin");
  await page.click("#library");
  await page.click("#resetAvatar");
  await expect(page.locator("#library img")).toHaveAttribute(
    "src",
    "/covers/0.jpg",
  );
});

test("covers stay visible during the exchange and interrupted swaps clean up", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(
    () =>
      document.querySelector("#track")?.getAnimations().length === 0 &&
      !!document.querySelector(".tile.focus"),
  );
  await page.evaluate(() => {
    document.querySelector("#swap").click();
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 175;
    }
  });
  const visible = await page.locator(".exchange .moving-cover").evaluateAll(
    (nodes) =>
      nodes.filter((node) => {
        const rect = node.getBoundingClientRect();
        return (
          getComputedStyle(node).opacity > 0.7 &&
          rect.width > 12 &&
          rect.left < innerWidth &&
          rect.right > 0 &&
          rect.bottom > 0 &&
          rect.top < innerHeight
        );
      }).length,
  );
  expect(visible).toBeGreaterThan(1);
  await page.locator("#swap").click();
  await expect(page.locator("#track .tile.song")).toHaveCount(40);
  await expect(page.locator(".exchange")).toHaveCount(0);
  await expect(page.locator("#spines .spine.book")).toHaveCount(42);
});

test("sleeve artwork and labels share the same tap target on either side of the shelf", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.click("#swap");
  await expect(page.locator(".spine.song")).toHaveCount(40);
  for (const fraction of [0, 0.39, 1]) {
    const hits = await page
      .locator("#rack")
      .evaluate(async (rack, percentage) => {
        rack.scrollLeft = percentage * (rack.scrollWidth - rack.clientWidth);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const viewport = rack.getBoundingClientRect();
        const visible = Array.from(rack.querySelectorAll(".spine.song")).filter(
          (n) => {
            const box = n.getBoundingClientRect();
            return box.x > viewport.x && box.right < viewport.right;
          },
        );
        return visible.flatMap((n) => {
          const edge = n.querySelector(".sleeve-edge").getBoundingClientRect();
          const face = n.querySelector(".sleeve-face").getBoundingClientRect();
          const side = n.classList.contains("from-right") ? -1 : 1;
          return [0, 0.4, 0.76].map((f) => {
            const x =
              edge.x +
              edge.width / 2 +
              side * f * Math.min(n.offsetWidth - edge.width, face.width);
            return (
              document
                .elementFromPoint(x, edge.y + edge.height / 2)
                ?.closest("button") === n
            );
          });
        });
      }, fraction);
    expect(hits.length).toBeGreaterThan(8);
    expect(hits.every(Boolean)).toBe(true);
  }
});
