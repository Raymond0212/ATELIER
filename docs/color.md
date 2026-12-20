# Color in ATELIER

Color advice starts with the actual main color and optional accent saved for each garment. A printed shirt can pick up the color of a shoe even when the two main fabrics differ. To investigate a particular detail, open the match percentage and tap the swatch. The explanation and **Explore in The Edit** follow the selected color.

## What the guides teach

The vocabulary follows the traditional artist’s wheel and established clothing examples. [New Mexico State University’s guide to color](https://pubs.nmsu.edu/_c/C316/) covers value, intensity, color schemes and balance. [Vogue’s guide to dressing with color](https://www.vogue.com/article/color-theory-for-clothing) illustrates these relationships in outfits. The swatches in the guide are illustrations. **Try this pairing** uses the active closet and checks the allowed changes again when pressed.

| Idea                  | Try this                                               | Signal in ATELIER                                                        |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| Tonal dressing        | Pair light denim with a dark blue knit.                | A hue gap up to 20°                                                      |
| Analogous colors      | Wear a teal top with blue bottoms.                     | Neighboring hues over 20° and up to 65° apart                            |
| Complementary accents | Echo a blue outfit with a small orange detail.         | At least 154° apart on the artist’s wheel                                |
| Split-complementary   | Put red with yellow-green and blue-green.              | Two branches near 150° and 210° from a base, roughly 60° apart           |
| Triadic color         | Let blue lead, with yellow and red in smaller amounts. | Three gaps near 120°                                                     |
| Light and dark        | Compare a white shirt against black trousers.          | At least 0.30 separation in Oklab lightness                              |
| Repeat an accent      | Pick up the color of a print in another piece.         | A main fabric resembles another piece’s accent                           |
| Neutral foundations   | Use charcoal as a backdrop to a saturated hue.         | One or both swatches have too little color for a reliable hue comparison |

These ranges are adjustable design choices for phone photographs. A pair can support several readings. The Edit appears when the active closet contains a piece. It starts with a relationship from the current outfit when possible, then remembers an explicit lesson choice during this visit. Three-color lessons need three compatible pieces. They allow at most one accent. Split and triadic tolerances are 22° and 24° respectively. A lack of suitable clothes produces a guide with example colors. It never inserts stock garments.

## From a pixel to a pairing

1. **Measure.** Keep six-digit sRGB values. Convert to linear sRGB and then Oklab using [Björn Ottosson’s conversion](https://bottosson.github.io/posts/oklab/). Lightness comes from L, intensity from the radial distance in a and b, and hue from the direction. See [CSS Color 4 on Oklab and OkLCh](https://www.w3.org/TR/css-color-4/#specifying-oklab-oklch).
2. **Handle neutrals.** A small camera cast on a gray shirt can produce an arbitrary hue angle. ATELIER ignores hue for black, white, gray and chroma at or below 0.026. The contribution of hue increases gradually to full strength at 0.076. Lightness stays meaningful throughout.
3. **Explain.** The twelve swatches in [wheel.ts](../src/domain/wheel.ts) give each artist-wheel step 30°. The app interpolates observed hue between these anchors so familiar examples such as blue with orange remain recognizable. This is an editorial approximation. Lightness and color distances always use the measured color.
4. **Search.** Names like navy, magenta, burgundy and cream belong to broader filter families. Search includes those names, their families and the exact hex. Color names are approximate. They never replace the stored values.

**Find similar shades** compares the selected main or accent with both swatches on every active piece. It includes colors within 0.09 Oklab distance, including neighbors across a color name boundary. This is a more specific search than a broad color family. It appears when at least one other piece qualifies. The search starts in the whole active closet and leaves locks and the current outfit unchanged. You can narrow results by category, season or occasion. Selecting a color family replaces the shade filter.

## How Best Fit decides

Each pair contributes equally. Style contributes 40%, color 35% and weather 25%. Two or more real pieces are required for a percentage. A dress takes the place of both separates and is counted once. With a target style or temperature the scores compare each garment to the target. Otherwise they compare the garments to each other.

**Quieter palette** favors similar hues, restrained intensity and smaller changes in lightness. **Stronger contrast** rewards a pronounced lightness difference or separated hues. When accents exist, 80% of the garment pairing comes from the two main colors. The strongest accent-to-main relation supplies 20%. A missing swatch falls back to the legacy tone tags, with reduced certainty when only one piece has exact colors. The interpretation of a three-color arrangement is separate from the pairwise score.

Locks, the current outfit type and deliberately omitted hats or outerwear constrain the search. For warm or cool weather, opposite-temperature options are put aside when suitable or mild alternatives exist. Within that pool a requested season or occasion scores +2 for a match, 0 for missing tags and −1 for conflicting tags. Higher-ranked candidates take precedence. An explicitly chosen anchor stays fixed in the planner. The preview reports tag gaps and unsuitable temperatures.

[Matching](../src/domain/matching.ts) collapses identical scoring profiles and favors the current garment on ties. Up to 400,000 combinations after filtering, it uses branch-and-bound search. Larger sets use multiple starting looks and improve individual rows. This bounds work but can miss the global optimum. [Swap advice](../src/domain/advice.ts) changes one eligible garment only if the displayed score improves. Alternatives in Plan a look are for comparison and can score lower.

Treat the percentage as a way to compare choices. Controlled experiments reported a preference for moderate coordination on average in [Gray et al., PLOS ONE](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0102772). They do not establish an ideal personal palette or validate the app’s numerical weights.

### Weekly suggestions

[Plan a week](../src/domain/week.ts) can mix dresses and separates when locks allow. **From closet** keeps the weather and tag filters above and prefers an exact requested style within each category when available. It tries up to seven less recently worn garments per base category and four per accessory or outerwear category. For each base it uses the outfit planner to find companions and alternatives. This keeps the work bounded on a phone. A lock fixes the garment. A hat or jacket left out in Lookbook stays out.

**Saved looks** keeps the original combinations and preferences of compatible bookmarks. Both sources require available garments and respect locks. The planner accounts for existing dates and earlier suggestions in the preview, favoring distinct outfits and different tops or dresses on adjacent days. Frequency of use within the week and the existing match score break ties. Changing one day leaves the other suggestions alone. A small closet or fixed pieces can lead to repeats.

## Skin tone and clothing

Start on **Lookbook → Skin tone**. This works even with an empty wardrobe. Choose one of 18 starting swatches, set a custom color or tap one to three evenly lit spots on your own photo. Use a magnified drag or keyboard arrows and Space. Check the result in daylight. Shadows, exposure, makeup and white balance can all affect a sample. [Research using photographed skin-tone standards](https://pmc.ncbi.nlm.nih.gov/articles/PMC10247498/) illustrates changes from camera angle and distance.

The sampler takes a local per-channel median and combines the most recent samples. It flags clipped highlights, uneven patches and variation in nearby light. The closest grid label appears only within an Oklab distance of 0.072. Six depths run from very light through very deep. Rosy, neutral and golden describe the nearest reference paint. You can enter any six-digit hex, regardless of the label. All comparisons use your exact swatch.

### Try fabric drapes

Hold two fabrics up to a mirror in the same light. Look first at the boundary between the neckline and your face. For a printed piece, compare the base fabric and the trim separately. Decide whether you like a soft edge or a distinct frame. [Purdue Extension’s clothing manual](https://extension.purdue.edu/county/tippecanoe/_docs/consumerclothingmanuals1.pdf#page=105) describes a draping exercise. The digital version uses your temporary portrait or a solid swatch. You can change one preference without committing to the others.

| Step        | Compare                                                         | What to notice                                                                                                                                                        |
| ----------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Temperature | Warm and cool colors of similar lightness and chroma            | A warm neckline can echo a gold tint. A cooler shade can emphasize it by contrast. Either can work.                                                                   |
| Value       | Three steps in lightness relative to your swatch                | Smaller differences let the edge blend in. A bigger step makes the outline clearer. A dark shirt can be subtle against a deep swatch and striking against a pale one. |
| Intensity   | A muted shade and a clearer shade at the same lightness and hue | The clearer fabric can draw attention first. Try it as a small repeat in the trim if the whole panel feels too strong.                                                |

The [drapes](../src/domain/draping.ts) are generated as illustrative OKLCh colors. The inverse Oklab conversion reduces chroma where necessary to fit an sRGB screen. It never changes the pixels in your photos. **How skin and fabric work together** in the comparison explains the selected pair. The hue description uses a near match within 25°, neighbors through 65° and opposing hues from 154°. With a low-chroma swatch it favors lightness over a noisy hue reading. Warmth and intensity can remain unset.

### What the profile changes

The app measures how much a main fabric stands out against this swatch. It uses the Euclidean distance combining lightness and 1.28 times chromatic separation. Soft and balanced preferences target roughly 0.105 and 0.26. Bold favors separations around 0.45 or greater. Contrast below 0.18 is called soft, below 0.35 moderate, and higher values bold. An explicit temperature choice contributes 28% of the initial personal score. A saved intensity preference takes 20% of the resulting score, with the remaining 80% coming from the earlier steps. These [weights](../src/domain/personal.ts) are product decisions. A profile adjusts the color component of a pair with relative weights of 1 for the garment pairing, 0.8 for a top, dress or outer layer and 0.38 for a hat. Bottoms and shoes have no direct skin term.

Try two of your pieces side by side, including across outfit types. Selecting the accent on an item opens the comparison on that exact shade. Advice about the trim is separate from the main fabric used by Best Fit. Tap an example shade to see a similar eligible main fabric if one lies within 0.125 in Oklab. **Preview a look** keeps changes temporary. Cancel to return to the comparison. **Save colors & use look** explicitly applies both. Undo reverses both together.

### Compare before buying or making a look

**Check a fabric** accepts a manual color or a spot on a camera or library photo. **Pair this shade with my closet** treats the shade as a top, hat, outer layer or dress. The [companion search](../src/domain/fabricPairs.ts) compares one real item at a time, with the same main and accent color weights used in Best Fit. Switch the palette to compare a quiet combination and a stronger contrast. A dress can pair with an outer layer and accessories. The candidate list respects locks, temperature, tags and an omitted hat. The example has no assumed style or season. It cannot enter the closet, overwrite an outfit or receive an outfit score.

**Color card** shows up to six eligible main fabrics from tops, dresses, outerwear and hats. Near-duplicates within 0.075 Oklab distance are skipped. **Examples** has its own six illustrative choices. Both sources work without downloading a model. The PNG includes shade names, clothing swatches, hex values and contrast descriptions. It omits your skin reference, portrait and garment names.

### Limits and privacy

[Perrett and Sprengelmeyer’s clothing experiment](https://journals.sagepub.com/doi/10.1177/20416695211053361) studied a narrow set of faces. [Subsequent work on eye color](https://research-repository.st-andrews.ac.uk/bitstream/handle/10023/28583/Perrett_2023_PACA_EyeColor_AAMCCBY.pdf?isAllowed=y&sequence=1) illustrates how other visual cues can affect a comparison. A universal shopping rule would exceed that evidence. ATELIER leaves the effect and temperature up to the wearer. It makes no face, ethnicity, undertone, health, beauty or seasonal classification. The photo is never persisted, included in a ZIP or sent for analysis. Only the confirmed swatch, contrast effect and optional clothing warmth and intensity preferences can be stored. Profile inclusion in a backup is opt-in.
