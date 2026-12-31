# @codaco/app-i18n

## 0.4.0

### Minor Changes

- 4f17d2b: Add `commonMessages.ok`, the label of a button that closes a dialog which gives information and asks no question.
- 2c391db: Add `@codaco/app-i18n/message-errors`, an entry for code that refuses with
  messages but renders nothing, such as a server. It exports `defineMessages`,
  `createMessageError` and `formatMessageError` and loads no react-intl or React
  at run time, so a server bundle that uses it does not carry React.
- 6157b55: `observeFormattedMessages` (from `@codaco/app-i18n/messages`) reports the id of each message that is formatted, and what it was formatted to. Use it in development tools that need to know which message a string on the screen came from. It does not change the string.
- dbe200d: `withoutBidiFormatting` (from `@codaco/app-i18n/messages`) removes every bidi formatting character from a string: the Arabic letter mark, the left-to-right and right-to-left marks, embeddings, overrides and isolates. Use it to compare what two renders say when one carries the isolates a right-to-left message puts around its values.
- c512d27: Add Arabic (`ar`), the first right-to-left language, to the shared language
  list and translate every shared catalog into it: the common controls, the
  components, the export and protocol messages, and the protocol upgrade notes.
  An app that lists `ar` among its languages now gets these in Arabic, laid out
  right to left. No app lists it yet.

  The Arabic is Modern Standard Arabic, checked by reverse translation and not
  yet reviewed by a native speaker. Its terminology is recorded in
  `packages/app-i18n/glossary/ar.md`.

- a2c78b7: Architect's screen-reader-only text is now English in every language, and is marked `lang="en"` wherever that does not also mark translated text, so a screen reader reads it in an English voice. This covers the names of icon-only buttons, drag and resize handles, lists, toolbars and regions, visually hidden status text, and announcements such as undo, redo and stage moves. Visible text, placeholders and tooltips stay translated.

  `@codaco/app-i18n` adds `checkScreenReaderText` to its catalog guards. It reports an accessible name, description or value text that is given a translated message.

- 19e728a: Names and other text placed inside a sentence now keep their place in it when
  the two run in different directions. In Arabic, a Latin name that ends in
  punctuation or a number ("team-b!", "Wave 2") no longer has its punctuation
  moved to the wrong end or swaps places with a nearby number; in English, an
  Arabic or Hebrew name no longer pulls the words beside it out of order. This
  covers the interface's own messages in every app and the protocol's messages
  in the interview. Each name in a list also keeps its own direction: in
  English, an Arabic name in a list doesn't pull the commas and "and" of the
  list into right-to-left order, and in Arabic, an English name in a list keeps
  its punctuation at its own end. Lists in Spanish still use "e" and "u" before
  the names that need them, as in "Ana e Isabel". English text with English
  names is unchanged.

  `createAppIntl` and `AppI18nProvider` wrap each text value in Unicode
  directional isolates when the sentence is right to left, or when the value
  contains right-to-left text; numbers, dates and rich-text values are left
  alone. A value that has no character with a direction of its own (a number
  written as text, or a message made only of other values) is isolated in the
  direction of the sentence, with a right-to-left isolate (U+2067) or a
  left-to-right isolate (U+2066), because a first-strong isolate (U+2068) would
  show it from left to right whatever the direction of the sentence. Text that
  is already isolated is not isolated again. `formatList` and
  `formatListToParts` isolate each string item in the same way, and so do the
  lists in an encoded message error. The words that join a list are chosen from
  the items as they are read, without their isolates, so Spanish still writes
  "e" before "Isabel". `formatListItems` (in `@codaco/app-i18n/messages`) and
  `formatListNodes` (in `@codaco/app-i18n/react`) format a list of strings and
  then draw each item in its own way, such as in quotation marks or as an
  element, and `formatListParts` returns the parts for other uses.
  `listPartsByItem` gives the parts of any formatted list with the index of the
  item that each element part stands for. All of these keep an empty item in its
  own place, although `Intl.ListFormat` gives it no part. An item of a
  list in an encoded message error may be `{ messageError, words }`, where
  `words` are the words that the item is read as when the list is formatted. `createAppIntl` takes an optional `direction`, which
  defaults to the locale's own, and the formatter that it makes has a
  `direction`, which the exported `IntlShape` type includes.
  `@codaco/app-i18n/messages` exports the isolation helpers
  (`isolateArguments`, `isolatedArgumentNames`, which returns each name with the
  isolate that opens its value, `withoutIsolates`, `isolatedText`,
  `isolatedInPlaceOf`, which gives a stand-in, such as a marker, the isolate that
  the text that it stands for would be given, `LEFT_TO_RIGHT_ISOLATE` and `RIGHT_TO_LEFT_ISOLATE`), and
  `isolateDirection(value, direction)`, which gives the `dir` (`auto`, `rtl` or
  `ltr`) for an element that shows a value or a list item inside a sentence, so
  that the element is laid out in the same direction as the isolate that
  `isolatedText` would open. `@codaco/shared-consts` exports `textDirectionOf`,
  the direction a language tag is written in.

