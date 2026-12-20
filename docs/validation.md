# ATELIER validation

This iteration prioritized Chromium. Results below are local measurements with isolated browser profiles on a MacBook Air. The mobile runs emulate viewport, input and device characteristics. Physical cameras and phone performance still need device testing.

## Large offline backup check

The [multipart tests](../tests/e2e/multipart.spec.ts) exercise local export, retries, out-of-order restoration, incomplete sets, mixed sets, personal color opt-in and concurrent edits. The [storage tests](../src/storage/multipart.test.ts) check size limits and invalid references.

Run the [large offline transfer](../tests/e2e/large-backup.storage.ts) after a production build with `npm run test:e2e -- --config playwright.storage.config.ts`. It runs one browser at a time in disposable profiles, with tracing disabled to avoid duplicating large files. Keep several hundred MiB of free storage available.

The production-preview run used 17 fixture JPEGs padded to 8 MiB each with distinct final bytes. The 136 MiB photo collection triggered automatic splitting into six ZIPs. Each file stayed below 32 MiB. With the network disabled after setup, a fresh browser profile restored the files selected in reverse order. After reload, the full wardrobe record matched, including prices, a saved look, a calendar entry and a packing list. All 17 photo types, lengths and final bytes matched. **Compare backup** checked the records and every photo byte in both the original and restored wardrobes. This passed in Playwright mobile Chromium, desktop Chromium, WebKit and Firefox on the Mac. This checks transfer and storage. It does not measure phone memory limits or native file picker behavior.

## Earlier Chromium release

- TypeScript, Biome and the production build passed. Vitest passed 224 tests in 30 files. Playwright passed 433 checks in 35 files across two Chromium profiles, 218 on mobile and 215 on desktop. The [accessibility tests](../tests/e2e/accessibility.spec.ts) include 55 axe scans in each profile using WCAG A and AA rules through 2.2. Automated scans cannot establish full accessibility.
- The packaged source installed offline from a populated npm cache into an empty folder. Checks, tests and the build passed there too. All 36 files in the resulting production build matched the static ZIP byte for byte.
- The service worker precaches 25 entries totaling 906.69 KiB before transfer compression. The 19.5 MB automatic cutout download stays optional. Core features including backup and restore work without that download.

### Startup measurements

Lighthouse 13.8.0 ran three times each on the mobile and desktop welcome pages. Performance was 96 on mobile and 100 on desktop. Accessibility, best practices and SEO were 100 on both. Median first contentful paint was 0.9 and 0.2 seconds respectively. Largest contentful paint was 2.9 and 0.6 seconds, cumulative layout shift was 0.003 and 0.002, and total blocking time was 0 ms on each. The welcome page transferred 314 KiB. Mobile largest paint is slower than in the earlier baseline. Opening a populated wardrobe, running a model and taking photos are outside this audit.

We also served the two most recent builds with gzip, alternating them three times on fresh 390 × 844 Chromium profiles with 4× CPU slowdown, 150 ms latency and a 1.6 Mbit/s download cap. A browser observer recorded two animation frames after the first capture button entered the page. The temporary opening screen now uses the preloaded heading font. The italic face loads when needed. Median time to that button fell from 2,061 to 1,723 ms. Median layout shift was 0.0001 before and 0.0023 after. Median time to the same control on a subsequent offline reload was 87 ms in the final build. These measurements use browser throttling and a specific control. Lighthouse uses its own simulated timing.

### From an empty closet to a saved outfit

- At 320 × 568, 390 × 844 and 1,235 × 1,345, a new closet started empty. The settings icon and Skin tone were present. The Edit appeared after adding clothes.
- Quick save took three listing photos through the actual queue. The plaid shirt suggested `#C64E4F` and `#3A1D1F`. The jeans suggested `#172234` and the shoes `#C8C4B8`. The app called the last shade beige under the lighting in the photo. The listing describes white leather. Swatches stay editable.
- After the first cutout the remaining work ran offline. We filtered by red and blue, switched the palette to stronger contrast, inspected the explanation, bookmarked and exported. The v3 ZIP measured 439,752 bytes. After restoring into fresh offline-ready profiles, all three images decoded at 822 × 1,167, 1,100 × 1,238 and 284 × 257. The exported and restored wardrobe manifests matched, along with every photo byte.
- In a second run, the new batch editor opened the older 826,126-byte **City weekend** backup below. We ran Auto cutout on its three existing images and saved the batch on six layouts, including 480 × 320 and 844 × 390. The new ZIP was 432,984 bytes. All names, colors, tags, locks, preferences, garment IDs and the linked bookmark survived. This size difference reflects the particular images and edits.
- The test queue included a photo of a rose-print dress alongside three other garment photos at 320 and 390 pixels. The dress replaced both the top and the bottom. We switched back to separates, locked a bottom, reopened the saved dress outfit, reloaded offline and decoded the fitted 558 × 1,280 image. We opened its accent swatch in The Edit.
- The selection toolbar was checked in touch and desktop Chromium at 89 widths from 320 to 1,440 pixels. All four controls stayed within their containers and were at least 44 CSS pixels tall.

