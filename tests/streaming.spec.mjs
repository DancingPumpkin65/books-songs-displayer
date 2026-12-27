import { test, expect } from "@playwright/test";
import { stubProvider } from "./provider.mjs";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await stubProvider(page);
  await page.route("https://www.youtube.com/oembed**", (r) => {
    const id = new URL(
      new URL(r.request().url()).searchParams.get("url"),
    ).searchParams.get("v");
    const title =
      id === "WRONGID0003"
        ? "Someone - My Song (Live)"
        : "Someone - My Song (Official Video)";
    const author_name = id === "WRONGID0004" ? "AnotherVEVO" : "SomeoneVEVO";
    return r.fulfill({
      json: { title: id === "WRONGID0004" ? "My Song" : title, author_name },
    });
  });
  await page.goto("/");
  await expect(page.locator(".tile.focus")).toHaveCount(1);
});

const ids = (page) =>
  page.evaluate(() => window.sessions.flatMap((s) => s.history));
const start = async (page) => {
  await page.click(".tile.focus");
  await page.click("#play");
  await expect(page.locator("#provider iframe")).toBeVisible();
};
const matchCatalog = (page, ...track) =>
  Promise.all([
    page.route("https://www.theaudiodb.com/**", (r) =>
      r.fulfill({ json: { track } }),
    ),
    page.route("https://www.wikidata.org/**", (r) =>
      r.fulfill({ json: { search: [] } }),
    ),
  ]);
const typedSong = async (page, title, artist = "Someone") => {
  await page.click("#add");
  await page.fill("#title", title);
  await page.fill("#creator", artist);
  await page.click("#save");
  await expect(page.locator("dialog")).toBeHidden();
};
const mySong = {
  strTrack: "My song",
  strArtist: "Someone",
  strMusicVid: "https://youtu.be/TESTVID1234",
};

test("the player seeks beyond 30 seconds and follows the queue while browsing", async ({
  page,
}, testInfo) => {
  const popup = [];
  page.on("popup", (p) => popup.push(p.url()));
  await page.click(".tile.focus");
  await expect(page.locator("#timing")).toBeHidden();
  await expect(page.locator("iframe")).toHaveCount(0);
  const action = (selector) =>
    testInfo.project.use.hasTouch ? page.tap(selector) : page.click(selector);
  await action("#play");
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  await expect(page.locator("#elapsed")).toHaveText("1:01");
  await expect(page.locator("#total")).toHaveText("4:07");
  await expect(page.locator("audio,video")).toHaveCount(0);
  await expect(page.locator("#provider iframe")).toBeVisible();
  await expect(
    page.locator("dialog, #nowBar").filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.locator("#arm")).toHaveCSS("opacity", "1");
  await expect(page.locator("progress")).toHaveJSProperty("value", 61 / 247);
  await page.locator("#seek").fill("500");
  await expect(page.locator("#elapsed")).toHaveText("2:03");
  await expect(page.locator("progress")).toHaveJSProperty("value", 0.5);
  await action("#play");
  await expect(page.locator("#play")).toHaveAttribute("title", "Play");
  await expect(page.locator("#detail")).not.toHaveClass(/playing/);
  await action("#play");
  expect(await ids(page)).toHaveLength(1);
  await action("#next");
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  await action("#wall");
  await expect(page.locator("#nowPlaying")).toHaveText(/Midnight Sun/);
  await page.evaluate(() => window.sessions.at(-1).report(0));
  await expect(page.locator("#nowPlaying")).toHaveText(/undressed/);
  expect(
    await page.evaluate(() => window.sessions.map((s) => s.history.length)),
  ).toEqual([1, 2]);
  await action("#nowToggle");
  await expect(page.locator("#nowToggle")).toHaveAttribute("title", "Play");
  await action("#nowPlaying");
  await expect(page.locator("h1")).toHaveText("undressed");
  await expect(page.locator("#nowBar")).toBeHidden();
  await action("#wall");
  await action("#nowStop");
  await expect(page.locator("#mediaDock")).toBeHidden();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await ids(page)).toHaveLength(3);
  expect(popup).toEqual([]);
  await expect(page).toHaveURL("/");
});

