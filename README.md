# ATELIER

A mobile-first wardrobe that starts empty. Photograph your clothes, find a piece by color, and build an outfit with an explanation you can adjust. ATELIER is a static React and TypeScript PWA. It uses the browser’s storage on this device and has no account, API key, upload service or backend.

## Quick start

Use Node.js 22.13+ in the 22.x line, or Node.js 24 or later, with npm.

```sh
npm ci
npm run dev
```

For installation, updates, model caching and offline testing, serve a production build.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort
```

Open [ATELIER on this computer](http://127.0.0.1:4174/). A development server uses another port and therefore another wardrobe. Use the same browser profile, protocol, host and port to come back to your clothes. A phone needs its own reachable HTTPS address.

## Make your first outfit

1. Tap **Photograph your first piece**, choose photos from the library or add a piece without a photo. Try a top, a bottom and shoes. A dress can take the place of both the top and the bottom.
2. Use **Add photos** during review to continue a queue. Move a pending image forward, remove it or undo its removal. You can keep an ordinary photo, crop, rotate or try **Cutout**. Check the preview against **Original** before accepting.
3. Set the category. Accept or edit the suggested name and colors. For patterns, use **Pick from photo** on the fabric, then choose a main color and an accent. The color wells and six-digit hex fields also work without a photo. Add season and occasion tags if useful.
4. Save each piece. Only saved pieces survive closing the tab. In **Closet**, search for words such as `blue travel`, or combine **Filter & sort** with a category. Both main and accent colors count. You’ll find navy under blue.
5. Open **Lookbook**. Tap the match percentage to see the palette, touch any swatch for an explanation and try **Quieter palette** or **Stronger contrast**. If a single change improves the displayed score, try the suggested piece from your closet.
6. Bookmark the combination, then tap **Name look**. Find it again in **Saved** by name, garment, color or occasion.

## Using the wardrobe

- **Lookbook** lets you swipe a row, tap a neighboring piece or use the left and right arrows when the current piece has keyboard focus. Tap the current garment to view it and compare alternatives. A hat can be left out. Switch between **Top + Bottom** and **Dress** when you own both. A dress is one garment and can be bookmarked alone. Two garments are required for a match score.
- **Best Fit** searches the active outfit type. Locks protect pieces during matching, shuffle and changes to style or temperature. A deliberate manual replacement can release that row’s lock. A conflicting lock must be released before changing outfit type.
- **Plan a look** starts from Lookbook, the match breakdown or **Build around this piece** in Closet. Choose an occasion, season and palette. The first option is Best Fit. Each alternative changes one garment. Compare before applying. Undo returns to the earlier look.
- On a garment with a print, tap **Main** or **Accent**. **Style this color** opens The Edit with that shade where the outfit allows it. When another piece has a close shade, **Find similar shades** opens Closet with both pieces. You can also start from a swatch in the match explanation. Clear the shade filter to see every color again.
- **The Edit** explains eight styling ideas with diagrams, swatches and eligible pieces from this closet. Selecting a guide leaves the wardrobe unchanged. Applying a suggested pairing uses items already present.
- **My colors** is optional. Open it from The Edit, the match breakdown or Manage closet. Choose a swatch or sample one to three spots in a photo. Try a soft, balanced or bold contrast and choose whether you prefer warm or cool clothing. Preview a look with one of your own pieces before deciding. Only an explicit save stores your swatch and preferences. The reference photo is discarded on exit. Remove the swatch any time in My colors.
- **Closet → Select** supports bulk tagging, removing tags, archiving and restoring. Check the selected count when filtering. Archived items are excluded from new matches. Saved looks keep their references and can explicitly restore missing pieces.
- For a smaller transfer, open **Closet → Select**, choose pieces, then **Export → Download selection**. You can include saved looks made entirely from those pieces. Select archived garments from the archive separately. The ZIP includes the chosen garments, photos and tags. Current locks, personal colors and overall settings stay on this device.
- **Saved** preserves named looks, their garment references and styling preferences. Editing a linked piece updates the look. Changing categories preserves the old version in saved looks. Wearing a saved look restores its preferences and clears current locks.

[Photography and cutouts](docs/photography.md) covers editing, memory, image formats and fallbacks. [Color and matching](docs/color.md) explains what the app measures and where styling judgement enters. [Validation](docs/validation.md) records the browser and public-photo checks, their limits and the remaining device work.

## Privacy and recovery

The active wardrobe, archives, saved looks, settings and processed garment photos live in IndexedDB. ATELIER reads only photos you select. A single transaction updates the wardrobe and its photos, including removing a photo once its last reference is gone. Cross-tab revision checks prevent an older edit from silently replacing a newer one. If browser storage fails, the app labels the temporary tab-only closet. Unreadable existing data is left alone until an explicit recovery.

**Download a backup before clearing site data, changing browsers or moving devices.** A browser can evict local data. Install status and offline availability do not guarantee retention.

In **Closet → Manage closet**, choose **Download backup**. The unencrypted ZIP includes garments, photos, locks, archive state, colors, tags, plans and saved looks. The skin swatch and personal color preferences are excluded unless you check the inclusion box. Treat the ZIP as private.

**Restore backup** validates references, image formats and decoded dimensions before applying changes. Review the totals. A selection ZIP offers only **Add new items**.

Each ZIP is limited to 128 MiB, with at most 10 MiB per entry. If a full backup exceeds the limit, export smaller groups. A selection transfer leaves out any looks that span groups, so group pieces together when you want their saved looks. Include the same piece in several groups if needed.

- **Add new items** adds new pieces and saved combinations, preserves local edits and settings, and skips conflicts. A known archived or saved-only piece stays out of the active closet. Reimporting the same file does not duplicate records. Independently created pieces with different identifiers can still look alike. Undo is available until another change supersedes the import.
- **Replace wardrobe** overwrites the device collection. An existing wardrobe requires a second confirmation. A profile in the file replaces the local profile. With no profile in the file the local choice stays in place. Replacement is irreversible without a prior backup.

Current exports use format v3. Imports also accept v1 and v2. Legacy lower-garment keys migrate to Bottom without rewriting personal names or photo references. Only exact, untouched starter entries are removed. Personal edits stay available. Outfits that still contain samples are shown separately in **Earlier looks** for reference. They cannot repopulate the closet. The supplied prototype JPEGs serve those historical references. There is no demo installation or generated fashion photography.

## Offline use and hosting

Deploy the entire contents of `dist/` on a static HTTPS origin. Localhost works for development. Use a trailing slash on a subdirectory URL. Keep the address stable. Serve JavaScript, fonts, the web manifest and WebAssembly with their proper MIME types. Serve the ONNX file as binary. Avoid HTML rewrites for missing assets. Revalidate `index.html`, `sw.js`, `manifest.webmanifest` and `registerSW.js`. Hashed assets can be cached long-term. Opening `index.html` from disk bypasses the PWA setup.

On first visit, connect and wait for **Available offline** in Manage closet. Use Install or Add to Home Screen where the browser supports it. After setup the core app works offline, including manual photo corrections, color sampling, matching and ZIP operations.

- **Storage & offline** shows the local photo count, the browser’s storage estimate where available and the optional cutout download. Automatic cutout needs about 19.5 MB on its first use. Download it ahead of time for offline use. Removing the download leaves saved garments intact.
- **Check for updates** requests the latest service worker. When an update is ready, finish drafts, close every ATELIER window and tab for a moment, then reopen. This gives the waiting worker time to activate. ATELIER does not force-refresh a running session. See the [service worker lifecycle](https://web.dev/articles/service-worker-lifecycle).

## Development and checks

React components live in `src/components/`, styling in `src/styles/`, and pure wardrobe, color and matching rules in `src/domain/`. IndexedDB, schema migration, session coordination and backup boundaries are in `src/storage/`. The on-demand worker and mask drawing live in `src/photo/`. The static build includes `licenses.md`, `notices.txt` and `model-notices.txt`.

Chromium is the primary target for this iteration. Playwright runs isolated profiles against a production preview on port 4173. Build before browser tests. Additional WebKit and Firefox profiles remain configured.

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e -- --project=mobile --project=desktop --workers=2
```

The test suite uses separate fixtures. The public listing photos used for manual evaluation are excluded from both the repository and the distributable app.
