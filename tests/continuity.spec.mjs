import { test, expect } from "@playwright/test";

test("older saved collection keeps its book, custom image and empty states", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".tile.focus")).toHaveCount(1);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("keyval-store");
        r.onsuccess = () => {
          const tx = r.result.transaction("keyval", "readwrite");
          tx.objectStore("keyval").put(
            [
              {
                id: "m1",
                type: "song",
                title: "First record",
                artist: "My artist",
                image: "/covers/2.jpg",
                custom: "/covers/3.jpg",
                color: "#226633",
                audio: {
                  type: "audio/wav",
                  data: new ArrayBuffer(44),
                  name: "my-audio.wav",
                },
              },
              {
                id: "disk-1",
                localId: "1",
                type: "song",
                title: "From the old Music folder",
                artist: "",
                color: "#226633",
              },
              {
                id: "b1",
                type: "book",
                title: "First book",
                artist: "An author",
                image: "/covers/28.jpg",
                color: "#777777",
              },
            ],
            "collection",
          );
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await expect(page.locator(".spine")).toHaveCount(1);
  await expect(page.locator(".tile")).toHaveCount(1);
  await expect(page.locator(".tile img")).toHaveAttribute(
    "src",
    "/covers/3.jpg",
  );
  await page.click(".tile");
  await page.click("#cover");
  await expect(page.locator("#title")).toHaveValue("First record");
  await page.click("#remove");
  await page.click("#remove");
  await page.click("#wall");
  await expect(page.locator("#empty")).toHaveText("Add a song");
  await page.click("#swap");
  await expect(page.locator(".tile.book")).toHaveCount(1);
  await expect(page.locator("#emptyRack")).toHaveText("Add a song");
  await page.click("#emptyRack");
  await expect(page.locator("select")).toHaveValue("song");
  await page.click("#close");
  await page.click(".tile.book");
  await page.click("#cover");
  await page.click("#remove");
  await page.click("#remove");
  await expect(page.locator("#empty")).toHaveText("Add a book");
  await page.click("#empty");
  await expect(page.locator("select")).toHaveValue("book");
});

test("keyboard wraps the carousel in both directions without gaps", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.focus("#gallery");
  await page.click("#swap");
  await page.focus("#gallery");
  await expect(page.locator(".tile.focus")).toHaveAccessibleName(
    "Dune — Frank Herbert",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".tile.focus")).toHaveAccessibleName(
    /The Bluest Eye/,
  );
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".tile.focus")).toHaveAccessibleName(/Dune —/);
  const boxes = await page
    .locator(".tile:not([hidden])")
    .evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()).sort((a, b) => a.x - b.x),
    );
  expect(boxes[0].x).toBeLessThan(0);
  expect(boxes.at(-1).right).toBeGreaterThan(page.viewportSize().width);
  for (let i = 1; i < boxes.length; i++) {
    const gap = boxes[i].x - boxes[i - 1].right;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(boxes[i].width * 0.16);
  }
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("Dune");
});

test("mouse movement changes focus, idle restarts drift, dragging never opens an item", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(
    () =>
      document.querySelector("#track")?.getAnimations().length === 0 &&
      !!document.querySelector(".tile.focus"),
  );
  const { y, width, height } = await page.locator("#gallery").boundingBox();
  const middle = y + height / 2;
  await page.mouse.move(width * 0.31, middle);
  await expect
    .poll(async () => {
      const r = await page.locator(".tile.focus").boundingBox();
      return (r.x + r.width / 2) / width;
    })
    .toBeLessThan(0.4);
  await page.mouse.move(width * 0.5, middle);
  await page.waitForTimeout(850);
  const id = await page.locator(".tile.focus").getAttribute("data-id");
  const target = page.locator('.tile[data-id="' + id + '"]');
  const start = (await target.boundingBox()).x;
  await expect
    .poll(async () => (await target.boundingBox()).x, { timeout: 4200 })
    .toBeLessThan(start - 9);
  await page.mouse.down();
  await page.mouse.move(width * 0.14, middle, { steps: 14 });
  await page.mouse.up();
  await expect(page.locator("#detail")).toBeHidden();
  await expect(page.locator("#background")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(".tile.focus")).not.toHaveAttribute("data-id", id);
});
