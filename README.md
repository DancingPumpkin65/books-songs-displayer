# Books & Songs

A full-screen collection at `/`. Run `npm ci` and `npm run dev` using Node 22.12+ or Node 24. Use the same browser and address each time to return to the same collection.

- Use **Wall** to browse with a swipe, mouse drag, or wheel. Select a cover or a spine to open **Shelf**. Use the arrow keys to move between items or Escape to return.
- Click or tap empty space to fade between lavender and black.
- Select **+**, choose Song or Book, enter a query, and press Enter. Choose a result for its cover and metadata, then save. Manual entries work without a catalog.
- Select the large cover to edit details, replace the image, restore the original or attach an audio file. Click the profile to rename the display or filter the library.
- Play moves the record and tonearm. Audio comes from files you attach. The external link opens the catalog listing. Books display without a record.

## Storage and sources

The library lives in IndexedDB, with the display name in local storage. Clearing site data removes local changes. Catalog requests go to Apple iTunes Search and Open Library. Newly selected catalog images load from their remote URLs. Uploaded images and audio stay in the browser.

The initial collection in `library.json` uses cover art from Deezer and Open Library. The clock follows your device. Weather is decorative. Reference screenshots and video are excluded from the build.

## Checks

Run `npm run build`. Install test browsers with `npx playwright install chromium webkit`, then run `npm test -- --workers=3`. Tests cover layout, motion, tap and keyboard interaction, persistence, cover changes, and local audio handling. The synthetic swipe test runs on touch-enabled Chromium profiles. Catalog tests use fixtures so they work offline.
