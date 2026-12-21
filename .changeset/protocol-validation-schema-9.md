---
'@codaco/protocol-validation': major
---

Adds protocol schema 9, in which attribute (variable) names can use any
script, spaces and punctuation, every string a participant reads can be
translated into several languages, and encrypted attributes are no longer
experimental.

**Breaking:**

- `CURRENT_SCHEMA_VERSION` is now `9`, and `CurrentProtocolSchema` and
  `CurrentProtocol` describe schema 9. `migrateProtocol` and
  `protocolMigrator.migrate` called without a target version now produce
  schema 9 documents. A host that stores or runs protocols must accept
  schema 9; the matching `@codaco/interview` major runs it.
- `migrateProtocol(document, targetVersion, dependencies)` accepts only a
  target it can validate (7, 8 or 9), and its return type follows the target:
  `Protocol<V>` for an explicit target, `CurrentProtocol` without one. The
  result is validated against the target version's own schema, so a migration
  to 8 refuses names only schema 9 allows. `ProtocolMigrator`'s `migrate` has
  the same overloads, and it now caches one result per target version for each
  key, so asking for a second version no longer discards the first.
  `clearCache(key)` drops all of them.
- `detectSchemaVersion` throws `VersionMismatchError` for a document newer
  than `CURRENT_SCHEMA_VERSION`, instead of `SchemaVersionDetectionError`, so
  `getProtocolFileErrorKind` reports it as `'newerVersion'`.
- A codebook ID of `__proto__` is refused. `validateProtocol` and
  `migrateProtocol` look for it in the document as it was read, before a
  schema parse can drop the key, so pass them the raw document.
  `validateProtocol` now takes `unknown`.
- Participant-facing text in a schema 9 protocol is a `LocalizedString`, not a
  `string` (see Localization below), so code that reads a stage's `label`, a
  prompt's `text`, an option's `label` and so on must resolve it first, for
  example with `resolveLocalizedString`.
- `hashProtocol` takes the protocol's `schemaVersion`, and from schema 9 its
  `localization` too. A schema 9 hash covers `{ localization, codebook,
  stages }`, so a translation change produces a new hash. Languages have no
  order, so `hashProtocol` sorts them before hashing: two protocols that differ
  only in the order they list their languages have the same hash. Hashes of
  schema 8 and earlier protocols are unchanged.

Schema 9:

- A schema 9 protocol's `name` can't be empty, and can't contain a character
  that XML 1.0 can't store (a C0 control other than tab, line feed and
  carriage return, a lone surrogate, U+FFFE or U+FFFF), because every GraphML
  export writes it. Tabs and line breaks are allowed. The v8 to v9 migration
  removes those characters from the protocol's name and from the names of node
  types, edge types and variables. It does not name anything: a name with
  nothing left is refused as blank content (`MigrationContentRefusedError`,
  which `describePlace` reports as "The protocol's name" for the protocol's
  own), and two names that become the same are refused as duplicates.
