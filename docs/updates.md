# App updates and local data

ATELIER saves your clothes and looks in IndexedDB in your browser profile. A service worker keeps copies of the current interface, styles, scripts and fonts for use offline. Refreshing the app preserves the database.

## Which control to use

Open the sliders beside **Add** on any main page, including Lookbook. They open **Manage closet**. The app update controls appear once the production service worker controls the page in a normal storage session.

| What you see                         | What to do                                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Available offline**                | You can reopen the app at this address without a network. To prepare automatic cutout separately, open **Storage & offline**. |
| **Check for updates**                | Use this when you expect a new feature. It asks the browser to check the release without reloading the page.                  |
| **App update ready**                 | Choose **Update now** when your work is saved. The downloaded release can start offline.                                      |
| **Later**                            | Keep using this window. A dot beside the sliders takes you back to the update.                                                |
| **Finish edits**                     | Complete or cancel open edits, including other ATELIER windows, then try again.                                               |
| **Reload now**                       | Another window has activated a new release. This window will reopen with the current scripts, styles and saved wardrobe.      |
| **Reload app**                       | Reread your saved wardrobe and reopen the section you were using. When connected, this also checks for new app files first.   |
| **Couldn’t prepare the new version** | Keep using the working version and retry with a stable connection.                                                            |

If the installed copy predates these controls, connect, reopen it and allow the update to download. Close every ATELIER window and tab once. Give the browser a few seconds to activate the new version, then reopen the same address in the same browser profile. If you still see the earlier version, repeat this after the download completes. A previously open version may need this step before accessing all features offline. **Do not clear site data to update.** A different browser, profile, protocol, host or port can show a different wardrobe.

If you need to move to a different origin, export a full ZIP first. Include your personal color preferences only if you want them in the file. Once the other app has opened successfully, review the ZIP there. Keep the original wardrobe until the restored photos and saved looks have been checked.

## What the code does

- [App update checks](../src/pwa/useAppUpdates.ts) watch registration progress and controller changes. A first install makes the app available offline without an upgrade notice. A visible, connected page checks again hourly, on reconnection and on return after at least five minutes since its last check. Browser scheduling can delay checks when the app is suspended. A stalled first response releases the check controls after eight seconds. If the server is unreachable, **Reload app** can reopen the cached version. A late update can still finish in the background. A manual check uses [ServiceWorkerRegistration.update](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update).
- [Activation](../src/pwa/activation.ts) uses a waiting worker, explicit acceptance and a controller change. The app follows the [Vite PWA prompt approach](https://vite-pwa-org.netlify.app/guide/prompt-for-update.html) with its own controls. On supporting browsers, [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/LockManager/request) coordinate the tabs. Open edits and writes hold a shared lock. A worker change requires an exclusive lock and a final check. Only the window requesting the reload navigates.
- The [wardrobe session](../src/storage/session.tsx) rereads saved revisions on tab messages, focus and a return from suspension. An open form keeps its values. Transaction checks reject stale writes. This synchronization works independently of the release process.
- A [browser unload warning](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event) is armed for pending writes, unsaved garment changes and pending photos. Browsers can suppress it, particularly during phone app termination. Save each piece before closing. Queues and temporary sessions are held in memory.
- ZIP read and write code loads with the core app. This lets another window running this release or later make a backup while it defers its reload, even if the previous service worker cache has been removed. The optional cutout worker and model still load on demand.
- React, language catalogs and the libraries for stored data and ZIP files each have their own content-hashed module. The service worker can reuse unchanged modules when the interface changes. The browser loads all three with the app so switching languages and making backups still work offline. The build uses [Rolldown code splitting](https://rolldown.rs/in-depth/manual-code-splitting).

## Static release checklist

1. Build with `npm run build`. Serve all of `dist/` over HTTPS or localhost, including the generated worker, manifest and hashed assets. Use the same trailing-slash app path for every release.
2. Publish new hashed files before switching the HTML and service worker, or replace the static directory atomically. Keep earlier hashes during rollout if the host permits. Avoid caching a 404 or rewriting a missing script, model or Wasm file to the application HTML.
3. Revalidate the HTML, registration script, manifest and service worker. Long-lived immutable caching is appropriate for files whose names include their content hash. Serve JavaScript, fonts, WebAssembly and the manifest with their proper content types.
4. Open the previous build in two isolated Chromium windows on the same origin. Add a real garment in one. Keep an edit open in the other, deploy the new files and check for updates. Confirm that the edit survives a blocked activation. Save it, accept the update, then test both windows offline.
5. Verify the installed window has the new interface and the previous photos and saved looks. In the second window, defer reload, export and review a ZIP, then reload. Check that removing an optional photo download leaves existing photos intact.

Run [the Chromium update tests](../tests/e2e/updates.spec.ts) after a production build. The tests serve successive releases on an isolated local subpath and check HTML, CSS, JavaScript, stored data, failure recovery and offline use.