test("volume keys control the widget, mute and persist", async ({ page }) => {
  await start(page);
  await page.click("#volume");
  const slider = page.locator("#volumeLevel");
  await expect(slider).toBeFocused();
  await slider.fill("40");
  expect(await page.evaluate(() => window.sessions[0].volume)).toBe(40);
  await expect(page.locator("#volume")).toHaveAttribute(
    "data-icon",
    "volume-1",
  );
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("41");
  await expect(page.locator("h1")).toHaveText("stupid song");
  await slider.fill("0");
  expect(await page.evaluate(() => window.sessions[0].muted)).toBe(true);
  await expect(page.locator("#volume")).toHaveAttribute(
    "data-icon",
    "volume-x",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#volumePanel")).toBeHidden();
  await expect(page.locator("#cover")).toBeVisible();
  await page.reload();
  await expect(slider).toHaveValue("0");
  await start(page);
  expect(await page.evaluate(() => window.sessions[0].muted)).toBe(true);
  await page.click("#closePlayer");
  await expect(page.locator("#provider iframe")).toHaveCount(0);
});

test("late events cannot hijack a newer selection, and a failed embed can retry", async ({
  page,
}) => {
  await start(page);
  await page.click("#next");
  await expect.poll(() => ids(page)).toHaveLength(2);
  await page.evaluate(() => {
    const old = window.sessions[0];
    old.report(0);
    old.events.onError({ data: 150 });
    window.sessions[1].report(3);
  });
  await expect(page.locator("h1")).toHaveText("Midnight Sun");
  await expect(page.locator("#detail")).not.toHaveClass(/playing/);
  await expect(page.locator("#play")).toHaveAttribute("aria-busy", "true");
  await page.evaluate(() => window.sessions[1].report(1));
  await expect(page.locator("#detail")).toHaveClass(/playing/);
  await page.evaluate(() => window.sessions[1].events.onError({ data: 150 }));
  await expect(page.locator("#provider iframe")).toHaveCount(0);
  await expect(page.locator("#audioStatus")).toContainText(
    "Embedding unavailable",
  );
  await expect(page.locator("#play")).toHaveAttribute("title", "Play");
  await page.click("#play");
  await expect(page.locator("#audioStatus")).toBeHidden();
  expect(await ids(page)).toHaveLength(3);
  await page.click("#edit");
  await expect(page.locator("#detail")).not.toHaveClass(/playing/);
  await page.click("#close");
  await page.click("#play");
  await page.click("#closePlayer");
  await page.evaluate(() => window.sessions[2].report(0));
  await expect(page.locator("#mediaDock")).toBeHidden();
});
test("when autoplay is blocked the user can activate the visible player", async ({
  page,
}) => {
  await page.evaluate(() => {
    window.blockPlayback = true;
  });
  await start(page);
  await expect(page.locator("#audioStatus")).toHaveText(/Tap Play/);
  await expect(page.locator("#play")).toHaveAttribute("title", "Play");
  await expect(page.locator("#detail")).not.toHaveClass(/playing/);
  await page.evaluate(() => window.sessions[0].report(1));
  await expect(page.locator("#audioStatus")).toBeHidden();
  await expect(page.locator("#detail")).toHaveClass(/playing/);
  await expect(page.locator("#waves i")).toHaveCount(13);
});

test("the official frame stays visible and clear of the app controls", async ({
  page,
}) => {
  await start(page);
  const check = async () => {
    await expect(page.locator("#provider iframe")).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const frame = document.querySelector("#provider iframe");
      const a = frame.getBoundingClientRect();
      const issues = [];
      if (a.width < 199.9 || a.height < 199.9) issues.push("too small");
      if (
        a.left < 0 ||
        a.top < 0 ||
        a.bottom > innerHeight ||
        a.right > innerWidth
      )
        issues.push("clipped");
      for (const s of [
        "header",
        "#player",
        "#audioStatus",
        "#nowBar",
        "#cover",
        "#info",
        "#gallery",
        "#rack .spine",
        "#volumePanel",
      ]) {
        const b = document.querySelector(s).getBoundingClientRect();
        if (
          b.width &&
          b.height &&
          a.right > b.left + 1 &&
          b.right > a.left + 1 &&
          a.bottom > b.top + 1 &&
          b.bottom > a.top + 1
        )
          issues.push(s);
      }
      const r = document.querySelector("#cover").getBoundingClientRect();
      if (
        r.width &&
        !document.querySelector("#detail").classList.contains("book") &&
        Math.abs(r.width - r.height) > 1
      )
        issues.push("distorted cover");
      return issues;
    });
    expect(overlaps).toEqual([]);
  };
  await check();
  await page.click("#volume");
  await check();
  await page.click("#wall");
  await check();
  await page.click(".spine.book");
  await expect(page.locator("#nowBar")).toBeVisible();
  await check();
  await page.click("#openBook");
  await check();
});

