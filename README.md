# Books & Songs

A full-screen, local-first collection. Run `npm ci` and `npm run dev` using Node 22.12+ or Node 24. Use the same browser and address each time to return to your collection. Run `npm run build` to generate the static site in `dist/`.

## Browse

- **Wall** shows a continuously moving row of songs above a shelf of books. Move the pointer over a cover to enlarge it, move toward either edge to steer, or swipe, drag or scroll. The row resumes after the pointer rests. The pause button remembers your preference. Reduced motion disables automatic movement.
- **Swap** (⇅) exchanges the rows. Books scroll through the middle and record sleeves turn toward the center of the shelf. Each sleeve and its thin edge share a tap target. The layout persists across reloads.
- Select a cover or a spine to display it. **Shelf** recalls the last selection from the bottom row. The previous and next controls stay within the same media type. Use the open-book icon to see the title page and your bookplate.
- Focus the carousel and press the arrow keys to browse. Press Enter to open the centered item, or Escape to return to the wall.
- Tap empty space to fade between lavender and black.

## Manage your collection

Select **+**, choose Song or Book, enter a query and press Enter. Choose a result for its cover and metadata, then save. Manual entries work without a catalog. Select the large cover or the player thumbnail to edit details, upload a new image, restore the original or remove an item.

The profile at the top left lets you change your local name and photo and filter the library. There is no password, server account or cross-device sync. New libraries start with 40 songs and 42 books. Existing saved libraries keep their own contents.

## Listen

Select a song, then press **Play**. The [official YouTube player](https://developers.google.com/youtube/iframe_api_reference) opens inline. It can play the full available video, with no 30-second cutoff in the app. You don’t need to upload a recording, install a downloader or supply an API key. YouTube controls availability, sign-in requirements and ads. A device that blocks autoplay may require a tap inside the player.

The 40 starter songs include verified video IDs. For other songs the app looks up the title and artist in [TheAudioDB](https://www.theaudiodb.com/free_music_api) and [Wikidata](https://www.wikidata.org/wiki/Property:P1651), then checks YouTube’s public title and publisher metadata. Coverage varies. To choose a specific version or replace a blocked video, select the cover, paste a YouTube video URL in **YouTube link**, and save.

Drag the timeline to seek. The speaker controls volume and remembers your preference. The record, tonearm and animated bars follow the player’s reported state. The bars are a visual indicator, with no access to the audio signal. Use **Wall** to keep browsing while the video remains visible. The compact bar lets you pause, stop or return to the song. The queue advances through songs only. Hiding the tab or opening the library editor pauses playback.

### Implementation notes

[Spotless](https://github.com/fjenn/spotless) separates its native playback engine from [queue state](https://github.com/fjenn/spotless/blob/main/crates/core/src/state.rs). This app keeps the selected book or record separate from the playing song. A session counter discards late results after a skip, and automatic advance can reuse the active frame. [RustyPipe’s track model](https://github.com/TeamPiped/rustypipe/blob/main/src/model/mod.rs) informed the separation of provider IDs from titles, artists and display artwork. The browser app uses its own JavaScript implementation. YouTube handles media delivery entirely inside its [visible embedded player](https://developers.google.com/youtube/terms/required-minimum-functionality).

## Storage and sources

This app stores the collection, matched video IDs, custom covers and avatar in IndexedDB. The display name, row placement, volume and motion preference live in local storage. Clearing site data deletes your changes. Uploaded images stay in the browser. Playback ignores files attached in earlier versions.

Catalog searches use Apple iTunes Search and Open Library for metadata and images. Newly selected catalog covers load from remote URLs. Pressing **Play** loads the YouTube API and sends the video ID to YouTube. Automatic lookups for new songs also send title and artist information to the metadata services above. The clock uses device time. Weather is decorative.

## Verification

Install the browser engines with `npx playwright install chromium webkit`, then run `npm test -- --workers=3`. Playwright builds and serves the production bundle. Tests cover keyboard and pointer input, touch, the continuous carousel, swaps, the book reveal, library editing, migration and profile persistence. The playback tests simulate the provider to check seeking, queue transitions, artwork, rejected matches, blocked embeds and retry behavior. They never stream recordings. Synthetic swipe input is specific to touch-enabled Chromium profiles.
