# Working on ATELIER

ATELIER is a mobile-first, local-first React 19 and TypeScript PWA. Vite builds a static site. A new wardrobe starts empty. Keep user photos, color analysis and matching on the device.

## Branches and pull requests

- Check the GitHub issue tracker and fetch `origin/main` before starting a feature. Create a separate `feature/<short-description>` branch from the latest `origin/main` for **each** feature. Include its tests, translations and documentation on that branch.
- Keep unrelated work on separate branches. Use `docs/<short-description>` for standalone documentation and `fix/<short-description>` for standalone fixes. Start dependent features from updated `origin/main` after their prerequisites merge.
- Push each branch and open one pull request per feature with **`main` as the explicit base**. Link related issues, describe storage and offline behavior, and report the checks run and any gaps. Verify the diff and checks before merging through the pull request. Do not push feature commits directly to `main` or `master`.
- The Pages workflow currently deploys `master`. Merging into `main` does not publish a release or change the repository default branch.

## Local setup

Use Node.js 22.13 or newer within 22.x, or Node.js 24 or later, with npm. Run commands from the repository root. Use the committed package-lock.json for reproducible installs.

```sh
node --version
npm ci
npm run dev
```

Open the URL Vite prints. No backend, database server, account or separate model installation is required.

### Environment variables

No .env file or API keys are required. Pages sets `VITE_SOURCE_REVISION` to the deployed commit for the source link. Local builds default to `master`. Vite supplies `import.meta.env.BASE_URL` from the relative base in `vite.config.ts`. Playwright reads `CI` to disable reuse of an existing preview server when set to a nonempty value. On macOS the configuration sets `CFFIXED_USER_HOME` for Firefox automatically.

### Production preview

Use this for installation, service workers, updates and offline testing.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort
```

Open [the preview](http://127.0.0.1:4174/). Keep the same browser profile, protocol, host and port to revisit a wardrobe. The development server, preview and test server use separate origins. A phone needs a reachable HTTPS address for PWA testing.

## Architecture

| Path                             | Responsibility                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/main.tsx`, `src/App.tsx`    | Mount React, connect the wardrobe session to screens, coordinate dialogs and app updates.                                      |
| `src/components/`, `src/styles/` | Screen components, interaction hooks, navigation and responsive CSS.                                                           |
| `src/domain/`                    | Pure garment, outfit, matching, palette, image geometry, planning and calendar rules. Start with `types.ts` and `wardrobe.ts`. |
| `src/storage/`                   | React session, IndexedDB transactions, schema validation, migrations, ZIP backup and merge logic.                              |
| `src/photo/`, `src/models/`      | Browser image processing, workers, local ONNX cutouts and PNG exports. The model is tracked in Git.                            |
| `src/pwa/`, `vite.config.ts`     | Update lifecycle, manifest, Workbox precaching and optional runtime assets.                                                    |
| `public/`                        | Icons, notices and historical garment images. Keep new wardrobes empty.                                                        |

## Development conventions

- Inspect the working tree before editing. Preserve unrelated changes. Edit source files and leave generated output in `dist/` and test artifacts out of commits.
- Follow strict TypeScript and use type-only imports for types. Biome organizes imports and uses two spaces, single quotes, a 100-column target and semicolons only where needed. `npm run format` writes fixes across the repository. Review the diff, especially in a dirty checkout.
- Keep decisions in pure domain functions and pass changes through the wardrobe session. Preserve linked photos, saved looks, calendar history and cross-tab conflict checks. Test migrations and import round trips when changing stored data.
- Support touch and keyboard input, accessible names, visible focus and narrow layouts. Keep manual photo and color controls usable when optional workers are unavailable.
- Read [color and matching](docs/color.md) before changing scoring and [photography](docs/photography.md) before changing image processing. Keep evaluation photos out of the app and repository. Use test fixtures for reproducible cases.