test("catalog selection checks the version and artist, persists the ID and accepts a different official link", async ({
  page,
}) => {
  await page.route("https://itunes.apple.com/**", (r) =>
    r.fulfill({
      json: {
        results: [
          {
            trackName: "My song (feat. Guest)",
            artistName: "Someone",
            artworkUrl100: "/covers/4.jpg",
            previewUrl: "https://invalid.example/preview",
            trackViewUrl: "https://music.apple.com/song/1",
          },
        ],
      },
    }),
  );
  await matchCatalog(
    page,
    {
      ...mySong,
      strArtist: "Other",
      strMusicVid: "https://youtu.be/WRONGID0001",
    },
    {
      ...mySong,
      strTrack: "My song (Live)",
      strMusicVid: "https://youtu.be/WRONGID0002",
    },
    { ...mySong, strMusicVid: "https://youtu.be/WRONGID0003" },
    { ...mySong, strMusicVid: "https://youtu.be/WRONGID0004" },
    mySong,
  );
  await page.click("#add");
  await page.fill("#query", "My song");
  await page.press("#query", "Enter");
  await page.click("#results button");
  await page.click("#save");
  await page.click("#play");
  await expect.poll(() => ids(page)).toEqual(["TESTVID1234"]);
  await expect(page.locator("#link")).toBeHidden();
  await page.reload();
  await page.click("#library");
  await page.fill("#filter", "My song");
  await page.click("#items div button:first-child");
  await page.click("#edit");
  await expect(page.locator("#videoURL")).toHaveValue(/TESTVID1234$/);
  await page.fill(
    "#videoURL",
    "https://youtube.com.example/watch?v=TESTVID5678",
  );
  await page.click("#save");
  await expect(page.locator("output")).toContainText(
    "Enter a YouTube video link",
  );
  await page.fill(
    "#videoURL",
    "https://music.youtube.com/watch?v=TESTVID5678&list=abc",
  );
  await page.click("#save");
  await page.click("#play");
  await expect.poll(() => ids(page)).toEqual(["TESTVID5678"]);
});

test("an unmatched song gives a useful error and a Wikidata single can be resolved", async ({
  page,
}) => {
  await matchCatalog(page);
  await typedSong(page, "Unknown");
  await page.click("#play");
  await expect(page.locator("#audioStatus")).toHaveText(/No exact match/);
  await expect(page.locator("#play")).toHaveAttribute("title", "Play");
  expect(await ids(page)).toEqual([]);
  await page.route("https://www.wikidata.org/**", (r) => {
    const url = new URL(r.request().url());
    const json =
      url.searchParams.get("action") === "wbsearchentities"
        ? {
            search: [
              {
                id: "Q11",
                label: "My Song",
                description: "song by Someone Elsewhere Else",
              },
              {
                id: "Q12",
                label: "My Song",
                description: "2002 single by Someone",
              },
            ],
          }
        : {
            entities: {
              Q12: {
                claims: {
                  P1651: [
                    {
                      rank: "deprecated",
                      mainsnak: { datavalue: { value: "INACTIVE123" } },
                    },
                    { mainsnak: { datavalue: { value: "WIKIVID1234" } } },
                  ],
                },
              },
            },
          };
    return r.fulfill({ json });
  });
  await typedSong(page, "My Song");
  await page.click("#play");
  await expect.poll(() => ids(page)).toEqual(["WIKIVID1234"]);
});

