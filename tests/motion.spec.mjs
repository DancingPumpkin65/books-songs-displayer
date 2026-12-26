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
  await page.locator("#play").click();
  await page.click("#spin");
  await expect(page.locator("#arm")).toHaveCSS("opacity", "1");
  await page.locator("#play").click();
  await expect(page.locator("#arm")).toHaveCSS("opacity", "0");
});

function silentAudio() {
  // Two seconds of silent mono PCM.
  const wav = Buffer.alloc(32044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(32000, 40);
  return wav;
}

test("choosing local audio from Play starts playback and saves the choice", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.click(".tile.focus");
  await page.click("#play");
  await page.setInputFiles("#playFile", {
    name: "local.wav",
    mimeType: "audio/wav",
    buffer: silentAudio(),
  });
  if (browserName === "webkit" && process.platform === "win32") {
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            document.querySelector("audio").currentTime > 0 ||
            document
              .querySelector("output")
              .textContent.includes("could not play"),
        ),
      )
      .toBe(true);
  } else {
    await expect
      .poll(() => page.locator("audio").evaluate((a) => a.currentTime))
      .toBeGreaterThan(0);
    await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  }
  await page.reload();
  await page.click(".tile.focus");
  await page.click("#edit");
  await expect(page.locator("#filename")).toHaveText("local.wav");
});

test("local audio persists and the player handles browser codec support", async ({
  page,
  browserName,
}) => {
  const wav = silentAudio();
  await page.goto("/");
  await page.click("#add");
  await page.fill("#title", "Test audio");
  await page.setInputFiles("#file", {
    name: "test.wav",
    mimeType: "audio/wav",
    buffer: wav,
  });
  await page.click("#save");
  await expect(page.locator("h1")).toHaveText("Test audio");
  await page.reload();
  await page.click("#swap");
  await page.locator('.spine[aria-label^="Test audio"]').click();
  await page.click("#edit");
  await expect(page.locator("#filename")).toHaveText("test.wav");
  await page.click("#close");
  const supported = await page.evaluate(async (bytes) => {
    const sample = new Audio(
      URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "audio/wav" }),
      ),
    );
    return new Promise((resolve) => {
      sample.onloadedmetadata = () => resolve(true);
      sample.onerror = () => resolve(false);
      sample.load();
    });
  }, Array.from(wav));
  await page.click("#play");
  if (!supported && browserName === "webkit" && process.platform === "win32") {
    await expect(page.locator("output")).toContainText("could not play");
    return;
  }
  await expect
    .poll(() => page.locator("audio").evaluate((a) => a.currentTime))
    .toBeGreaterThan(0);
  await page.click("#play");
  await expect(page.locator("audio")).toHaveJSProperty("paused", true);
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