- 43ffe6f: The words a participant reads in an interview now come from the protocol,
  in the protocol's language, wherever the protocol can hold them, and the
  interview shows less text of its own.

  **Stage settings.** Text a participant sees on one kind of stage is now a
  setting of that stage, which researchers can change and translate. Network
  Canvas has wording for each one in English, German, Spanish, French, Italian,
  Dutch, Brazilian Portuguese, and Simplified and Traditional Chinese, and the
  interview shows that wording until a researcher changes it:

  - Finish screen: the finish button, its confirmation question, the finished
    notice and the message shown if finishing fails.
  - Name generators: the minimum and maximum notices, the quick-add hint, the
    message for an external list that could not load, the roster's "nothing
    left to add" notice, and its search label and no-match text.
  - Geospatial: the offline notice, the message for a map that cannot be shown,
    the label for a place outside the selectable areas, and the search label,
    no-match and search-failed texts.
  - Network Composer, Narrative, Sociogram and Narrative Pedigree: the name box
    placeholder, panel headings, the tools' tooltips, and the Narrative
    Pedigree's key, its condition menu's "Select a condition" choice, snapshot
    button and snapshot headings.
  - Family Pedigree: every word of drawing, connecting and adding to the family,
    as the stage's `wording`, including the name question and the checklist of
    family members still needed. The guidance under the name question is always
    shown: Network Canvas's unless the researcher has changed it.

  A stage holds one of these settings only where its author changed the
  wording, or wrote it in a language Network Canvas has no wording in. For each
  one it does not hold in a language, the interview shows Network Canvas's
  wording, where Network Canvas has wording in that language
  (`stageWordingShown(stage, localization)`, from
  `@codaco/interview/supplied-wording`). Architect's stage editor,
  translation table and protocol summary show that wording for a setting the
  stage does not hold, and a translation that reads exactly as Network Canvas
  words it is not saved, so a correction to Network Canvas's wording reaches
  every protocol that has not changed it. Leaving a cell of the translation
  table empty puts Network Canvas's wording for that language back. A setting shown only under some
  configuration, such as the layout tooltips while automatic layout is on, is
  offered only while that configuration is on, and the researcher's wording for
  it is removed when the configuration is switched off, so a protocol never asks
  for text its participants cannot see to be translated. Upgrading a protocol
  from schema 8 writes none of this wording into it, so each stage reads as it
  always has. Several
  settings read differently when they are about the participant and when they
  are about someone else, or show a name or a number; Architect's stage editor,
  translation table and protocol summary show each version separately, named,
  with placeholders as named pills. Each setting says which placeholders a
  version must show, in every language, so a rewording or a translation cannot
  drop a person's name or a count by accident. A version for a plural
  form that only one number takes, such as English "one", may leave the number
  out. Architect marks the placeholders a version still needs, and names the
  missing placeholder and its version in the error.

  **Interface text.** The text several stages share is the protocol's
  `interfaceText`, translated in the translation table like the rest of the
  protocol, in six groups: interview navigation (Back, Continue, Exit interview
  and its explanation); buttons (Cancel, Done on a Name Generator, Delete on a
  Family Pedigree or Network Composer, and Yes and No where a question is
  answered with them); messages (the screen error, the item error on an
  Information stage that shows a file, and one error message that also stands
  in for a form that could not be submitted); the passphrase prompt; the
  discard-changes question and explanation, offered while a stage can ask it; and validation messages, one for each answer check, offered only for the
  checks the protocol uses. As with stage settings, a protocol holds an entry
  only where its author changed the wording. The Yes answer is also the discard dialog's confirm
  button. The interview shows this text in the protocol's language; its own
  words, such as the language chooser, still follow the participant's browser.

  **Less built-in text.** Headings, labels and messages that repeated what the
  screen already showed were removed: for example the pedigree checklist's
  heading, the condition key's "What the symbols mean", the dyad censuses'
  "Select all that apply", and the separate passphrase confirmations, now one.
  Canvas tools are icon buttons with tooltips, and drawer toggles show the
  number of people still to place.

  For developers: `@codaco/app-i18n` adds `AppIntlOverlay`, which lays a set of
  messages over a catalog in a chosen locale (the text that an override returns
  is not isolated, so an override must isolate its own values); `@codaco/fresco-ui`'s rich text
  editor takes a `tokens` prop to insert placeholders, each of which may be
  marked `required`, the new `TokenPill` subpath draws a placeholder the same
  way in text that is only read (`TokenPill`, `TokenizedText`), `Table` takes a
  `scrollerClassName` for its scrolling element, and a dialog's busy
  confirm button is announced through a status region;
  `@codaco/interview/supplied-wording` gives `stageWithoutSuppliedText` (a stage
  as it is stored) and `stageWithSuppliedText` (as an editor holds it),
  `withoutSuppliedWording` and `withSuppliedWording` for a whole protocol, and
  `suppliedWordingIn` (Network Canvas's own wording for a text of a protocol);
  `@codaco/protocol-validation` adds `suppliedStageSettingApplies`,
  `messageVariants`, `composeMessage`, `findMessageArgumentProblem`,
  `findMissingPlacement` and `requiredArgumentsOf`, and a declared `text` or
  `plural` argument may list the versions it is `required` in; and
  `SyntheticInterview.addStage` takes a stage's own `wording`.

- 2408129: `appI18n()` no longer removes the ICU parser from production builds. Protocol strings are ICU messages that `@codaco/protocol-validation` and the interview runtime parse while the app runs, so a bundle without the parser could not validate or render a protocol. The plugin still compiles `defineMessages` defaults and imported locale catalogs to AST at build time.

  Breaking: `appI18n` takes no options, and the `build: 'library'` option and the `AppI18nBuildKind` and `AppI18nOptions` types are gone, because there is no longer an application-only alias for a library build to opt out of. Call `appI18n()` in application and library builds alike. Next.js hosts should also delete the `@formatjs/icu-messageformat-parser` `resolveAlias` entry the README used to recommend.

- e71256e: Every app, website and interview now chooses its language the same way, from
  one module in `@codaco/shared-consts`.

  - `negotiateLocale(requested, available, fallback?)` is the one negotiation:
    CLDR best fit with ICU's defaults, with no rules of our own.
    `parseAcceptLanguage`, `canonicalizeLocaleTag` and
    `normalizeLocalePreferences` move here too.
  - `resolveLocale({ chosen, requested, available, fallback })` puts the
    language a person chose first, then the best fit for their requested
    languages, then the fallback. Its `source` is `'chosen'`, `'negotiated'` or
    `'default'`.
  - A choice is kept per scope and never read by another: a choice in an app's
    language switcher is not a choice for an interview, and a Language Chooser
    stage's choice belongs to that interview alone.
    `webStorageLocalePreference` keeps a choice in `localStorage` or
    `sessionStorage`; `readLocalePreferenceCookie` and
    `serializeLocalePreferenceCookies` keep one in a cookie, optionally shared
    by every site of a domain. `siteLocalePreferenceCookie` is the one choice
    every Network Canvas website shares.
  - `resolveAppLocale` reports a kept choice as `source: 'chosen'` (was
    `'stored'`).
  - `resolveProtocolLocale(chosen, requested, localization)` chooses an
    interview's language. A stated language the protocol does not offer now
    gives way to the browser's languages rather than the protocol's default.

- 08d76d8: `useLocaleCatalog` takes an optional fourth argument, `restored`: a locale the
  host brought back from storage after mounting, such as a language chosen
  before a reload. While the requested locale is the restored one, the hook
  suspends until its catalog has loaded, as it does on a first load, instead of
  keeping the language already on screen. Text the host words from elsewhere
  then changes language in the same render as the catalog. If the restored
  locale cannot be loaded, the language on screen stays and the failure is
  reported as before.
- 84540f7: In Architect's stage editor, a change to the rules of conditional text or of a conditional section in a text editor is now a step in that editor's undo history. Undo and Redo in the text's toolbar, and Ctrl+Z and Ctrl+Shift+Z (Cmd+Z and Cmd+Shift+Z on a Mac) in the text, take the change back and make it again. Because Undo takes back a deleted rule, deleting one of these rules no longer asks for confirmation. Rule lists outside a text editor still ask first.

  The captions of the cases of conditional text and conditional sections, and the sentences that describe their rules, now show each name in the direction in which its language is written. When the names are written in a right-to-left language and Architect is in a left-to-right one, or the other way round, punctuation at the end of an attribute name or an option label is no longer shown at the wrong end. The same applies to the names of the rows of the translation table, to the headings of the protocol review's dialog for correcting a problem, and to the name of an option in the **Data file columns** section, where the parts of a name are joined with "›". An option label that names a case is now shown in the direction of the protocol's language, not of Architect's.

  `@codaco/app-i18n/messages` exports `isolateValue`, which isolates one string in the same way as the values of a message, and `joinNameSteps`, which isolates each step of a name and joins the steps with " › ".

  In `@codaco/fresco-ui`, when a row of an `ArrayField` is deleted without a confirmation while its Delete button has focus, focus moves to the next row's Delete button, or to the Add button when the list is empty, as it does after a confirmed deletion.

- d343ace: `checkFullLocale` and `checkOverrideLocale` in `@codaco/app-i18n/catalog-guards` now return a `LocaleCheck`, `{ problems, pending }`, instead of a list of strings. `problems` are defects in a committed catalog: a blank translation, ICU that does not parse, a current translation whose arguments do not match its English, or a record for a message that has no translation. `pending` is translation work that has not been done yet: a missing translation, a translation of older English, a translation with no record of its English, or a translation of a message that no longer exists.

  Pass the result to the new `blockingIssues` to get the list that a test asserts is empty. It contains the problems, and also the pending work when the environment variable `REQUIRE_COMPLETE_TRANSLATIONS` is `true` (`completeTranslationsRequired`). A project can then accept English-only changes on ordinary pull requests and require complete translations before a release.

- 6079888: The wording Network Canvas supplies for a schema 9 protocol is now the
  interview's own. Each text a protocol may reword is one of the interview's
  messages, written in English in the interview's source, with one catalogue
  per language, English included, in `packages/interview/src/locales/wording`.
  Nothing a participant reads changes.

  For developers:

  - `@codaco/interview/supplied-wording` is where a tool reads that wording. It
    gives the functions that show, compare or remove it, bound to the
    interview's catalogues: `stageWordingShown`, `stageWithSuppliedText`,
    `stageWithoutSuppliedText`, `suppliedStageText`, `interfaceTextShown`,
    `interfaceTextShownBy`, `interfaceTextAsShown`, `suppliedInterfaceText`,
    `withInterfaceText`, `interfaceTextWithUpdates`, `withSuppliedWording`,
    `withoutSuppliedWording`, `suppliedWordingIn` and
    `familyPedigreeWordingIn`. It also exports the catalogues themselves
    (`SUPPLIED_WORDING`). The module loads in Node as it is.
  - `@codaco/protocol-validation` no longer holds any of the wording. It keeps
    what the schema fixes: which texts Network Canvas words (`SUPPLIED_TEXTS`,
    each naming the interview message that words it), the arguments each must
    show, when a protocol shows each one, and the languages
    (`SUPPLIED_LANGUAGES`). `suppliedWordingFrom(catalogues)` gives the
    functions above for a set of catalogues. Validation needs no catalogue: it
    asks only whether a text has words in a language, which the schema version
    decides.
  - Without a catalogue, `withoutUnshownWording(protocol)`,
    `withoutUnshownInterfaceText(protocol)` and
    `stageWithoutUnshownWording(stage)` remove the wording a protocol holds for
    text it does not show. The schema 8 migration uses the first: it still
    writes none of Network Canvas's wording, and a document that already holds
    a copy of it keeps the copy until a tool with the interview's catalogue next
    stores the protocol.
  - `SyntheticInterview` writes a stand-in naming each text, in place of
    Network Canvas's English, for a fixture whose default language Network
    Canvas has no wording in.
  - `stampTranslationSources` in `@codaco/app-i18n/catalog-guards` takes the
    path of the extracted English, for a package that keeps its translations in
    another folder.

### Patch Changes

- 9fdb4ff: Message extraction and the build transforms (`appI18n()` for Vite and the Next loader) now keep a message's whitespace as written, so a markdown message's blank lines still separate its paragraphs in a production build. The `formatjs/no-multiple-whitespaces` lint rule still keeps stray spacing out of every other message.
- 15155f3: Browser languages are now matched with the ICU defaults of CLDR best fit
  (`@formatjs/intl-localematcher` 0.10). Before, a later exact match could beat
  an earlier regional one: a browser set to Mexican Spanish with English as a
  fallback (`es-MX, en`) got English even though Spanish is available. Now each
  later preference counts for only slightly less than the one before, so that
  browser gets Spanish, while a browser set to Afrikaans and English
  (`af, en`) gets English rather than Dutch.
- 3d7bcc6: Add `LocaleDirectionProvider` (`@codaco/fresco-ui/LocaleDirectionProvider`) and
  the `useAppDirection` hook (`@codaco/app-i18n/react`). Mount the provider once
  inside `AppI18nProvider` so that Base UI menus, sliders, tabs and popups follow
  the writing direction of the app's language, as the page's layout already does.
  Without an `AppI18nProvider` above them both read left to right.

  Add `AppDirectionOverride` (`@codaco/app-i18n/react`) for tools that show an
  interface in a direction its language does not have, such as a Storybook
  direction control: every `AppI18nProvider` beneath it writes and reports that
  direction, and `useAppDirection` reports the direction of the formatter that
  `useAppIntl` returns. An override placed between a provider and the
  components beneath it doesn't change that direction. Without a provider,
  `useAppIntl` returns an English formatter in the direction of the
  `AppDirectionOverride` above it.

- f1a4324: Add a right-to-left development pseudo-locale, `ar-XB`
  (`pseudoRtlAppLocale`), beside the accented `en-XA`. Under it the interface is
  laid out right to left and each message's own text runs right to left, while
  interpolated values keep their own direction. `pseudoAppLocales` lists both for
  a development registry, and `isPseudoLocale` tests a tag for either.
- Updated dependencies ([f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [53474c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/53474c15e6db83ecbe936a96f5c84eea4c025a2a), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [9a7b577](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a7b577c665d20d9518fc954dfea6e50497dce6c), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [fac582d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fac582d7449e8e0fce536884ea4cc552194eb892), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [ca27268](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca27268ebb87784f9265423eec9cb1ad03645093), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [949dba2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/949dba2805690e1962dc5373e526e92ebcb4ca85), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [baf5ad7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/baf5ad7f0008986880bbdace7461b05dbfb40169), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a))
  - @codaco/shared-consts@7.0.0

## 0.3.0

### Minor Changes

- 08fd0f7: Brazilian Portuguese (Português (Brasil), `pt-BR`) is now available as an
  interface language in Architect, Interviewer and Fresco, alongside English,
  Spanish and Simplified Chinese. Choose it from the language setting, or let it
  be selected automatically when your browser prefers Portuguese. The built-in
  interview controls participants see are translated too; protocol content keeps
  the language it was written in.
- ee4ad52: Dutch (Nederlands, `nl`) is now available as an interface language in
  Architect, Interviewer and Fresco. Choose it from the language setting, or let
  it be selected automatically when your browser prefers Dutch, whether from the
  Netherlands or Belgium. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- 489bf51: Upgrade the FormatJS toolchain to react-intl 12, `@formatjs/cli-lib` 10, `@formatjs/unplugin` 1.2.12 and `@formatjs/intl-localematcher` 0.9. `defineMessages` and `defineMessage` keep their untyped signatures, so placeholder values are still accepted at the type level.

  Breaking: the descriptors they return are now `readonly`, following react-intl 12. Code that mutated a helper's result no longer compiles; build a new descriptor instead.

- bff61d5: French (Français, `fr`) is now available as an interface language in
  Architect, Interviewer and Fresco, alongside English, Spanish and Simplified
  Chinese. Choose it from the language setting, or let it be selected
  automatically when your browser prefers French — including Canadian, Belgian
  and Swiss French. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- 62617a9: German (Deutsch, `de`) is now available as an interface language in Architect,
  Interviewer and Fresco, alongside English, Spanish and Simplified Chinese.
  Choose it from the language setting, or let it be selected automatically when
  your browser prefers German, including the Austrian and Swiss variants. The
  built-in interview controls participants see are translated too; protocol
  content keeps the language it was written in.
- 5b12f3b: Italian (Italiano, `it`) is now available as an interface language in
  Architect, Interviewer and Fresco. Choose it from the language setting, or let
  it be selected automatically when your browser prefers Italian. The built-in
  interview controls participants see are translated too; protocol content keeps
  the language it was written in.
- 216e8c4: Architect, Interviewer and Fresco now download only the interface language you
  are using, instead of every translation at once. English needs no download at
  all, and starting in another language fetches that one language before the
  first screen appears, so the interface never shows English first and then
  switches. Changing language loads the new one and then switches over, keeping
  the current language on screen in the meantime. If a language cannot be
  downloaded, the app keeps working — in English at startup, or in the current
  language after a switch — and a notice names the language that could not be
  loaded and offers to reload; the language still switches in by itself if a
  later attempt succeeds. In an interview the same notice appears without the
  reload. Installed offline copies of Architect and Interviewer still hold every
  language, so switching works without a connection. A Fresco interview in
  another language now arrives with its messages, so it opens without waiting for
  a download, and Architect's preview and Interviewer fetch the interview's
  language while they prepare it rather than afterwards.

  Breaking: each package's catalog map is replaced by per-locale loaders.
  `commonCatalogs`, `frescoUiCatalogs`, `interviewCatalogs`,
  `networkExporterCatalogs`, `protocolUtilitiesCatalogs` and
  `protocolValidationCatalogs` become `commonCatalogLoaders`,
  `frescoUiCatalogLoaders`, `interviewCatalogLoaders`,
  `networkExporterCatalogLoaders`, `protocolUtilitiesCatalogLoaders` and
  `protocolValidationCatalogLoaders`: for each translated locale, a function that
  dynamically imports that locale's catalog. Combine them with
  `createCatalogSource(...)` from `@codaco/app-i18n/locales`, then either
  `await source.load(locale)` before rendering or pass the source to
  `useLocaleCatalog` from `@codaco/app-i18n/react`, which feeds
  `AppI18nProvider`. `loadCatalog(locale, ...loaders)` loads and merges one
  locale where no source is needed, and `checkCatalogLoaders` in
  `@codaco/app-i18n/catalog-guards` checks that every committed catalog has a
  loader that loads it. `InterviewI18nProvider` from `@codaco/interview` now
  suspends while the catalog for a language it has not shown yet loads, so a
  host that renders it directly needs a `Suspense` boundary above it; `Shell`
  brings its own and shows a spinner in the interview's frame meanwhile.

  A catalog that cannot be loaded no longer reaches an error boundary.
  `useLocaleCatalog` falls back to English for a first load, or keeps the current
  language for a switch, and returns the `failure`; pass it to `AppI18nProvider`
  as `loadFailure`, and read it anywhere below with `useLocaleLoadFailure()`.
  `@codaco/fresco-ui/LocaleLoadFailureToast` presents it as a toast that stays
  until the language arrives, with an optional `onReload` button and an
  `onFailure` callback for error reporting. A fresco-ui toast with both a
  description and an action button no longer pushes the button out of view.

  `Shell` takes an optional `catalog`, and the new `@codaco/interview/catalog`
  entry, which carries no React and can be imported on a server, exports
  `loadInterviewCatalog(requestedLocale, localePreference)`: it negotiates as
  `Shell` does and resolves to the `catalog` to pass, so a server-rendered host
  can deliver the interview's messages with the page and a client host can start
  the download before mounting `Shell`.

- f32135f: Simplified Chinese (简体中文, `zh-Hans`) is now available as an interface
  language in Architect, Interviewer and Fresco, alongside English and Spanish.
  Choose it from the language setting, or let it be selected automatically when
  your browser prefers Chinese. The built-in interview controls participants see
  are translated too; protocol content keeps the language it was written in.
- e5f6a9a: Traditional Chinese (繁體中文, `zh-Hant`) is now available as an interface
  language in Architect, Interviewer and Fresco, written in Taiwan-standard
  vocabulary. Choose it from the language setting, or let it be selected
  automatically: browsers set to Chinese for Taiwan, Hong Kong or Macau now get
  Traditional Chinese instead of Simplified Chinese, while other Chinese browser
  languages still get Simplified Chinese. The built-in interview controls
  participants see are translated too; protocol content keeps the language it
  was written in.

  Chinese browser languages are now matched by script rather than by region.
  `resolveAppLocale` in `@codaco/app-i18n` maps each Chinese tag to its script
  first, so Hong Kong (`zh-HK`) and Macau (`zh-MO`) resolve to Traditional
  Chinese even when the browser also sends a generic `zh`, which previously won
  Simplified Chinese. `@codaco/shared-consts` exports the rule as
  `toScriptMatchingTag`, which the website uses too. A registry that declares a
  regional Chinese tag such as `zh-TW` exactly still receives that tag.

### Patch Changes

- Updated dependencies ([08fd0f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08fd0f7dc2c1a7b757b2caf64ae68aacaaf31572), [ee4ad52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ee4ad52b14e081d25f883d9d170454932749d5ab), [bff61d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bff61d58f17fbb7b021e6591da9575ed4c12cc16), [62617a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/62617a9c21d7e6e200adc162417090a522fac1e6), [5b12f3b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b12f3b977d4244c398301541d978d825f53ea13), [f32135f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f32135fd036f07157198728377dfdbeb30dff747), [e5f6a9a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e5f6a9ac0760f4a67ba353996b43327a5d1b0855))
  - @codaco/shared-consts@6.2.0

## 0.2.0

### Minor Changes

- 9d9f310: Changing an English sentence now invalidates its translations. Every locale
  catalog carries a committed record of the English each of its entries was made
  from, in a sibling `src/locales/<tag>.source.json`, and the catalog guards fail
  when a recorded sentence no longer matches the current `en.json`.

  Until now a reworded English string left every translation saying the old thing
  with every check still green — the catalog was complete, the ICU arguments
  matched, nothing was blank, and the wrong copy was on screen. The failure names
  the message, the English it was translated from, the English it says now, and
  the translation itself, because most English edits are editorial and need a
  re-stamp rather than a retranslation, and only those three sentences together
  tell you which case you are in. Each catalog-owning package gained an
  `i18n:stamp` script that rewrites the records and prints every pair it accepted.

  Breaking: `checkFullLocale` and `checkOverrideLocale` take the locale's
  recorded sources as a required third argument. Read them with the new
  `readTranslationSources(localesDir, locale)`, and generate them with
  `stampTranslationSources`. The argument is required rather than optional
  because provenance a caller can forget to pass is provenance that silently
  stops being checked.

### Patch Changes

- 026b518: A form error whose message includes a number, date or time, such as "Starting
  zoom must be between 0 and 22.", now shows as that sentence in production
  builds instead of an encoded error string.
