# Translating the documentation

English is the source. Every other language is a translation of it. The
published languages are English, Spanish and French.

Pull requests change only the English. Agents never write or change
translations in an ordinary pull request. The translations are brought up to
date in a separate translation pass, which must be finished before the
documentation release pull request (**Release Documentation**, on the
`changeset-release/documentation` branch) can be merged. This means that the
English can change as often as needed, and nothing is translated until the
wording is final.

A test (`lib/__tests__/translations.test.ts`) checks the translations. On an
ordinary pull request it fails only on a mistake in a translation file. On the
release pull request it also fails while any translation is missing or stale,
so the site cannot be released with missing translations.

## Where translations live

- **Pages**: beside the English page, with the locale in the name:
  `docs/get-started/glossary.en.mdx` is translated as
  `docs/get-started/glossary.es.mdx`.
- **Navigation labels and section index pages**: the `localeLabels` and
  `localeIndexFiles` entries in each `docs/**/metadata.json`.
- **Interface text** (header, footer, search, buttons, and the text of the
  custom components that pages use, such as the interface summary box and the
  compatibility and workflow tables): `messages/<locale>.json`. Interface
  names in `InterfaceNames` must match the names that Architect uses in that
  language (`protocolBuilder.interface.*` in Architect's catalog).
- **The language switcher's own text**: the shared packages' catalogs
  (`@codaco/app-i18n` and `@codaco/fresco-ui`), loaded by
  `lib/i18n/appLocales.ts`.
- **Text written into a page's components**: some components take text from
  the page, such as an interface summary's `requires` list. Write it in the
  page's language. The interface summary picks each requirement's icon from
  keywords in every language (`REQUIREMENT_KEYWORDS` in
  `components/customComponents/InterfaceSummary.tsx`), so a new language adds
  its keywords there.
- **Terminology**: the shared glossary for each language in
  [`packages/app-i18n/glossary/`](../../../packages/app-i18n/glossary/), which
  the apps and the website use too. Translate with it.

## Changing the English

Edit the English page, message or navigation label, and nothing else. Do not
change, delete or rename the translations of what you changed. The test
passes on your pull request, and the translation pass finds everything that
your change left to translate.

Until the translation pass is done, readers of the other languages see this:

- A message that is not translated yet is shown in English.
- A navigation label that is not translated yet is shown in English.
- A page that is not translated yet is not shown in that language. It is not
  listed in that language's sidebar, and its address in that language shows
  the "not found" page. A new folder whose pages are not translated yet is
  listed in the sidebar with its English label and no pages.
- A page whose English changed is shown as it was last translated.

## What the test checks

Each translated page records which English it was translated from, as the git
blob id of the English file, in a `translatedFrom` frontmatter field. Each
message catalog's English is recorded in `translation/sources/<locale>.json`,
and each translated navigation label's English is recorded in
`translation/sources/<locale>.labels.json`.

The test sorts what it finds into two kinds.

**Translation work** is everything that a change to the English can leave
behind. It fails only the release pull request, where each item starts with
`translation needed:`.

- A published language (listed in `lib/i18n/locales.ts`) has no translation of
  a page, navigation label, section index page or message.
- A translation is stale: its English has changed since it was translated.
- A translation does not record which English it was translated from.
- A translation's English page, message or label no longer exists.
- A section's `localeIndexFiles` entry names a translated page that is no
  longer the section's index page in English.

**Mistakes** are faults in the translation files that no change to the English
can cause. They fail every pull request.

- A page's translation is current, but its headings do not have the same ids
  as the English page's headings.
- A section's `localeIndexFiles` entry names a page in another language, or a
  file that does not exist.
- A published language has no message catalog.

Every language that has translated files is checked for stale translations,
including a language that is not published yet. Only a published language must
be complete.

## The translation pass

Do the translation pass on its own branch, before the documentation release
pull request is merged.

1. List the translation work:

   ```sh
   REQUIRE_COMPLETE_TRANSLATIONS=true pnpm --filter @codaco/documentation test:translations
   ```

   Each item names the file and what it needs. A stale page's item includes a
   `git diff <recorded id> <english page>` command that shows exactly what
   changed in the English since the page was translated.

2. Translate each item, and check each translation as described in "Checking a
   translation" below. An editorial change to the English (a typo or
   punctuation) may need no change to the translation, but the translation
   must still be read and stamped. Delete the translations of English pages and
   messages that no longer exist, and rename the translations of renamed
   pages.

3. Stamp what you checked:

   ```sh
   pnpm --filter @codaco/documentation translations:stamp docs/get-started/glossary.es.mdx messages/es.json docs/get-started/metadata.json
   ```

   Stamping a `metadata.json` records its English label for every language
   that translates it.

   Stamping records that a translation matches today's English. It does not
   say that the translation is right, so never stamp a translation that you
   have not checked.

4. Run the command from step 1 again. When it passes, the release pull request
   can be merged.

## Checking a translation

Translations are machine-made and checked by blind reverse translation, as
described in the repository's `verifying-translations` skill. A fresh agent
translates the text back into English without seeing the original. A second
fresh agent compares the two and reports problems. This is repeated until a
round finds no problems. Human review by native speakers follows as it becomes
available.

## Adding a language

1. Pick the language by reader numbers (PostHog browser languages on the
   documentation site).
2. Make sure that the language has a verified glossary in
   `packages/app-i18n/glossary/<locale>.md`.
3. Translate and stamp the pages, labels and messages, section by section.
   Until the language is published, its files are checked for stale
   translations, but they are not shown to readers.
4. Publish the language:
   - add it to `lib/i18n/locales.ts` (the release pull request then requires
     it to be complete) and to the sidebar's starting data in
     `lib/writeSidebarJson.ts`;
   - add it to `documentationAppLocales` and
     `siteLocaleByDocumentationLocale` in `lib/i18n/appLocales.ts`, so that
     the footer switcher offers it and the shared navigation and language
     cookie name it in the same way as the websites do;
   - add its messages to the 404 page (`components/NotFound/NotFoundContent.tsx`),
     which is one static page for every language and picks its language from
     the address in the browser;
   - add its requirement keywords to the interface summary (see above);
   - extend the edge function test in `netlify/edge-functions/__tests__/`;
   - ask whoever manages the Algolia crawler to crawl the new language's
     pages (see "Search in each language" in the documentation README).

Screenshots stay in English.