### More demanding photos

The first 25 listing images in the earlier study were reprocessed, then 12 additional pieces were tried. Each queue started in a fresh mobile profile on localhost. The first preview took 1,803 and 1,817 ms respectively. The next 35 ran offline. Median times by group were 1,510 and 1,598 ms, including saving the previous item and opening the next. These are end-to-end lab observations, including the test driver. The resulting wardrobe ZIPs were 3,473,780 and 2,370,902 bytes.

Five previews flagged possible edge problems. Two striped knits lost fabric against bedding or a rug. A lavender top retained hanger detail. A green trouser photo retained floor between the legs. The V-neck had uncertain edges. At 320, 390 and 1,235 pixels, scripted taps on manually chosen outlines restored the missing fabric in the two knits and cleared background around the hanger and between the legs. Some shadows and fine edges still need judgement. The preview and the manual tools remain available on every photo.

The additional sources below give both the uncut suggestion and the current assisted preview. These colors are observations of the photographed scene. The actual textiles and camera settings are unknown.

| Source                                                                                                                       | Full photo          | Assisted preview    |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------- |
| [Lilac silk blouse](https://www.ebay.co.uk/itm/166938781431)                                                                 | `#64386D`           | `#7C498B`           |
| [Lavender top on a hanger](https://poshmark.com/listing/Plus-size-1X-lilac-lavender-purple-top-1X-65e5d974ffb5d08ed1d2ea0f)  | `#B99EB6`           | `#BD9FBA`           |
| [Striped polo](https://www.depop.com/products/taygen_hipbie-polo-ralph-lauren-blue-red-d149/)                                | `#434C61` `#EAE3D6` | `#57637E` `#AE6150` |
| [Striped mohair](https://www.ebay.com/itm/125729498940)                                                                      | `#CFAACB` `#050505` | `#D2B4CE` `#08080A` |
| [Fine stripes](https://www.depop.com/products/jordandemario16-striped-brandy-oversized-sweater-worn/)                        | `#352E28`           | `#3C332C`           |
| [Green cargo trousers on wood](https://www.depop.com/products/kellyobx1-army-green-cargo-pants-from/)                        | `#423E25`           | `#403B1B`           |
| [Green cargo trousers on a rug](https://poshmark.com/listing/Mango-Green-Cargo-Pants-Utility-Style-683ca9f2ff353aa7b971fee1) | `#998979`           | `#888268`           |
| [Blue striped V-neck](https://www.depop.com/products/miettestigler-vintage-no-boundaries-striped-sweater/)                   | `#060C24` `#DFE0D7` | `#4578C8` `#CAD9D7` |
| [Multicolored ribbed knit](https://www.depop.com/products/zachj0-coogi-style-3d-knitted-sweater/)                            | `#B9BA78` `#1D4047` | `#CBD08B` `#263C2D` |
| [Pleated midi skirt](https://www.depop.com/products/smotzek1-vintage-early-90s-talbots-green/)                               | `#2E5D6A` `#CE4D58` | `#40676F` `#BF454C` |
| [Floral summer skirt](https://www.depop.com/products/dianavallec-multicoloured-floral-midi-skirt-floral/)                    | `#481F14` `#585A4E` | `#33170E` `#C37641` |
| [Floral maxi skirt](https://poshmark.com/listing/Agnes-Dora-Floral-Maxi-Skirt-Teal-and-Red-68c973b9149377510e107f6c)         | `#426755` `#7F2B13` | `#426956` `#8C2B1A` |

**Stability check.** Each of the 37 assisted previews was sampled at 72 × 72 with five slight changes in framing. Four moved one edge in by 0.9%. The fifth trimmed all edges by 0.8%. We compared the original and revised samplers on the same 185 pairs. The test included small prints and dark or pale garments. A primary color jump over 0.10 Oklab distance occurred in 9 comparisons with the earlier sampler and none with the revised one. The main or accent shade label changed in 52 comparisons before and 12 after. Color name boundaries and small accents still matter. We used these images for development, so this measures stability on familiar inputs. It does not establish color accuracy on new photographs.

### Personal color and speed

- Tests cover all 18 skin references, custom colors, sample quality warnings, controlled drapes, garment and accent comparisons, outfit scoring, locked pieces and temperature restrictions. A fabric check, pairing and color card are all possible offline. The test profile and example colors use known input values. They do not establish a biological classification or a universal preference.
- On a synthetic closet with two swatches per garment and no photos, Chromium ran at 4× CPU slowdown. After simplifying a checkmark and depth indicator that triggered a slow font fallback, first opening My colors went from 148 to 65 ms for 100 pieces, 146 to 80 ms for 320, and 160 to 109 ms for 800. The longest observed task in the 800-piece check dropped from 123 to 60 ms. The action timing includes targeting the button and two animation frames. These are individual lab runs. They measure interaction speed in a synthetic dataset.

### Updates and data integrity

- Starting with the previous release without the updater, a closet with 25 public garment photos and one bookmark survived the switch at 390 and 1,235 pixels. Reopening immediately after closing the old tab could still show the old interface. Waiting 1.2 seconds in the test allowed the downloaded worker to activate. The new app opened offline with all 25 image files byte-identical.
- A four-piece closet compared a red plaid shirt and a dark tee over the same jeans and shoes. With the test swatch `#D8AB90`, cool, bold and muted preferences and a quieter outfit palette, the first outfit scored 91%. The proposed navy swap scored 96%. Changing the same swatch’s clothing preferences to warm, balanced and clear reversed the recommendation. Plaid scored 95% and navy scored 89%. These percentages compare the outfits under the chosen settings. We checked the explanation and exported both outfit boards. We also named a saved look and marked one date worn and one planned. After an offline reload, a default v4 ZIP excluded the profile. A second ZIP included the profile by choice. A fresh offline restore at 320, 390 and 1,235 pixels preserved the entire manifest and every photo byte.

- Two real builds were served in succession at the same address. We saved a look, opened another window, downloaded the new version, went offline and updated the first window. The second stayed on the earlier UI until explicitly reloaded. It made its first ZIP offline. The unchanged React module was reused at both 390 and 1,440 pixels.
- The [update suite](../tests/e2e/updates.spec.ts) checks changed HTML, styles and scripts, hourly checks and reconnection, installation with edits open elsewhere, partial downloads, a failed host, a stalled network check and reopening the same section. **Later** keeps the current screen. A failed check still allows a reload from the cache.
- The [photo edit tests](../tests/e2e/edit-photos.spec.ts) compare SHA-256 digests, saved and calendar links and actual IndexedDB keys. A deliberately failed final photo write leaves both originals untouched. On retry both edits commit together. Undo restores the previous photos. A rejected restore offers **Retry undo** while the revision is current. Another window changing a piece prevents an older review from overwriting it.
- Import tests span v1 through v4 and cover selective transfers. They include checks for legacy photos, archive state, personal color opt-in, occupied calendar dates and repeated transfers. A static package at `/wardrobes/atelier/` passed strict MIME checks, offline model use, a bookmark, styling guides, personal color, wear history, app reload and ZIP review. No application request left that subdirectory in this test.

## Earlier Chromium baseline

The sections below record the initial personal-closet milestone. They retain the original results so that changes in capture, color names, packaging and speed can be compared. Current behavior is summarized above.

- The earlier run passed 172 tests across 22 Vitest files and 257 Playwright checks across 25 spec files. The latter comprised 130 mobile and 127 desktop runs in Chromium. The accessibility spec includes axe scans at 37 points in each profile.
- The source ZIP installed from a warm npm cache in a clean folder. Type checking, Biome, unit tests and a production build passed. The rebuilt static files matched the deployable ZIP byte for byte. The static package also ran under a nested path with a strict MIME check. It restored a bookmark after offline reload and served the styling guides without requests outside its own directory.

### First outfit

On a fresh profile, wait for the service worker, switch the browser offline and reload. Use the public plaid shirt, indigo jeans and white shoes linked below.

1. Import all three as a queue. Crop the shirt and compare the original. Assign Top, Bottom and Shoes. Review each color before saving.
2. With the bottom locked, choose stronger contrast. The explanation connects the light gray of the shoes with the much darker navy jeans. Name the look **City weekend**.
3. Find the jeans with the Blue filter and combine with season and occasion tags. Download the ZIP and restore in a second offline-ready profile.
4. Reopen the restored look and check all three decoded images, its name, tags, lock and palette preference.

This flow passed at 320 × 568, 390 × 844 and 412 × 915. The three-photo ZIP was 826,126 bytes. There were no off-origin requests in the recorded flow. A separate run confirmed that a dress takes both body rows, a lock prevents the switch and a saved dress can be worn again without duplicating it.

**Dress photos.** We removed the background of a long floral dress, fitted the clear margins and switched between Dress and Top + Bottom at 390 × 844, 320 × 568, 844 × 390 and 1,440 × 900. After an offline reload the dress occupied one full-length row and the 558 × 1,280 photo decoded. A separate pass through the first three layouts erased a hanger spot, checked undo, repainted and restored the saved dress in a fresh offline-ready profile. Each restored WebP matched its exported SHA-256 digest, including transparency.

**Close shades.** At widths of 320, 390, 412, 768 and 1,440 pixels, selecting the rose-print dress’s burgundy accent (`#81342F`) opened The Edit on that accent. A tonal suggestion paired it with red low-tops. **Find similar shades** found the checked shirt’s main fabric as well as the dress. All four pieces were imported locally and the interaction worked offline.

### Cutouts and swatches

We reviewed 25 public garment photos in three groups. The first ten exposed framing and lighting problems. Ten additional examples added prints, knitwear and footwear. Five dresses stressed long silhouettes and fine details. These were ordinary listing photos. The camera models, lighting and actual textile colors are unknown. No test photograph or derivative is distributed in the app or source archive.

For each image we first kept the entire uncut frame, then ran the optional model on the same photo without correcting it. We measured whole UI actions in touch Chromium. **Use photo** timing ends when the garment preview appears. Cutout timing starts at **Remove background** and ends at the editable preview. The numbers include browser automation overhead. The first request used a local server, so a mobile network can take considerably longer.

| Measurement                                      |                   Result |
| ------------------------------------------------ | -----------------------: |
| Median Use photo, regular frame                  |                   203 ms |
| Median Use photo, cutout already applied         |                   308 ms |
| First cutout in each fresh group                 | 1,822 / 1,814 / 1,812 ms |
| Median cutout with files cached, 22 offline runs |                 1,320 ms |
| Regular photos, native WebP                      |          6,146,734 bytes |
| Same photos with cutouts, native WebP            |          3,391,702 bytes |
| Garment points retained                          |               196 of 200 |
| Background points removed                        |               196 of 200 |

The white shirt against a pale floor was the one cutout that used more storage. A cutout adds computation and can lose detail. Keep the full frame whenever it represents the garment better.

**How to read the checks.** Eight manually chosen points inside the garment and eight outside were examined per image. Opacity of at least 128 on a 0–255 scale counted as retained. These spot checks can miss a thin strap or an edge defect. They cannot establish whole-mask accuracy. The samples helped tune the app, so this is a development check. Each color cell shows the suggested main color followed by an optional accent. There are no calibrated color targets.

| Source photo                                                                                                                 | Regular frame       | Assisted cutout     | Inside kept | Outside removed |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------- | ----------: | --------------: |
| [Dark checked shirt on a hanger](https://filostore.base.shop/items/136140540)                                                | `#7E6048` `#40251B` | `#4C3022` `#8F7458` |         8/8 |             8/8 |
| [Plaid shirt against wood](https://gvmvintage.base.shop/items/121515392)                                                     | `#763531` `#C34546` | `#87383E` `#1B0F11` |         8/8 |             8/8 |
| [Black tee on bedding](https://www.depop.com/products/li_aa-all-black-hanes-beefy-tee/)                                      | `#272C3F`           | `#212737`           |         8/8 |             8/8 |
| [Dark graphic tee on sheets](https://www.depop.com/products/dougrichardsonn-urban-outfitters-purple-rain-graphic/)           | `#181715`           | `#161513`           |         8/8 |             8/8 |
| [Light sneakers on a rug](https://www.depop.com/products/matildajohnston33-seed-white-leather-sneaker-size/)                 | `#D6D5D0`           | `#E0D7C6`           |         8/8 |             7/8 |
| [White shoes on a floor](https://www.ebay.co.uk/itm/166962162656)                                                            | `#C2C3BE`           | `#C5C5B9`           |         8/8 |             8/8 |
| [Cream shirt on a quilt](https://poshmark.com/listing/Everlane-Mens-Casual-Cream-Button-Down-Shirt-6956d4ab21b80169ee49cfac) | `#BEBCB0`           | `#C5BEAE`           |         8/8 |             8/8 |
| [White shirt on a pale floor](https://www.ebay.com/itm/266736386617)                                                         | `#D9D6E1`           | `#D9D4DA`           |         7/8 |             8/8 |
| [Indigo jeans on wood](https://www.depop.com/products/houseofgemsstore-imperial-duke-selvedge-denim-size/)                   | `#202B3B`           | `#131F2F`           |         8/8 |             8/8 |
| [Folded dark denim](https://www.depop.com/products/trerillah-black-denim-levis-505-good/)                                    | `#27343E`           | `#18252F`           |         8/8 |             8/8 |
| [Green cap](https://www.depop.com/products/jazmindiaz5303-green-nike-cap-with-white/)                                        | `#082B25`           | `#092C26`           |         8/8 |             8/8 |
| [Green cap with yellow detail](https://www.mascompany.kr/44/?idx=8294)                                                       | `#15403F`           | `#2A5C5C` `#F9E153` |         8/8 |             8/8 |
| [Dark striped knit on bedding](https://www.depop.com/products/scarlettmadison22-navy-and-white-striped-sweater-cf74/)        | `#0D0F1B` `#84817A` | `#0C0E1A` `#C9C5B9` |         6/8 |             8/8 |
| [Blue and white knit](https://www.depop.com/products/nicolescloset16-altard-state-sweater-blue-and/)                         | `#E1DECD` `#7584A1` | `#CCC9B8` `#7988A5` |         7/8 |             8/8 |
| [Hanging patterned blouse](https://www.ricardo.ch/de/a/chemisier-fleuri-caroll-1259466284/)                                  | `#6D7275` `#CECECC` | `#575757` `#A09F9D` |         8/8 |             7/8 |
| [Orange floral print](https://www.mercari.com/us/item/m62617009275/)                                                         | `#B7AB9D` `#AE531D` | `#D1C9BC` `#AF7B44` |         8/8 |             8/8 |
| [Yellow hoodie](https://www.depop.com/products/notpurchasable-vintage-nike-center-swoosh-hoodie/)                            | `#FCB520`           | `#FFB71F`           |         8/8 |             8/8 |
| [Mustard hoodie](https://www.depop.com/products/ftsmithvintage-vintage-y2k-philmont-pro-weave/)                              | `#EFCB6D`           | `#EEC76A`           |         8/8 |             8/8 |
| [Red shoes, pair](https://poshmark.com/listing/Red-converse-Chuck-Taylor-all-stars-shoes-low-tops-660d4829ff0484fc5b16406a)  | `#BC2224` `#120A07` | `#B7161E` `#DED1C0` |         8/8 |             8/8 |
| [Worn red high-tops](https://www.depop.com/products/elleava-red-high-top-converse-very/)                                     | `#DBD6CC` `#E74540` | `#E5DECC` `#ED433E` |         8/8 |             8/8 |
| [Pink floral dress on wood](https://www.depop.com/products/dannibr05-vintage-original-70-material-reproduction/)             | `#B12375` `#5E1A31` | `#660A3D` `#B12375` |         8/8 |             8/8 |
| [Hung daisy-print dress](https://www.depop.com/products/carolinepx2016-vintage-90s-daisy-maxi-dress/)                        | `#1E1F21` `#6F5B4B` | `#161618` `#5C5C5C` |         8/8 |             7/8 |
| [Dark thin-strap dress](https://www.depop.com/products/katherineb_-alphalete-dress-worn-twice/)                              | `#1E2428`           | `#141A1E`           |         8/8 |             8/8 |
| [Black lace dress](https://www.depop.com/products/umeyuzu-free-people-boho-black-lace/)                                      | `#1B1A21`           | `#121118`           |         8/8 |             7/8 |
| [Cream dress with red roses](https://www.depop.com/products/sunflower2soul-stunning-tree-of-life-flowy/)                     | `#D0C6B7` `#81342F` | `#E2D0C2` `#661E19` |         8/8 |             8/8 |

**What changed after review**

- The masked sampler ignores clear pixels. It picked out the yellow cap detail. Crop and center weighting helped keep the wooden floor out of the jeans palette. Repetition checks improved printed accents. A black shirt still appeared navy in cool light, and some patterns produced a shadow or a lace as the second color.
- Pale fabric merged with a pale floor. The striped and blue knits lost parts of the fabric. A rug, hanger and lace edges sometimes remained. We tested corrections on the striped knit, pale shirt, sneakers, blue knit and hanging patterned blouse. The corrected previews passed all 80 sampled points on those five photos. The original model output is reported above.
- **By color** restored a connected part of a stripe. A broad restore on the pale shirt reached every edge and was blocked. The ordinary brush completed the repair. Zoom, undo and trimming transparent margins were checked with a hanger and a long dress.
- A small hand-photo review used [wood](https://images.unsplash.com/photo-1735212872121-beeb41b87f47), [dark surroundings](https://unsplash.com/photos/a-persons-hand-resting-on-a-black-surface-_mXwYGqMDR8) and [light textile](https://unsplash.com/photos/persons-left-hand-on-white-textile-czZdbnowyvw). It checked sampling, magnification, contrast previews and the option to discard. A photo can show different colors in different light. These checks do not establish the wearer’s undertone. The sampler needs user confirmation.

### Storage, scale and updates

- A v2 wardrobe created in the earlier build retained photos, a bookmark and a locked lower garment after upgrading to v3. A second update remained waiting during photo review in another tab. After saving the dress, closing all tabs and reopening offline, all three images decoded and the lock and bookmark survived.
- Tests cover v1, v2 and v3 imports, exact starter removal, saved references, stale writes, archive undo, missing photos, rejected ZIPs and quota failures. Additive transfer preserves local edits and archive status. A selection ZIP cannot replace a wardrobe. Personal colors require explicit inclusion in a full backup.
- Active and archived selections were exported and imported separately at five widths. Repeated import skipped duplicates. A look that referred to an archived garment did not reactivate it until **Restore & wear** was chosen.
- At 4× CPU slowdown in a synthetic 800-piece closet without photos, initial opening went from 298 to 77 ms and clearing search from 325 to 88 ms after rendering in batches. DOM elements dropped from 10,487 to 1,388 on the first batch. These are individual lab runs. Another test imported a 100-photo ZIP, decoded nearby thumbnails and checked release of distant ones.
- The production service worker caches 25 distinct core files totaling about 790 KiB before transfer compression. The automatic cutout worker, model and runtime are an optional 19.5 MB. Offline tests cover the initial missing download, a failed request, stop, cache preparation, inference without network, removal and continued manual editing.

### Startup and accessibility

Lighthouse 13.8.0 tested a fresh welcome screen on the production preview. Both mobile and desktop scored 100 for performance, accessibility, best practices and SEO in this run. The mobile result was 0.9 seconds for largest contentful paint, 0 ms total blocking time and 0.028 cumulative layout shift. On desktop those measurements were 0.2 seconds, 0 ms and 0.007. These synthetic results vary with device and network. They cover the empty landing page. They exclude image processing and populated closet interactions.

The first personal draft had 0.076 mobile layout shift. The later build preloads the two editorial heading fonts, and the welcome screen moved less in the later measurement. The initial page transfer grew from 237 to 273 KiB across those builds. Unused code on the landing page remains an opportunity if the bundle grows.

## Reproducing the automated checks

Follow the [README commands](../README.md#development-and-checks). The automated suite uses local fixtures. The public-photo comparisons above are additional checks. Listings can change or disappear.

- **Unit and integration tests** exercise matching, color math, sampling, masks, navigation rules, wardrobe invariants, ZIP handling and IndexedDB writes.
- **Playwright** uses touch Chromium at 390 × 844 and desktop Chromium at 1,440 × 900, with additional layout and landscape cases. It covers camera request attributes, file selection, keyboard focus, gestures, storage and offline reloads.
- **Accessibility** includes axe checks tagged for WCAG A and AA, plus keyboard, focus return and control-size tests. Manual screen-reader and switch-control testing is still advisable.

## Remaining device checks

Use a physical Android device on a stable HTTPS origin for native picker and camera behavior, browser installation, low-memory pressure, real network download times and long-term storage eviction. Keep a backup before clearing browser data. WebKit and Firefox had early manual-flow checks. Current release checks target Chromium.
