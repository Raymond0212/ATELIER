# Adding a language

ATELIER ships English and Simplified Chinese with the app. The language picker, search vocabulary, startup recovery text and install manifests all use the [language registry](../src/i18n/index.ts). Switching languages works offline without restarting the wardrobe session.

## Add a catalog

1. Copy [en.ts](../src/i18n/en.ts) to a new file in `src/i18n/`. Keep the message keys. Import `Catalog` as a type and export the translated object with `as const satisfies Catalog`, as in [zhCN.ts](../src/i18n/zhCN.ts). Leave the type definitions in `en.ts`.
2. Import the new catalog in [index.ts](../src/i18n/index.ts) with the `.ts` extension. Add an entry to `languages` using a BCP 47 language tag, the language’s own name, an `Intl` locale and the catalog. For example, a complete French catalog called `fr` would use the following entry.

   ```ts
   fr: { name: 'Français', locale: 'fr-FR', messages: fr },
   ```

3. Check the picker and startup recovery in a production build. [Vite](../vite.config.ts) creates the localized web manifest and includes it in the offline cache. Check the browser’s install preview separately, since the operating system controls installed app labels.
4. Review narrow screens, dialogue titles, date labels, voice control and exported images. Use language-specific CSS selectors such as `:lang(zh)` for typography. Check layout direction and mirrored controls when introducing a right-to-left language.

## Write messages

Add the English key first, then translate it in each catalog. Use a complete sentence so translators can reorder the values. Keep all named placeholders intact. The type checker verifies the arguments at call sites.

```ts
t('calendar.replace', { name: lookTitle(look), date: dateLabel(date) })
t('count.pieces', { count: pieces.length })
```

- Use a string for a single form. For plurals, provide an object with `other` and the forms the locale needs, such as `one`, `few` and `many`. `Intl.PluralRules` chooses a form from the numeric `count`.
- Write plain text. Headings rendered by [Emphasis](../src/components/Emphasis.tsx) allow one optional pair of asterisks. Interpolated names are inserted once and stay literal.
- Keep terms specific to their meaning. For example, `weather.cool` means 凉爽 and `term.cool` describes 冷色. Search indexes the translated category, color, style, weather, season and occasion labels across registered languages. Chinese searches can join labels, as in “通勤藏蓝色上衣”.
- Translate at render time. Shared constants should hold keys. For notices with an Undo action, pass a function such as `() => t('notice.updated')` so the text follows a language change. For backup errors, use `LocalizedError` with a key.
- Include screen-reader names, keyboard hints, empty states, storage warnings and canvas captions. Review long text in both the outfit board and the color card.

## Protect user data

The browser reads the explicit choice from `atelier:language` in local storage. The system option removes this override. Browser preferences are considered in order, first by exact language tag and then by base language, with English as the fallback. The first registered variant is the base-language fallback. All current Chinese preferences select Simplified Chinese. If preference storage is blocked, the choice applies to the current tab.

Keep stable IDs, tags, calendar keys, hex values, score inputs and ZIP fields independent of translation. A suggested garment name uses the current language until saved. Saved garment and look names remain user content. The original sample names in [collection.ts](../src/domain/collection.ts) are migration fingerprints. Translate only the display of an exact historical sample.

## Verify

```sh
npm run check
npm test
npm run build
npm run test:e2e -- language.spec.ts accessibility.spec.ts board.spec.ts
```

[Catalog tests](../src/i18n/index.test.ts) verify every registered language, placeholder names and fallback behavior. Add locale-specific examples there and in the [browser workflows](../tests/e2e/language.spec.ts). Check manual selection, system detection, offline reload, non-Latin personal names, date and plural formatting, and backup round trips. Run the complete browser suite after changes to shared screens.