## Checks and tests

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e -- --project=mobile --project=desktop --workers=2
```

- `check` runs Biome and TypeScript. `test` runs Vitest once over `src/**/*.test.ts`. Place focused tests beside the affected module. For example, run `npm test -- src/domain/plan.test.ts`.
- `build` type-checks and builds `dist/`. Rebuild after source changes before browser tests. Playwright starts a production preview on port 4173 and can reuse a local server there. Keep that port free of unrelated previews.
- Add browser workflows under `tests/e2e/`. Chromium mobile and desktop are the primary targets. For all configured projects, also run `npx playwright install webkit firefox` followed by `npm run test:e2e`. Project exclusions are in `playwright.config.ts`.
- Run `npm run test:e2e -- --config playwright.storage.config.ts` for [large offline transfers](docs/validation.md#large-offline-backup-check). It creates a 136 MiB fixture at runtime. The ordinary browser suite omits this high-memory test.
- Report checks run and any gaps. See [validation notes](docs/validation.md) for device coverage and limitations. Use a disposable browser profile for destructive recovery tests.

## Privacy and recovery

The active wardrobe, laundry, archives, saved looks, calendar, packing lists, settings and processed garment photos live in IndexedDB. ATELIER reads only photos you select. A single transaction updates the wardrobe and its photos, including removing a photo once its last reference is gone. Cross-tab revision checks prevent an older edit from silently replacing a newer one. If browser storage fails, the app labels the temporary tab-only closet. Unreadable existing data is left alone until an explicit recovery.

**Download a backup before clearing site data, changing browsers or moving devices.** A browser can evict local data. Install status and offline availability do not guarantee retention.

In **Manage closet**, choose **Download backup**. The unencrypted ZIP includes garments, photos, purchase prices, locks, laundry and archive state, colors, tags, calendar history, plans, packing lists and saved looks. The skin swatch and personal color preferences are excluded unless you check the inclusion box. Treat the ZIP as private.

For selected garments, choose **Closet → Select → Export → Download selection**. You can include saved looks made entirely of those pieces. Export archived garments separately. Selection files omit calendar entries, packing lists, locks, personal colors and purchase prices, including prices inside saved looks.

**Compare backup** is read-only. Use the same validation as restore, compare photo content and wardrobe records, and invalidate a result when the local revision changes. A selection file cannot confirm a full backup. Report intentionally omitted personal colors separately. Keep filenames and personal data out of stored status.

**Restore backup** validates references, image formats and decoded dimensions before applying changes. Review the totals. A selection ZIP offers only **Add new items**.

A single ZIP is limited to 128 MiB and each entry to 10 MiB. Full backups above 128 MiB split automatically. Choose **Download in parts** for a smaller transfer when the wardrobe has two or more personal photos. Each generated part stays within 32 MiB. Keep the full set together (up to 32 ZIPs and 512 MiB combined). Check every download before clearing the original. Select all parts at once in **Restore backup**. A selection transfer stays a single ZIP and leaves out looks that span groups.

Keep the existing manifest in the first part and one copy of each photo across the set. Every part carries a matching set ID, part number and total in `part.json`. Check the expected wardrobe revision during export. Validate the entire set before offering an import and apply it through one wardrobe transaction. Preserve single-file compatibility.

- **Add new items** adds new pieces, saved combinations, unoccupied dates and new packing lists. It preserves local edits, occupied dates and settings, and skips conflicts. A known archived, laundry or saved-only piece stays out of the active closet. Reimporting the same file does not duplicate records. Independently created pieces with different identifiers can still look alike. Undo is available until another change supersedes the import.
- **Replace wardrobe** overwrites the device collection. An existing wardrobe requires a second confirmation. A profile in the file replaces the local profile. With no profile in the file the local choice stays in place. Replacement is irreversible without a prior backup.

Imports accept versions 1 through 8. Exports use v8 for packing lists, v7 for laundry, v6 for purchase prices and v5 for outerwear, including layers found only in saved looks or calendar entries. Other wardrobes use v4 for calendar entries or an explicitly included intensity preference, and v3 otherwise. Legacy lower-garment keys migrate to Bottom without rewriting personal names or photo references. For known garments, merging keeps local prices even when incoming looks use a different price. Store prices in integer minor units and use all confirmed wears for cost per wear. A garment belongs to at most one of the active closet, laundry or archive. Keep laundry out of matching and include it in wear statistics. Never mark a garment clean automatically when reopening a look.

Packing lists derive clothes from the calendar over inclusive civil dates and store extra pieces by ID. Reconcile packing checks when a day, garment or laundry status changes. Never silently pack a dirty garment. Merge keeps existing list IDs and calendar dates. The downloadable text checklist contains names and dates. Exclude prices, photos and internal IDs.

Only exact, untouched starter entries are removed. Personal edits stay available. Outfits that still contain samples are shown separately in **Earlier looks** for reference. They cannot repopulate the closet. The supplied prototype JPEGs serve those historical references. There is no demo installation or generated fashion photography.

## Offline use and hosting

Deploy the entire contents of `dist/` on a static HTTPS origin. Localhost works for development. Use a trailing slash on a subdirectory URL. Keep the address stable. Serve JavaScript, fonts, the web manifest and WebAssembly with their proper MIME types. Serve the ONNX file as binary. Avoid HTML rewrites for missing assets. Revalidate `index.html`, `sw.js`, `manifest.webmanifest` and `registerSW.js`. Hashed assets can be cached long-term. Opening `index.html` from disk bypasses the PWA setup.

On first visit, connect and wait for **Available offline** in Manage closet. Use Install or Add to Home Screen where the browser supports it. After setup the core app works offline, including manual photo corrections, color sampling, matching and ZIP operations.

- **Storage & offline** shows the local photo count, site storage estimate where available, and the optional 19.5 MB cutout download. Download ahead of time for offline use. Removing this download leaves your photographs intact.
- If supported, **Request persistent storage** asks the browser to protect local data when space runs low. The browser can decline. Clearing site data still removes the wardrobe. See [browser storage persistence](https://web.dev/articles/persistent-storage).

### Refresh the interface and local data

**Manage closet → App updates** separates checking for app files from reopening the saved wardrobe. See the [update behavior and release checklist](docs/updates.md).

- **Check for updates** looks for new app files. A ready release offers **Update now** or **Later**. The settings icon keeps a dot after deferral. A completed download can be applied offline.
- **Reload app** reopens the current section and rereads the saved wardrobe. When connected it checks for new app files first. **Reload now** appears if another window has activated them.
- Finish edits and save outstanding photos first. The app never automatically reloads a running tab. If upgrading from an earlier version without the in-app updater, close all ATELIER tabs and installed windows once after the download. Wait a few seconds, then reopen the same address. Keep your site data.
