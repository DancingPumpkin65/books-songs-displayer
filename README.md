# Books & Songs

A full-screen, local-first collection. Run `npm ci` and `npm run dev` using Node 22.12+ or Node 24. Use the same browser and address each time to return to your collection. Run `npm run build` to generate the static site in `dist/`.

## Browse

- **Wall** shows a continuously moving row of songs above a shelf of books. Move the pointer over a cover to enlarge it, move toward either edge to steer, or swipe, drag or scroll. The row resumes after the pointer rests. The pause button remembers your preference. Reduced motion disables automatic movement.
- **Swap** (⇅) exchanges the rows. Books scroll through the middle and records appear as narrow spines. The layout persists across reloads.
- Select a cover or a spine to display it. **Shelf** recalls the last selection from the bottom row. The previous and next controls stay within the same media type. Use the open-book icon to see the title page and your bookplate.
- Focus the carousel and press the arrow keys to browse. Press Enter to open the centered item, or Escape to return to the wall.
- Tap empty space to fade between lavender and black.

## Manage your collection

Select **+**, choose Song or Book, enter a query and press Enter. Choose a result for its cover and metadata, then save. Manual entries work without a catalog. Select the large cover or the player thumbnail to edit details, upload a new image, restore the original or remove an item.

The profile at the top left lets you change your local name and photo and filter the library. There is no password, server account or cross-device sync. New libraries start with 40 songs and 42 books. Existing saved libraries keep their own contents.

## Listen

**Play** uses audio you supply. For an unlinked song, choose **Choose audio and play** to attach a file once. You can also open an external YouTube Music search or preview the vinyl animation silently. Embedded playback does not stream or download music from third-party services.

For several recordings, click the profile and **Match local songs**. Select files named with a title or an artist and title, such as `01 Artist - Title.mp3`. Review matches and save the ones you want. Files with ambiguous matches and songs that already have audio are skipped. Playback formats depend on the browser.

## Storage and sources

This app stores the collection, recordings, custom covers and avatar in IndexedDB. The display name, row placement and motion preference live in local storage. Clearing site data deletes your changes. Uploaded files stay in the browser.

Catalog searches use Apple iTunes Search and Open Library. Newly selected catalog covers load from remote URLs. The starter data in `library.json` links to Deezer and Open Library. The clock uses device time. Weather is decorative.

## Verification

Install the browser engines with `npx playwright install chromium webkit`, then run `npm test -- --workers=3`. Playwright builds and serves the production bundle. Tests cover keyboard and pointer input, touch, the continuous carousel, swaps, the book reveal, library editing, migration, profile persistence, audio matching and playback. Catalog tests use fixtures. Synthetic swipe input is specific to the touch-enabled Chromium profiles.