test("a slow catalog result cannot start a song after skipping it", async ({
  page,
}) => {
  let complete;
  const gate = new Promise((resolve) => {
    complete = resolve;
  });
  await page.route("https://www.theaudiodb.com/**", async (r) => {
    await gate;
    await r.fulfill({ json: { track: [mySong] } });
  });
  await page.route("https://www.wikidata.org/**", (r) =>
    r.fulfill({ json: { search: [] } }),
  );
  await typedSong(page, "My song");
  const pending = page.waitForRequest("https://www.theaudiodb.com/**");
  await page.click("#play");
  await pending;
  await expect(page.locator("#play")).toHaveAttribute(
    "title",
    "Cancel loading",
  );
  await page.click("#next");
  await expect(page.locator("h1")).toHaveText("Easy On Me");
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  const first = await ids(page);
  const loaded = page.waitForResponse("https://www.theaudiodb.com/**");
  complete();
  await loaded;
  await page.waitForFunction(() =>
    document.querySelector("#detail").classList.contains("playing"),
  );
  expect(await ids(page)).toEqual(first);
  await page.click("#wall");
  await expect(page.locator("#nowPlaying")).toContainText("Adele");
});

test("a saved starter song can be matched again without a catalog request", async ({
  page,
}) => {
  const calls = [];
  page.on("request", (r) => {
    if (/(wikidata|theaudiodb)/.test(r.url())) calls.push(r.url());
  });
  await typedSong(page, "Drivers License", "OLIVIA RODRIGO");
  await page.click("#play");
  await expect.poll(() => ids(page)).toHaveLength(1);
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
  expect(calls).toEqual([]);
  await page.click("#edit");
  await page.fill("#title", "An entirely different recording");
  await page.click("#save");
  await expect(page.locator("#provider iframe")).toHaveCount(0);
  await page.click("#edit");
  await expect(page.locator("#videoURL")).toHaveValue("");
});

test.describe("with motion enabled", () => {
  test.use({ reducedMotion: "no-preference" });
  test("waves and the tonearm animate only when the provider reports playback", async ({
    page,
  }) => {
    await page.locator("#gallery").press("Enter");
    await page.click("#play");
    await expect(page.locator("#detail")).toHaveClass(/playing/);
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBe(false);
    const name = () =>
      page
        .locator("#waves i")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
    await expect.poll(name).toBe("wave");
    await expect(page.locator("#arm")).toHaveCSS("opacity", "1");
    await page.evaluate(() => window.sessions[0].report(3));
    await expect.poll(name).toBe("none");
    await page.evaluate(() => window.sessions[0].report(1));
    await expect.poll(name).toBe("wave");
    await page.click("#play");
    await expect.poll(name).toBe("none");
    await expect(page.locator("#arm")).toHaveCSS("opacity", "0");
  });
});

test("the timeline holds the requested position across incoming time updates until release", async ({
  page,
}) => {
  await start(page);
  const seek = page.locator("#seek");
  await seek.evaluate((el) => {
    el.value = "800";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    const session = window.sessions[0];
    session.time += 1;
    session.report(1);
  });
  await expect(seek).toHaveValue("800");
  expect(await page.evaluate(() => window.sessions[0].time)).toBe(62);
  await seek.dispatchEvent("change");
  expect(await page.evaluate(() => window.sessions[0].time)).toBeCloseTo(197.6);
  await seek.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(seek).toHaveValue("799");
  await expect(page.locator("h1")).toHaveText("stupid song");
});

test("a blocked SDK leaves the page usable and supports retry", async ({
  page,
}) => {
  await page.evaluate(() => {
    window.testSDK = window.YT;
    delete window.YT;
  });
  await page.click(".tile.focus");
  await page.click("#play");
  await expect(page.locator("#audioStatus")).toContainText("couldn’t load");
  await expect(page.locator("#provider iframe")).toHaveCount(0);
  await expect(page.locator("#play")).toHaveAttribute("title", "Play");
  await page.evaluate(() => {
    window.YT = window.testSDK;
  });
  await page.click("#play");
  await expect(page.locator("#provider iframe")).toBeVisible();
  await expect(page.locator("#play")).toHaveAttribute("title", "Pause");
});