- The v8 to v9 migration otherwise keeps existing names as they are. It records the
  protocol's text as English, since older protocols never recorded a language:
  it adds `localization: { defaultLocale: 'en', locales: ['en'] }` and wraps
  every participant-facing string as `{ en: <text> }`, escaped as an ICU literal
  message. Validation refuses the undetermined language `und` (and `und-*`
  tags) as a declared language, as the default, and as a localized-string key. A Narrative preset's `highlight` list of variable IDs becomes a list of
  `{ variable, label }`, and its `edges.display` list of edge type IDs becomes
  a list of `{ type, label }`, each label taken from the variable's or edge
  type's name (or its ID) and wrapped as `{ en: <text> }`. Each Network
  Composer edge entry gets a `label` taken from its edge type's name (or its
  ID) and wrapped the same way. Codebook node types, edge types and variables
  have no `label`: participants never see a codebook name. A Network Composer
  field with no caption gets its attribute's name (or its ID) as its `label`,
  escaped so that markdown shows it as written, and wrapped the same way: an
  optional field that was left out gets the default the interview showed. A
  caption given as empty or blank is the researcher's own content left blank,
  and is refused like a blank prompt (below). An empty optional text that schema 9 requires to be
  non-empty is removed, as are Network Composer scale end labels that were not
  strings. A required label or title that schema 8 accepted empty or blank is
  filled in: a stage name becomes `Stage` and its position (as the v7 to v8
  migration names a stage with none); an option label becomes the option's
  value (`Yes` or `No` for a Boolean attribute); a Name Generator side panel
  title becomes `Panel` and its position; a Name Generator Roster card or sort
  label takes its attribute's name; and a Narrative Pedigree condition label
  takes the name of the attribute that records it, numbered if another
  condition on the stage already has that label. Only text changes, never an
  option value or ID. The migration never invents the instrument's own
  content: a protocol whose prompt or question (including a form field's
  `prompt`, a Network Composer field's caption given as blank, a Family
  Pedigree's prompt and nomination prompts, and a Categorical Bin's
  `otherVariablePrompt`), ordinal or categorical option value, or node type,
  edge type or attribute name is empty or blank (line breaks and spaces only
  included) is not migrated. `migrateProtocol` throws the new
  `MigrationContentRefusedError` for it, a `MigrationResultInvalidError` whose
  `problems` name each place in plain English (the stage and prompt, the stage,
  form and field, or the type, attribute and option, with the option's label),
  numbering a prompt, field or option by its position in the protocol as the
  researcher made it, before the migration removed or added any;
  `formatRefusedContent` lists them one per line. It is thrown only when every
  issue is such content, so any other invalid result still throws
  `MigrationResultInvalidError`, whose new `issues` list gives each problem's
  `code`, `message` and `path` in the migrated document.
  `getProtocolFileErrorKind` classifies the refusal as the new
  `upgradeRefusedContent`, a fault of the file rather than of the upgrade, and
  `protocolFileErrorMessages.upgradeRefusedContent` (translated into every
  catalog language) tells researchers to correct each listed problem in the
  version of Architect that made the protocol. Its migration notes tell researchers what the new
  version allows, that the text is recorded as English, so they should confirm
  the default language and change it in Architect if the protocol is written
  in another one, and which empty content they must correct in the version of
  Architect that made the protocol before upgrading.
- Schema 9 keeps the optional `experiments` property, for features released
  within a schema version, but `encryptedVariables` is no longer one of them:
  an attribute marked `encrypted` is always encrypted. `ExperimentsSchema` and
  the `Experiments` type now describe schema 9's experiments. There is one,
  `protocolReview` (Architect's Automated Protocol Review), which is on when
  the key is present. Its value is any JSON object: what is inside belongs to
  the app that implements the experiment and can change between app versions
  without a schema change, so a host must not rely on its shape. Schema 9
  refuses `encryptedVariables` or any other key in `experiments`. Schema 8
  still accepts `experiments.encryptedVariables`.
- The v8 to v9 migration keeps `experiments` but removes `encryptedVariables`
  from it, and leaves a protocol without `experiments` without it. If
  `experiments.encryptedVariables` was not `true`, it also removes `encrypted`
  from every node attribute, because schema 8 interviews stored those
  attributes without encryption. A host that stores `experiments` apart from
  the rest of the protocol must put it back into the document it migrates, or
  an encrypted protocol loses its encryption. The v7 to v8 migration now keeps
  an `experiments` object the document already carries, rather than replacing
  it with an empty one, so this holds for a document migrated from schema 7
  too.
- Schema 9 refuses an Anonymisation stage whose minimum passphrase length is
  longer than its maximum, since no participant could choose a passphrase.
  The v8 to v9 migration removes both lengths from such a stage, so the
  interview's default minimum applies, and its migration notes say so.
- Schema 9 refuses a skip logic, stage filter or panel filter rule that
  compares the answers to an encrypted node attribute. Rules are checked
  without the participant's passphrase, so such a rule only ever compared the
  encrypted text. A rule that only checks whether the attribute is answered
  (`EXISTS` or `NOT_EXISTS`) still works, so schema 9 accepts it. When `experiments.encryptedVariables` was on, the v8 to v9
  migration removes the comparing rules from skip logic, stage filters and
  the filters of panels that list the interview's network, and keeps the
  other rules and their join. In a panel over an external data file it
  removes every rule about an encrypted attribute, including `EXISTS` and
  `NOT_EXISTS` rules, because no column of the file can be stored in an
  encrypted attribute. A filter that this leaves with no rules is removed,
  whatever its join, so it no longer limits whom its stage or panel shows.
  Skip logic left with no rules is removed in the same way, so its stage is
  always shown; a stage shown only when a removed rule matched may never have
  appeared before. A filter or skip logic that already had no rules is left
  alone, and schema 9 still refuses it. Its migration notes tell researchers
  to check the stages that used the removed rules.
- Schema 9 refuses two options of one ordinal or categorical attribute with
  the same value, compared as text (so `1` and `"1"` are the same value) but
  without folding case. The v8 to v9 migration keeps the first option with
  each value and removes the later ones; answers, filters and skip logic keep
  the value they use. Where that leaves a `minSelected` above the options
  left, it is removed. An attribute left with one option is still refused.
- An introduction panel's `text` is optional in schema 9, and when present,
  like its `title`, every translation must contain text. The v8 to v9
  migration removes text that is blank in every language, so the panel shows
  only its title, and gives a blank title the stage's label. A Categorical Bin
  prompt's `otherOptionLabel` and `otherVariablePrompt` must also contain text;
  the migration gives a blank `otherOptionLabel` the text `Other`, and refuses
  a blank `otherVariablePrompt`.

- Schema 8 still refuses names outside `a-z`, `A-Z`, digits and `. _ - :`, with
  a message that says so. `VersionlessProtocolSchema`, the version 8 body
  without its `schemaVersion`, is now exported.
- The v3 to v4 migration no longer strips characters outside `[a-zA-Z0-9._:-]`
  from type names, variable names and option values. It turns tabs and line
  breaks into spaces, removes other control characters, trims the result, and
  falls back to the record's ID when nothing is left. Filter, skip logic and
  panel rules that refer to an option value it changed are updated to match.
  A migration to schema 7 or 8 still applies the old rule, which those schemas
  enforce: each migration step now receives the target version as a third
  argument to `migrate`.

Localization:

- A schema 9 protocol declares its languages in a required
  `localization: { defaultLocale, locales }` block of BCP 47 tags. Every string
  a participant reads (stage labels, prompts, panel titles, form captions and
  hints, option labels, Information items, census and pedigree copy) is a
  `LocalizedString`: a record from a declared locale tag to that language's
  text. Markdown fields hold markdown in each language.
- Each localized field declares its shape: plain or markdown, and one line or
  several. Only Information text, an introduction panel's text, the finish
  stage's text before and after finishing, the Anonymisation explanation and
  the stage error message hold several lines; every other field, plain fields
  and messages included, is one line, and a translation of it containing a
  line break (LF, CR, U+2028 or U+2029) is refused. The v8 to v9 migration
  replaces each run of line breaks in one-line text, with the spaces around
  it, by one space and trims the ends, unless that would leave the text
  blank, and its migration notes say so. The join runs after the repairs and
  refusals, and text of only line breaks and spaces is blank either way: a
  stage named with only line breaks becomes `Stage` and its position, and such
  a prompt is refused. `collectLocalizedStrings` reports
  each string's `lines`. New exports: the `LocalizedTextLines` and
  `LocalizedTextShape` types and `localizedTextShapeAt` (the shape a schema
  declares at a path). What counts as a line break is defined once, in
  `@codaco/shared-consts`.
- A localized string needs a translation in at least one declared language, not
  in every language and not necessarily in the default one. A missing
  translation, in the default language or any other, is a warning from
  `analyzeProtocolLocalization` and never a validation error. The order of
  `locales` has no meaning, so nothing reads it.
- Each value is an ICU MessageFormat message. A message may only be literal
  text unless its setting declares arguments (see the Family Pedigree's
  checklist wording): otherwise arguments, `plural`, `select`, number and date
  formats are refused, and markup is read as literal text everywhere. `escapeMessageText` turns plain
  text into such a message (escaping `{`, `}` and quoting apostrophes) and
  `messageText` turns it back, so an editor can show and save plain text.
- Codebook node types, edge types and variables have only a `name`, which
  exports and rules use and participants never see. Text participants see
  belongs to the stage that shows it.
- A Narrative preset's optional `highlight` is a list of
  `{ variable, label }`, where `label` is the localized text the preset
  switcher shows participants for that attribute.
- A new `LanguageChooser` stage lets the participant choose among the
  protocol's languages.
- Disease labels in a Narrative Pedigree stage must be unique in every
  declared language.
- New exports: the `LocalizedString`, `LocalizedStringFormat`, `LocaleTag`,
  `LocalizationDeclaration`, `LocaleMetadata`, `ResolvedLocalizedString`,
  `ProtocolLocalizationWarning` and `LocalizedStringHit` types;
  `resolveLocalizedString` (takes the participant's languages in order of
  preference, the first being the language shown, and picks the best available
  translation: the first language or its closest related language, then each
  other language in turn, then the protocol's default language, then any
  language that has the text; it reports the language it found and how it found
  it);
  `selectProtocolLocale` and `normalizeLocalePreferences` (choose a protocol
  language from a list of preferences, in order, matching Chinese by script);
  `sortByLanguageName` (sorts any list of languages alphabetically by name,
  collated for the language its reader uses); `canonicalizeLocale`;
  `getLocaleMetadata` (a language's own name and text direction, with CLDR's
  English name and autonym standing in where the JavaScript runtime has no name
  for the language); `analyzeProtocolLocalization` (missing translations);
  `collectLocalizedStrings`; `escapeMessageText` and `messageText`;
  `escapeMarkdownText` (turns plain text into markdown that shows it as
  written).
- A Network Composer form field is now a union on `component`, so its scale
  end labels are localized fields of their own. Its `label`, the caption
  participants read, is required and not blank, since the attribute's own
  label is not translated.
- A form field's `prompt` is held to the same rule: every translation must
  contain text, so a translation of only spaces (or of invisible characters
  such as a zero-width space) is invalid, and one blank translation is an
  error rather than a gap the interview falls back over. A prompt is judged as
  written, so markdown that draws nothing from visible characters, such as
  `**` or `&nbsp;`, is not recognised as blank. New exports: `isBlankText` and
  `isBlankMessage`.

Participant data files (rosters):

- `validateNames` and the new `isUsableExternalAttributeName` accept any name
  the codebook allows once it is in NFC.
- `readRosterCsv(text)` reads a CSV roster the way an interview loads it, and
  keeps a column called `__proto__` or `constructor`, or one whose name
  contains a dot, exactly as written. The package now depends on `csvtojson`.
- `findRosterCharacterProblems(text, format)` finds characters XML 1.0 can't
  carry in a CSV or JSON roster, placed by column, row and cell, node and
  attribute, or line, so a host can refuse the file before it reaches an
  interview. Its types are `RosterCharacterProblem`, `RosterCharacterReport`
  and `RosterFormat`.
