# @codaco/architect

## 9.0.0

### Major Changes

- 97933ea: Architect 8 now comes with Architect 9, so you can keep working on a schema 8
  protocol without upgrading it. Architect 8 opens in the same browser tab, at
  `/v8/` on the Architect site, and works offline too: Architect 9 downloads it
  in the background, after it has finished loading itself.

  - When you open a protocol made for schema 8 or earlier — from a file, by
    dragging it in, from your computer's file manager, or from the library —
    Architect asks how to open it. **Upgrade to schema 9** creates an upgraded
    copy and opens it; the original is never changed. **Keep editing as schema
    8** opens the protocol, unchanged, in Architect 8.
  - The protocols you saved in Architect 8 appear in the library beside your
    schema 9 protocols, marked with their schema version. Their menu can
    upgrade the protocol, open it in Architect 8, download it as a `.netcanvas`
    file or show its details. Architect remembers when you chose to keep a protocol in
    Architect 8 and opens it there next time.
  - Architect 9 keeps its own library, separate from Architect 8's. It never
    changes or deletes a protocol saved in Architect 8, and **Clear all locally
    saved protocols** removes only what is saved in Architect 9.

- 1769104: Protocols can now be translated. A schema 9 protocol declares the languages
  its text is written in, and participants see each interview in the language
  that suits them best.

  How an interview picks its language:

  - An interview shows the protocol in the first of the participant's browser
    languages that the protocol offers, or in the protocol's default language
    when it offers none of them. A close regional match counts: a browser set to
    `es-MX` gets a protocol's `es`, and `zh-TW` gets `zh-Hant`. This is checked
    again each time the interview opens, until the participant chooses a
    language.
  - A new Language Chooser stage lets participants choose one of the protocol's
    languages. Its heading is the stage's own text, which starts as "Choose a
    language" and can be reworded and translated in Architect; participants read
    it in the interview's current language. The languages are listed
    alphabetically by their own names, sorted for the interview's
    language, and the order they are stored in has
    no effect. The current one is selected, and choosing
    another switches the whole interview at once. The choice is saved with the
    interview. The stage can appear anywhere, more than once.
  - Buttons, menus and other text that Network Canvas provides are part of the
    protocol too, so they follow the same language as the rest of the
    interview. The language setting in the interview's settings menu has been
    removed.
  - Text that is missing in the participant's language is shown in the best
    available translation: first in another language their browser lists, then in
    the protocol's default language, then in any language of the protocol that has
    it. Each step accepts a close regional match.
  - The interview marks itself, once, with the interview language and its
    direction, and lays everything out in that direction, including its
    navigation, dialogs and notifications. Text inside it does not mark a
    language of its own, even when it falls back to another language, apart
    from the Language Chooser, which names each language in that language.
  - Participants never see a codebook name. A Narrative preset switcher lists
    highlighted attributes and drawn edge types by the translated labels the
    preset gives them, a Network Composer stage gives each edge type it lets
    participants draw a translated label of its own, and a Network Composer
    field shows its own translated caption. A form field is always captioned with its own prompt: a prompt can no
    longer be only spaces, so the attribute's name never stands in for it.

  In Architect:

  - A new Languages page lists the protocol's languages alphabetically by name,
    lets you add languages, remove one with its delete button and choose the
    default one from a list, explains which translation participants see, and
    shows which text is still missing a translation. Languages have no order, so
    there is no way to reorder them. Text only needs a translation in at least
    one language: a missing translation, in the default language or any other,
    is a warning and never an error. A language can't be removed while it is the
    default, or while it holds the only translation of some text, and its delete
    button says why.
  - A translation table shows everything participants see beside its
    translation into each of the protocol's languages, one column per language.
    Open translation table, on the Languages page and in the Language Chooser's
    editor, opens it in a dialog over the Languages page that fills the window.
    The page's address records that the table is open and what it shows,
    so Back closes it. Rows are grouped by stage, with each stage's position, name
    and interface, then by codebook type, and each row is named the way its
    editor names it, such as "Page heading" or "Item 1 › Content". Each cell is
    edited where it is, formatted text with the stage editor's formatting
    buttons, and checked when you leave it. Changes stay in the table, each
    marked, until Save writes them all into the protocol as one change that a
    single Undo takes back; while any cell holds text that can't be saved, Save
    refuses and takes you to that cell, showing it even if a search, filter or
    hidden column had taken it out of view. Cancel closes the table, asking first
    when it would throw changes away. Escape and a click outside don't close it,
    and Back or a reload asks before losing changes. Escape undoes your change to
    a cell, the arrow keys move between rows, and Ctrl+Enter moves to the next
    row. An empty cell
    shows what participants using that language see instead, tagged with that
    translation's language. A menu shows every translation, those missing
    a translation into any language shown, or those missing one language; a
    search finds strings by place or translation; and language columns can be
    hidden. Placeholders show as named pills whether or not a cell is being
    edited, and the table's scrollbars stay visible while it overflows.
  - On the Languages page, a language that some wording is not translated into
    yet is marked "Missing translations". While translations are missing, a note
    in the stage list names the languages that need them and opens the table on
    every missing translation.
  - A new protocol asks which languages participants can take it in, and,
    when you choose more than one, which of them is the default. A protocol
    upgraded from an earlier version is recorded as written in English, and each
    language's row has a button that changes which language its text is
    recorded as, for a protocol that is really written in another language.
  - Once a protocol has more than one language, each text field in the stage
    editors has a language menu that shows which languages its text still needs.
    All the menus switch together, so you can work through a stage in one
    language. The menus name each language in Architect's language, with its
    own name beside it. A note under a field with a missing translation tells
    you what participants will see instead, and says when their browser's other
    languages could change that. Node types, edge types and attributes have only a
    name, which participants never see.
  - Each attribute a Narrative preset highlights and each edge type it draws has
    a label of its own, which participants see in the preset switcher. You write
    and translate it in the Narrative stage editor; it starts as the attribute's
    or edge type's name.
  - Each edge type a Network Composer stage lets participants draw has a label of
    its own, which participants choose it by. You write and translate it in the
    stage editor; it starts as the edge type's name.
  - Each Network Composer form field needs a caption, which can be translated.
    Choosing the field's attribute fills in its name as the caption, until you
    write one of your own.
  - The printable protocol summary shows every text in all of the protocol's
    languages, alphabetically, with the default language marked, and says which
    language participants see where a translation is missing. Its cover lists
    the protocol's languages.
  - The New Stage menu has a new Utilities capability, which lists the
    Information interface and the Language Chooser. The Language Chooser's
    editor lists the languages participants will be offered, which is every
    language the protocol is written in, and manages them the same way as the
    Languages page: you can add languages, choose the default, and remove one,
    under the same rules.
  - A preview opens in the language a participant with your browser would see,
    rather than in Architect's own language.

  In Interviewer and Fresco:

  - The language an interview is shown in is not interview data: it is not
    saved with the interview and not exported. A language the participant
    chooses lasts for the rest of their visit in that browser tab, including
    across a reload.
  - Interviewer's new interview form no longer asks for a language, and the
    confirmation at the end of an interview follows the interview's language.
  - Fresco reads the participant's browser languages from their request, so the
    server and the browser agree on the interview's language.

  **Breaking for hosts of `@codaco/interview`.** The Shell no longer takes
  `localePreference`, `onLocaleChange`, `allowLanguageSelection` or
  `requestedLocale`. Pass `requestedLocales`, the participant's browser languages
  in order (`navigator.languages`, or a parsed `Accept-Language` header on a
  server). The interview keeps the participant's chosen language itself, in the
  tab's `sessionStorage` keyed by interview id, so a host stores nothing for it.
  An optional `statedLocale` states a language on the participant's behalf,
  replacing a held preference in place, and an optional
  `onLocalePreferenceChange` tells a host whose own controls follow the
  interview's language which one the participant chose. `SessionPayload` now
  requires `localeOptions`, the `LocaleMetadata` of every language the protocol declares
  (from `getLocaleMetadata` in `@codaco/protocol-validation`), which is never
  stored. `localeOptions` holds one entry for each declared language, in any
  order: the interview sorts them, and the Shell throws only when the set of
  languages differs from the protocol's. The `onSync` snapshot is typed
  `SessionSnapshot`. Components used
  outside the Shell that show protocol text need a `ProtocolLocalizationProvider`.
  The package README describes the whole contract.

- 151e511: Names in a protocol can now be written in any language. Node types, edge types,
  attributes and option values can use any script, spaces and punctuation, so a
  study can name an attribute "Âge", "年龄" or "Close friend" rather than keeping
  to unaccented letters, numbers and `. _ - :`. A name still can't be empty,
  start or end with a space, or contain tabs, line breaks or other invisible
  control characters. Names are saved without spaces at either end, and an
  accented letter is stored the same way however it was typed.

  Protocols now use schema 9, the protocol version that allows these names. When
  you open a protocol made with an earlier version, Architect creates an upgraded
  copy and leaves the original as it was. Existing names are kept exactly as
  they are, except that invisible control characters that exported GraphML files
  can't store are removed from the protocol's name and from the names of node
  types, edge types and attributes. A protocol's name can no longer contain these
  characters: Architect removes them when you create or rename a protocol. Interviewer and Fresco keep an older protocol on schema 8 when it is
  imported, and never upgrade it. Update
  Interviewer and Fresco to
  this release before you use a schema 9 protocol with them, because earlier
  versions can't open it. A protocol made with a newer version of Network Canvas
  than the app can run is now reported as needing an update to the app, rather
  than as an unreadable protocol.

  In Architect:

  - The hint under a node or edge type's name now suggests names you can type in
    as they are. The last release suggested "Works With" in English, and
    "Organización" and "Trabaja con" in Spanish, and the field then refused them.
    Every suggestion is now accepted, and each language suggests names its
    researchers would naturally use.
  - A name that would clash with another column in exported data is refused as
    you type it, and the message names the other column. A categorical attribute
    is exported as one column for each option, named after the attribute and the
    option, and a layout attribute as one column for each coordinate. So an
    attribute called "age_1" can't sit beside a categorical "age" attribute that
    has the option "1", and no attribute can take the name of a column every
    export includes, such as "nodeID" or "label". Names that an export would
    write the same way are refused too: GraphML files replace spaces and most
    punctuation with "_", so "close friend" and "close_friend" can't both be
    used, and CSV files put an apostrophe before a name that starts with "=",
    "+", "-" or "@", so "=total" and "'=total" can't either.
  - Two options of one attribute that would be exported to the same column, such
    as the number 1 and the text "1", are refused.
  - A participant data file (roster) is checked for characters that exported data
    can't carry, which are usually invisible control characters pasted in from
    another program. A file that contains one is refused when you import it, and
    the message names the row and column, or the line, to fix.
  - A roster's column headers can be any name an attribute can have. A roster
    with two headers that are the same name written two ways, such as an accented
    letter stored as one character in one and as two in the other, is refused,
    because only one of the two columns could fill the attribute.
  - The roster preview shows the values of a column called "constructor" or
    "toString" correctly.

  In interviews:

  - Rosters match their columns to attributes by name in any language, including
    a spreadsheet saved on a Mac that stores accented letters differently. A
    roster with two such columns for one attribute shows an error instead of
    keeping only one column's values. An option whose value looks like a number
    or `true` keeps the value the codebook gives it.
  - Columns and attributes called "constructor" or "toString", and names that
    contain a dot, are read, shown, searched and sorted like any other name.
    Before, some of them were dropped or read wrongly.

  **Breaking for hosts of `@codaco/interview`.** The engine now runs schema 9
  protocols. `COMPATIBLE_PROTOCOL_SCHEMA_VERSION` (from
  `@codaco/interview/protocol-schema-version`) is `9`, and `ProtocolPayload`
  (from `@codaco/interview/contract`) is typed from the schema 9 protocol. A host
  must migrate stored protocols to schema 9, for example with `migrateProtocol`
  from `@codaco/protocol-validation`, before it hands them to the Shell. Hosts
  that already migrate to `COMPATIBLE_PROTOCOL_SCHEMA_VERSION` only need the
  `@codaco/protocol-validation` and `@codaco/shared-consts` majors released
  alongside this one. Roster CSV files are now read with `readRosterCsv` from
  `@codaco/protocol-validation`, and the package no longer depends on
  `csvtojson`.

### Minor Changes

- b8a5637: Per-person and per-connection forms now move the participant along, as the person form of a Family Pedigree stage does. Choosing an option brings the next unanswered question into view, and once every question for one person or connection is answered, the form saves and moves on to the next one by itself after a short pause. Changing an answer already given does not move on.
- 0aee4be: An Anonymisation stage's explanation is now one text. Its title, which was a
  separate field, is the explanation's first line, written as a heading, so the
  stage has one text to edit and translate. Architect shows a single
  Explanation field in the Task explanation section, with Heading 1 in its
  toolbar for the title, and the title no longer has a length limit.
  Participants see the same screen as before.

  Upgrading a protocol from schema 8 moves each Anonymisation title to the
  start of its explanation as a heading, escaped so it shows exactly as it was
  written. The migration notes describe this in every supported language.

  For developers: the schema 9 Anonymisation stage's `explanationText` is a
  localized markdown string rather than `{ title, body }`, and
  `SyntheticInterview` takes it as one string.

- 3ce654b: Architect and Interviewer have a Feedback button. In Architect it is in the toolbar in the bottom left corner of every page; in Interviewer it is in the top bar. It opens a form, attached to the button, that sends your feedback privately to the Network Canvas team, with your email if you would like a reply. Without an email, your feedback is anonymous. It never carries the installation ID, and in Interviewer it is sent whether or not analytics are turned on. Every Feedback button in an app opens the same draft, so closing the form, or the menu that contains the button, does not lose what you wrote. You can write with lists and bold or italic text. If it cannot be sent, the form keeps what you wrote so you can try again. In `@codaco/fresco-ui`, the new `navigation/FeedbackDialog` component draws the button and the form, which opens in a popover attached to the button; in `@codaco/shared-consts`, `appFeedbackSurvey` sends the feedback as a PostHog survey response and `sendAnonymousPostHogEvent` delivers it without posthog-js.
- aec00cc: The controls at the bottom of the window are arranged in the same way on every page of Architect. What you can do is on the left: **Preview**, **Export**, **Review protocol**, **Print** and **Feedback**, followed by the number of issues when there are any. Where you can go is on the right: **Undo** and **Redo**, then **Close protocol** (previously **Return to Start Screen**) or **Return to Stages**, or, in a stage editor with changes to save, **Cancel** and **Finished Editing**.

  - **Export** is offered only on the Stages page.
  - In a stage editor, **Return to Stages** is shown until you change something. **Cancel** then takes its place, beside **Finished Editing**.
  - The main action on a page is green, and **Preview** is blue.
  - In a stage editor, a panel below the stage's name shows the type of the stage, with buttons for the **Walkthrough** and the **Documentation** of that type.

- 85c67fe: Architect is now available in Arabic (العربية), its first right-to-left
  language. Choose it from the language menu, or let Architect follow a browser
  that prefers Arabic; every screen is then laid out from right to left. This is
  the language of Architect itself: the languages a protocol is written in are
  separate, and are still set on the protocol's Languages page.

  The Arabic is Modern Standard Arabic. It was checked by reverse translation
  and has not yet been reviewed by a native speaker, so corrections are welcome.

- d8cf8b0: In Architect's stage editors, you now choose an attribute from a select box on the field itself instead of from a separate window. The chosen attribute is shown in the box. When you open the box, a search box is ready for typing and filters the attributes as you type, matching letters in order, so "mrd" finds "married". To create an attribute, type its name and choose "Create" from the top of the list, which also says what type the new attribute will have. The chosen attribute moves into the box with a short animation, and the box's border flashes once to confirm the choice.

  Attributes that cannot be used in a field are now dimmed in the list instead of being hidden. Choosing one shows why it cannot be used, for example because it is the wrong type or because another stage already uses it. A field that holds such an attribute shows the reason below it. In the name generator's list of attributes to assign, an attribute that another row already assigns can no longer be chosen again.

  Attributes are no longer renamed from a stage editor's field; rename them on the Codebook page.

  In every `@codaco/fresco-ui` dropdown list (menus, selects, comboboxes and the icon picker), the highlight now follows the pointer at once instead of fading in. `@codaco/fresco-ui` also exports `fuzzyMatchScore` and `fuzzyFilter` from `@codaco/fresco-ui/utils/fuzzyMatch`, and `useComboboxTriggerEscape` from `@codaco/fresco-ui/hooks/useComboboxTriggerEscape`.

- 66d51b4: Architect has a new experimental feature, **Automated Protocol Review**, which
  asks an AI model to look for problems in your protocol and suggest fixes.

  - A new **Experimental features** page, opened from the flask icon at the end
    of the navigation bar, is where you turn the feature on for a protocol.
    Experimental features may change or be removed at short notice.
  - With it on, the Stages screen has a **Review protocol** button. Each time
    you ask for a review, it says what will be sent, then asks for a synopsis of
    your study, who takes part and how the interview is administered, and your
    research questions. Research questions are optional but recommended: without
    them the problems found are less specific. These study details are saved in
    the protocol and filled in for you the next time, to check or change.
  - A review looks at the protocol's structure, its node and edge types,
    attributes and forms, skip logic and filters, wording, and the burden on
    participants, and lists the problems it finds, most serious first.
  - You go through the problems one at a time and choose **Fix for me**, which
    changes the protocol straight away and can be undone, **I will fix this**,
    which keeps the problem on your list with a link to where it is, or
    **Dismiss**. A fix is only offered while it still fits your protocol and
    leaves it valid. A fix changes only your stages and codebook, and writes
    text only in the protocol's default language: translations into your other
    languages are left as they were, and a notice reminds you to check them.
  - **Dismiss review** removes a review when you have finished with it, so that
    you can ask for a new one.
  - The review and your choices are kept in your browser, beside the protocol.
    They are not part of the protocol file.
  - You choose which model writes each review: Claude Opus 5.5, made by
    Anthropic, GPT-6.1 Sol, made by OpenAI, or a model of your own.
  - A review by Claude or GPT needs an internet connection. It sends the
    protocol and your study details to a Network Canvas service, which passes
    them to the provider of the model you chose. Images, video, audio, other
    resources and any API keys saved in the protocol are never sent. Check that
    your IRB or ethics review body permits this before you use the feature.
  - **Your own model** is one you run yourself or that your institution
    provides, for example with Ollama or LM Studio: anything with an
    OpenAI-compatible API that accepts requests from a web page. You give its
    address, the model's name and an API key if it needs one, and can test the
    connection before you start. The protocol and your study details then go
    straight from your browser to that address, and never through the Network
    Canvas service; the review is not shared with the team, and the hourly limit
    and budgets do not apply. The address, model name and key are kept in your
    browser only. A model on your own computer also works offline. To allow
    this, Architect may now connect to any `https` address and to `localhost`.
  - **Share this review with the Network Canvas team** is ticked unless you
    untick it. While it is ticked, the team keeps a copy of your study details,
    your protocol, and the review's findings and suggested fixes, with which
    model wrote the review, when, and the language you use Architect in. Files
    in your protocol and the values of saved API keys are not included, only
    their names, and nothing is added that identifies you or your browser. The
    copy is deleted automatically 90 days after the review and cannot be
    removed sooner. It is used only to improve this feature. Unticked, the
    service keeps nothing.
  - Under any review, shared or not, each problem asks whether it was
    **Useful** or **Not useful**, and why not, and **Leave feedback on this
    review** lets you tell the team what you thought of the review. Answers go
    to the team without the text of the problems and without anything that
    identifies you or your browser. Both are optional. If written feedback
    cannot be sent, Architect says so and keeps what you wrote.
  - The service is free and limited: 5 reviews an hour for each browser, and a
    daily and a monthly budget for each provider, shared by everyone who uses
    it. A provider whose budget is spent is greyed out until it starts again,
    and the other can still write your review. Architect tells you when a limit
    is reached and when you can review again.

- 586b6b0: The Codebook page has a new layout. The ego, the node types, the edge types, the interview and the layouts are sections of one table, which shows the validation rules and the uses of every attribute. The color and the icon beside the name of an attribute show its type. The attributes of each section are in alphabetical order, and the table can no longer be sorted by another column. The layouts are the rows of one section, and each row says which node types the layout is applied to. **Add layout** creates a layout before any stage uses it. The heading of each type says how many stages use it, and lists them when you click those words or hold the pointer over them. A list of the sections beside the table moves to a section when you click it, and creates node types and edge types. The search now finds the options of attributes as well as names, and shows the option that it found, and both the search and **Show unused only** are kept when you open a stage and come back.

  You now edit an attribute in its own row. Clicking a row opens its name, type, options and other settings, together with its validation rules and links to the stages that use it. Architect asks "Discard your changes?" before it closes a row that has unsaved changes. The type of an attribute can be changed only while nothing uses the attribute.

  The Label of a node type is the first row of its section, and dynamic attributes are rows of the table like other attributes. An unused dynamic attribute counts as unused on the page and in the warning in the navigation bar.

  When something is in use, the page now says what to remove before it can be deleted. For a node type or an edge type, hold the pointer over its delete button. Network files are no longer listed on the Codebook page. They are on the Resources page, where you can preview and download them.

- 93c4a14: The Codebook page now uses the same node type, edge type and attribute
  editors as the stage editors. The type editor is titled "Create new node type"
  or "Edit this node type" (and the same for edge types) and saves with "Save
  entity". The window for a new attribute is titled "Create attribute". Problems with a
  type or an attribute are reported when you save, and the first field that
  needs attention receives focus. Closing any of these editors with unsaved
  changes asks "Discard your changes?" first, on the Codebook page and in the
  stage editors. If the image for a custom shape is no longer available when you
  save, the message appears under the Shape field and names the shape. Node types,
  edge types and attributes can also be created from the codebook shown on the
  Summary page.
- 35cd87b: Architect now has a light and a dark color theme. By default, it uses the theme that is set on your device. To choose a theme yourself, use the new **Color theme** menu in the header. Architect remembers your choice on this device. The printable summary is always shown and printed in light colors, and a preview of an interview looks the same in both themes.
- a14e7a6: The preview settings are renamed. "Start preview with example data" is now "Generate example attributes for all entities". The stage editor's preview settings also have a new setting, "Generate example entities". With it on, the preview starts at the stage with the nodes and edges that the earlier stages add, and nothing on the stage itself is filled in, so you can try out a form's validation or see how long the stage takes to complete.

  When the preview would start with no nodes or edges, the Preview button is unavailable for a stage that only shows nodes or edges, such as a Per Alter Form or a Dyad Census. Its tooltip says to turn on example entities or example attributes, because otherwise that stage would be skipped.

- 8013175: The toolbar of the Stages page has a Preview button, which opens a preview of the interview at its first stage. The button next to it opens the same preview settings that the stage editor has.
- 7de1ffd: Notes about the whole protocol are now listed under Issues in the toolbar, instead of above the protocol card on the Stages page. These include the warnings about the shared or retired Mapbox testing token and about attributes that are written both with and without validation. The Issues button is now a warning icon with the number of issues, such as "2 issues". It is shown on every page of a protocol while there is a note to read. In the stage editor, the Issues list shows the stage's own problems first and then the notes about the whole protocol.
- 4de3f45: Architect can now send a protocol straight to Interviewer.

  **Architect**

  - The toolbar's **Download** button is now an **Export** button on the Stages
    page. It opens a menu with **Download** and a new **Send to Interviewer**. While either runs,
    and for a moment after, the Export button says how it is going
    (Downloading..., Downloaded, Sending..., Sent).
  - **Send to Interviewer** opens Interviewer in a new tab and passes it the
    protocol, bundled exactly as Download would save it. The production site sends to
    interviewer.networkcanvas.com; the development site and its previews send to
    interviewer.networkcanvas.dev.
  - If the protocol cannot be bundled (a resource cannot be read, or the finish
    stage has no text), the new tab closes again and the same explanation as for
    Download is shown. If Interviewer does not receive the protocol, for example
    because the browser blocked the new tab, a dialog suggests downloading the
    protocol and opening the file in Interviewer instead.

  **Interviewer**

  - When Architect opens it, Interviewer accepts the protocol Architect passes
    and imports it once Interviewer is unlocked (or set up, on first use). It
    only accepts protocols from Architect's own sites.

  **Shared constants (`@codaco/shared-consts`)**

  - Adds the message types, origin rules and helpers both apps use for this
    handoff (`parseInterviewerHandoffPayload`, `readInterviewerHandoffReply`,
    `interviewerOriginFor`, `isAllowedArchitectOrigin` and related exports).

- 1c87419: You can now undo and redo changes while you edit a stage, before you save it. **Undo** and **Redo** appear in the bottom right corner of the stage editor after your first change. Each step is one action, such as some text that you typed, a setting that you switched on, or a prompt that you added, and includes any changes that the action made to the codebook. The keyboard shortcuts for undo and redo also work, except while you are typing, when they apply only to that text.
- ded615f: The Stages page now shows the stages of a protocol as a map, in place of the timeline.

  - A line connects the stages in the order of the interview. Where a stage has skip logic, the line divides, so that you can see which stages a participant can skip and where the interview continues. Select the point where the line divides to open the skip logic of that stage.
  - Each stage has a menu with commands to edit, preview, duplicate, move and delete it, to insert another stage before or after it, and to add or remove its skip logic. You can open the menu with the button on the stage, with a right-click or from the keyboard.
  - To move a stage, drag it to one of the places that the map shows, or use the **Move…** command. The map only offers places where the stage can go. For example, a stage must stay before any stage that its skip logic leads to.
  - To add a stage, point to a line and select the button that appears.
  - If a stage cannot be deleted, Architect explains why and names the other stages that depend on it.
  - A stage that has a filter has a funnel icon below its name.
  - Stages no longer have numbers. The stage editor, the settings of skip logic, the translation table, the printable summary and the protocol review all refer to a stage by its name.

- 802c437: Architect has a new start screen.

  - The first page has three buttons: **Create a new protocol**, **Open an
    existing protocol** and **Open the Sample Protocol**.
  - **Create a new protocol** now asks whether you want to start from scratch or
    use a template. The **Templates** tab has been removed.
  - Each template has an illustrated card. Select a card to read a description of
    the template and an example question before you decide to use it.
  - **Filter by feature** highlights the templates that have a particular feature,
    such as encrypted names or a family pedigree.
  - **Open an existing protocol** shows the list of your saved protocols, which
    was on the **Recent** tab. Beside each protocol is the pattern that is
    also at the top of its own page. To open a protocol file, click **Choose a file** on
    the same page. If you have no saved protocols, **Open an existing protocol**
    opens the file picker immediately. You can still drop a `.netcanvas` file
    anywhere on the page.
  - If you have saved protocols, the first page also has a card that opens the
    protocol that you edited most recently.
  - Each step has a page of its own, with its own address, such as `/new/template`
    for the templates. The arrow beside the title returns to the previous page,
    and you can also move between the pages with the Back and Forward buttons of
    your browser.
  - All the pages of Architect, including those of an open protocol, now have a
    background of graph paper with a fine grain.
  - The dates when a protocol was added and last edited now include the year if
    they are not in the current year.
  - The explanation of where your protocols are stored, and the button that clears
    all of them, are now below the list of your protocols.
  - The first page has a line drawing in pencil of a pair of compasses that draws a
    network. Around it, a pencil draws one small network after another. To stop it,
    click **Pause animation** at the bottom of the page. The pencil does not move if
    your device is set to reduce motion.
  - Every page of Architect, including those of an open protocol, now has the same
    header as the Network Canvas websites, across the whole width of the window. It
    contains links to the community forum, the documentation, the project updates,
    the Protocol Gallery and the other Network Canvas software. Each link opens in
    a new tab. The header also has the menus that change the language and the color
    theme of Architect. Click the Architect icon in the header to return to the
    start screen. In a protocol, the header scrolls away with the page.
  - The links to the pages of a protocol, such as **Resources** and **Codebook**,
    are now on the protocol's card, above the stages. When you open another page,
    the card turns into a bar at the top of the window. The bar also appears when
    you scroll the stages down past the card, and you can then click the name of the
    protocol in the bar to return to the card.
  - When you open a stage, its card grows into the stage editor, and it shrinks
    back into its place when you return to the stages. The pages change without
    this movement if your device is set to reduce motion, or if your browser does
    not support it.
  - If a stage has unsaved changes, Architect now also asks before you open another
    page of the protocol from the bar.
  - When you edit a stage, the name of the stage is now in line with its sections,
    and the picture of the stage type is above the list of the sections.
  - Screen readers can find the button for the actions of each protocol in the
    list.
  - The animated timeline, the **Looking for more?** card and the link to GitHub
    have been removed.

- 22a05bd: Architect can now add a language that is not in its list of languages, and change a language to one that is not in the list. Type the language's code into the search box of the language list in either dialog, such as `haw` for Hawaiian, `yue` for Cantonese or `fr-CA` for Canadian French, and the language is offered after the names that match. It is stored in its standard form (`ES-419` becomes `es-419`), and a code that names no language, or a language the protocol already has, is not offered. In `@codaco/fresco-ui`, `ComboboxField` accepts `optionFromSearch`, which offers an option made from the text typed into its search box, and `single`, which chooses one option instead of several. `@codaco/protocol-validation` exports `describableLocale`, which returns the standard form of a language code that a protocol can declare and that can be named, and `undefined` for any other text.
- 7d8e136: A schema 9 Ordinal Bin or Categorical Bin set to tap to place (`behaviours.interactionMode: 'select'`) can name the node being placed in its prompts. The prompt offers that node's label (`{node_label}`), attributes (`{node_<id>}`), node type and node number in the **Attribute** list in Architect, and the interview fills them in as the participant moves from node to node. Once every node is placed there is no node being placed, so these values show nothing. Conditional text whose cases depend on one of them has a **Not known** case for that point. A bin set to drag and drop still offers no node values, and neither does the label of a Categorical Bin's "other" bin, which is now stage text rather than a prompt.
- 8b35658: Ordinal and categorical bin stages can now be answered by tapping instead of
  dragging, which suits touch screens, switch access and participants who find
  dragging hard.

  **Protocols (`@codaco/protocol-validation`)**

  - Schema 9 bin stages accept `behaviours.interactionMode`, either `drag` (the
    default when it is left out) or `select`. Bin stages migrated from schema 8
    have no `behaviours`, so they keep drag and drop.

  **Interview runtime (`@codaco/interview`)**

  - In `select` mode one node in the drawer is shown as selected, and the
    participant taps the bin it goes in. The next unplaced node is then
    selected, until everyone has been placed. Tapping another node in the
    drawer, or one that is already in a bin, selects it instead, so it can go
    next or have its answer changed. Nothing can be dragged in this mode.
  - Screen readers announce who is being placed, and each bin is a button
    named after the person and the bin.
  - `node_binned` and `node_rebinned` analytics events carry the
    `interaction_mode`, and a `focal_node` event records each person shown.
    Both bins now work out whether a person is moving between bins from their
    stored answer, so a move made after coming back to the stage is recorded as
    `node_rebinned`, and an ordinal bin records `node_rebinned` at all.

  **Synthetic interviews (`@codaco/protocol-utilities`)**

  - `addStage` accepts `behaviours.interactionMode` for bin stages.

  **Architect**

  - Ordinal and categorical bin stages have a new **Placing nodes** section for
    choosing between drag and drop and tap to place.

- 8884dec: Ordinal and categorical bin stages can now require the participant to place
  every node before they move on. The setting is off by default, so existing
  stages behave as before.

  **Protocols (`@codaco/protocol-validation`)**

  - Schema 9 bin stages' `behaviours` object takes an optional
    `requireCompletePlacement`.
  - A bin stage with `requireCompletePlacement: true` shows an
    `unplacedNodesNotice`: the message the participant sees when they try to
    continue with a node still unplaced. Network Canvas supplies this text in
    English, German, Spanish, French, Italian, Dutch, Brazilian Portuguese and
    Simplified and Traditional Chinese, and a stage holds it only where its
    author reworded it, like the other supplied stage wording. With the setting
    off, a stage holds no notice.

  **Interview runtime (`@codaco/interview`)**

  - With the setting on, Next is refused on each prompt until every node is in
    a bin, and the stage's notice is shown. Going back is never blocked. The
    refusal is recorded as a `stage_validation_failed` event of kind
    `unplaced_nodes`.

  **Synthetic interviews (`@codaco/protocol-utilities`)**

  - `addStage` accepts `behaviours.requireCompletePlacement` for bin stages.

  **Architect**

  - The **Placing nodes** section of both bin stage editors has a **Require
    every node to be placed** switch. Turning it on shows the participant's notice,
    filled in with Network Canvas's text. The protocol summary prints the
    notice.

  **Interviewer and Fresco**

  - Interviews follow the setting on stages that use it.

- 716e3d7: A Categorical Bin prompt can now show at most 10 bins, which is as many as the
  interview screen can lay out. The follow-up "other" bin counts towards the 10
  when it is turned on.

  **Protocols (`@codaco/protocol-validation`)**

  - Schema 9 rejects a Categorical Bin prompt whose attribute has more values
    than fit, counting the "other" bin when `otherVariable` is set. The limit is
    exported as `CATEGORICAL_BIN_MAX_BINS`.
  - An older protocol that goes over the limit can no longer be upgraded to
    schema 9. Remove values in Architect 8 first, then open it again.

  **Architect**

  - The Categorical Bin prompt editor shows an error once a prompt would draw
    more than 10 bins, and refuses to save it until values are removed. This
    replaces the earlier warning at eight bins.
  - When a list of attribute values has an error, the red outline around each
    value now follows its rounded corners instead of being cut off at them.

- dfcee00: Node types, edge types and attributes have only a name again. Architect no
  longer asks for a separate label when you create or edit one, because
  participants never see either. Where a stage does show an edge type to
  participants, the stage gives it its own translatable label: in a Narrative
  preset's legend, and in a Network Composer stage's toolbar.
- 19be67e: In schema 9, a protocol can use contextual attributes: values that Network Canvas supplies, which you do not define. They are **Node type**, **Node number**, **Existing order**, **Interview ID**, **Protocol name**, **Interview language** and **Today’s date**. A contextual attribute has a type and no parameters, it is not in the codebook, and no answer can be recorded in it.

  - **In text.** Strings can show the contextual attributes of the interview and, where they refer to a node, its node type and node number. Conditional text can have a case for each node type.
  - **In rules.** Skip logic can test the contextual attributes of the interview. For example, a stage can be shown only when the interview is in Spanish. The filter of a stage or of a Narrative preset can test **Node number**, and the filter of a side panel that shows people already in the interview can test all of these. The rules of conditional text can also test **Node type**.
  - **In sort rules.** Nodes can be sorted by **Node type**, **Existing order** and **Node number**, and the cards of a roster by **Existing order**.
  - **In dynamic attributes and Labels.** These can use **Interview ID**, **Protocol name** and **Today’s date**, and those of a node type can use **Node number**. They cannot use **Interview language**, because it can change during the interview and is not saved with it.

  In Architect's lists, contextual attributes come after the ordinary and dynamic attributes of the node or of the interview, and their pills have a small frame around a dot. A contextual attribute that cannot be used in a place is dimmed, and choosing it shows the reason. In built-in wording, the values that belong to that wording are listed first, under **This wording**, and the name of the stage's node type is now called **Stage’s node type**.

  - `@codaco/protocol-validation`: `CONTEXTUAL_ATTRIBUTES` lists the contextual attributes. Text names them as `interviewId`, `protocolName`, `interviewLanguage`, `today`, `<role>_type` and `<role>_number`. A rule about one is `{ id, type: 'contextual', options: { attribute, operator, value } }`, where `attribute` is that name. `contextualRuleRefusal`, `contextualSortRefusal` and `definitionContextualRefusal` say why one cannot be used in a place.
  - `@codaco/network-query`: `contextualAttributeReading` gives the value of a contextual attribute.
  - `@codaco/interview`: skip logic, filters, sorting and text read the interview's ID, the name of the protocol and the language of the interview. The host does not need to pass anything new to `Shell`.
  - `@codaco/network-exporters`: dynamic attributes and Labels in an export can use the interview ID and the protocol name.
  - `@codaco/protocol-utilities`: `generateNetwork` accepts `interviewId` and `protocolName`, and `SyntheticInterview` accepts rules and sort rules about contextual attributes.

- 80decb0: A node type can now be drawn with your own shapes. In Architect, choose "Add custom shape" in a node type's Shape field to import an SVG file or choose an SVG image that is already among the protocol's resources, then give the shape a name. The new shape becomes the type's default shape, and it can also be mapped to the values of an attribute, as with the built-in shapes. Each shape is saved as a resource of the protocol. Use "Edit custom shapes" to rename or delete a type's shapes. When you save the node type, the image of a deleted shape is also deleted from the protocol's resources, unless another part of the protocol uses it.

  An SVG keeps its own colours, or follows the interview theme by using theme colour variables such as `var(--node-color)` (the node type's colour), `var(--text)` or `var(--primary)`. A rectangle with the id `label-area` says where the node's label is drawn, and its fill sets the label's colour. A rectangle with the id `label-plate` behind it grows downwards when a long label needs more lines. Selected, highlighted and linking states are shown on a rounded rectangle around the shape. Architect checks a file when it is added: one that cannot be used as a shape is refused with the reason, and scripts, embedded images, styles, filters and links are removed, with a notice saying what was left out.

- 8d6c0af: Every node type now has a Label, which decides the text shown on each of its nodes, and a line of text can show different words in different cases.

  **The Label.** Every node type has a **Label**, which is a translatable string of one line. It is written when the node type is created, and a migrated protocol gets one for each node type. It can be edited, but it cannot be deleted. A new node type's Label shows the answer to the first of the node's text attributes whose name contains "name" and that has an answer (an attribute called just "name" is tried first), or else one whose name contains "label", or otherwise "Node" followed by the node's number, such as "Node 3". It names no attribute, so it never needs updating as attributes are created, renamed or deleted. It is written in each of the protocol's languages that Network Canvas has wording for, using the conditional text and functions that any Label can use, and it is stored in the node type like any other Label. When a language is added to the protocol, each node type's label is given Network Canvas's wording in that language.

  In Architect, the Label is shown first among the rows of a node type on the Codebook page, and in the node type editor. Its editor is the same one-line editor as other text: words, emoji, bold and italic text, the node's attributes and dynamic attributes, functions, and conditional text. Because the Label is wording and not data, rules, functions and dynamic attributes cannot use it. Selecting a label pill in the text of a stage opens the same editor, which says that the change applies to every node of the type; on a Per Alter Edge Form, it first asks which node type's Label to edit. The **Dynamic label** switch, the **Default label** pill and the setting for the label of a roster entry that has no name are removed.

  The interview shows the label wherever it shows a node: on the node, in lists of nodes, in the suggestions of a search, in announcements made for screen readers, on the cards of a roster before an item is added, and wherever a translatable string shows the node's label. A node whose label comes out blank shows no label, and the "Unnamed" wording is removed. Some nodes may be labelled differently from before, because the interview no longer falls back to the first text attribute that has an answer, or to an undeclared column of a data file.

  **The Attribute list.** The list has a group for each entity that the text refers to (**Node**, **First node**, **Second node**, **Focal node**, **Edge** and **Ego**), each with its attributes, followed by its dynamic attributes and the functions that apply to it. The label of a node is listed first in its group. On an edge form, **First node** and **Second node** offer their labels, the contextual attributes **Node type** and **Node number**, and the functions **Number of edges** and **Find attribute**. The **Interview** group lists the attributes of the interview (its dynamic attributes, and then the interview ID, the protocol name, the interview language and today’s date). Its functions, such as **Number of nodes**, apply to the whole interview.

  **Conditional text.** **Conditional text** in the **Insert** menu of any text field shows different words in different cases within a line of text or a paragraph. It wraps the selected words, or the whole line, and its settings open under the line. **Cases depend on** offers **Rules**, **An answer** and **A number**, and each case has a field of one line for its words. A case should contain the whole sentence where it can, such as, in a Family Pedigree's person form, "Are you living or deceased?" for the participant and "Is this person living or deceased?" for anyone else. The rules are the same in every language, but the text in each language has its own cases, so a translation can add or remove cases where its grammar needs them. A translation starts from the cases of the text in the default language, with each case waiting for its translation, and a case that the default language later gains is marked as not translated yet. The translation table shows conditional text in its cells, and has a row for the Label of each node type.

  **Columns of a data file.** A Name Generator for Roster Data stage, and a side panel that adds nodes from a data file, have a **Data file columns** table, which maps each column of the file to an attribute of the stage's node type. When a file is chosen, each column whose heading is the name of an attribute is mapped to it at once. For each remaining column, you choose an attribute that can store the column's values, or create one and choose its type. You can also leave the column unmapped. A column in which every value is `true` or `false` (capital and lower-case letters count as the same) or is empty can also be mapped to one option of a categorical attribute, listed below the attribute as the attribute's name followed by the option's label, such as "Category › Friend". Several such columns can be mapped to the options of one attribute, and the answer stored on each node contains every option whose column has the value `true` for that node. When a file is chosen, a column of this kind is mapped to an option at once if its heading is the name of a categorical attribute followed by `_` and the value of one of the attribute's options, such as `Category_friend`. This is how Network Canvas writes a categorical attribute to an exported CSV file. Columns that are not mapped are not stored on the nodes, so no node carries an attribute that the codebook does not declare. The **Card display properties**, **Sort behavior** and **Search behavior** settings offer only the attributes that columns are mapped to, and a roster sorts a number column as numbers.

  **Exports.** For a schema 9 protocol, GraphML labels each node with its label in the protocol's default language, or "Encrypted" where the label shows an encrypted answer. A Label that shows **Today's date** shows the date of the interview in UTC, not the date of the export, so every computer that runs the export writes the same date. Where the old rules chose the first text attribute, the node type's name or the node's ID, the label in GraphML changes. Nodes of a schema 8 protocol, which has no labels, are labelled as before.

  **Migrating from schema 8** gives every node type the label that a new node type starts with, in English, and maps the columns of each roster's data file and of each side panel's data file to attributes. A column whose heading is the name or ID of an attribute is mapped to it. A column whose heading is the name or ID of a layout variable of the node type is not mapped, and neither is a column in a CSV file whose heading is that name or ID followed by `_x` or `_y`. The values in these columns are stored as the positions of the nodes in the layout that replaces the variable. In a CSV file, a column is mapped to an option of a categorical attribute if its heading is the attribute's name or ID followed by `_` and the option's value, such as `Category_friend`, because schema 8 read these columns as the options of the attribute. This is not done if the file also has a column for the attribute itself. An attribute is created for each remaining column, named after its heading, as a number if every value that is not empty is a number, as a date if every such value is a full date or every such value is a month, and as text otherwise, including when every value is empty. Columns with the same heading in several data files for one node type are mapped to one new attribute, whose type is chosen from the values in all of these columns. A heading is compared with the names that the attributes had in schema 8, so a heading still matches an attribute whose name the migration changes. The migration notes say so. Architect reads the data files for this when it migrates a protocol, and the validation command-line tool reads them from a `.netcanvas` file. A protocol cannot be migrated if a data file that a stage or side panel uses is not included in the protocol or cannot be read as a CSV file or a JSON network file, if two columns of one data file give the same position, or the same coordinate of a position, in one layout variable, or if the data files of a node type refer to two different layout variables by the same name, because that name is the ID of one layout variable and the name of the other. Architect then names the file, and the stage or the columns, so that the researcher can change the file in the version of Architect that was used to make the protocol.

  - `@codaco/protocol-validation`: a node type has a required `label`, which is a localized string of one line (`LabelSchema`). A node type has the `conditions` and `functions` that its Label uses. Text names a use of a function as `function_<id>` (`FunctionUseSchema`, `FunctionsSchema`, `FUNCTION_KINDS`), and the contextual attributes of the interview as `interviewId`, `protocolName`, `interviewLanguage` and `today`. A `select` or `plural` inside one line is conditional text (`readConditionalText`). A node's label is read through `nodeLabelText`. `withDefaultNodeLabel` gives a node type the label that a new node type starts with, in the wording given for each language (`defaultNodeLabelWording`, or `englishNodeLabelWording`), with the conditions and functions that it reads, and `nodeLabelAfterLanguageChange` adds Network Canvas's wording of that label in a language that is added to the protocol. A roster stage has a required `columnMapping`, and so does a side panel whose data source is a file (`ColumnMappingSchema`, `findColumnMappingProblems`). An entry may have an `option`, which maps its column to one option of a categorical attribute. `dataFileOptionColumnsAnswer` combines the columns that are mapped to the options of one attribute into one answer, and `columnCanBeStoredIn` takes the option. `readDataFileColumns` reads the columns of a data file with the type inferred from their values. `optionColumnTarget` gives the option of an attribute that a heading such as `Category_friend` names, and `headingNamesVariable` says whether a heading is the name or the id of an attribute. `collectMigrationResources` gives the 8→9 migration its `suppliedAssetIds` and `dataFileColumns` dependencies: the ids of the resources whose files the host has, and the columns of each data file that a stage reads, or why a file is missing or cannot be read. The migration refuses a protocol with a `MigrationResourceError` when the protocol does not include a file that it names, such as an image or a data file (a stage uses a file that is not among the protocol's resources, or the resources list a file that the host does not have), when a data file cannot be read, or when the layout columns of a data file cannot be read as schema 8 read them. `getProtocolFileErrorKind` gives its kinds as `resourceMissing`, `dataFileUnreadable`, `layoutColumnsShareName` and `layoutColumnsGiveSamePosition`. `dataFileAssetIds` lists the data files that a protocol's stages read, and `dataFilePosition` reads a position from a data file. `withoutUnusedTextDefinitions` removes the conditions and functions that nothing uses. Removed: stage `dynamicAttributes`, `dynamicLabel`, `NodeLabelSchema`, `nodeLabelValueContext`, `findNodeLabelProblems`, the `node_isParticipant` and `dynamic_<id>` names, and `UNNAMED_LABEL_ARGUMENTS`.
  - `@codaco/network-query` evaluates a node's label (`evaluateNodeLabel`, `labelPlan`), and text with its values, including the results of functions (`resolveTextParts`). `evaluateNodeLabel` takes today's date (`today`) as a calendar date such as `2025-01-02`, which is shown as that day in every time zone.
  - `@codaco/interview`: **Breaking:** `getNodeLabelAttribute` is no longer exported, because every node is labelled by its type's label. The host contract's `parseExternalNetworkAsset` takes the stage's `columnMapping`, and stores only mapped columns. The `interview.runtime.unnamed` wording and the roster's unnamed-entry wording are removed, and `interview.runtime.defaultNodeLabel`, the wording of the label that a new node type starts with, is added. Authoring tools copy it into each new node type.
  - `@codaco/network-exporters`: **Breaking:** `ProtocolExportInput` is a union. A protocol of the current schema requires `localization`, with which GraphML chooses the language of each node's label. A schema 8 protocol is passed with `schemaVersion: 8` and needs none of it. The rules that chose a label from the node's attributes now apply only to node types without a label, which only a schema 8 codebook has.
  - `@codaco/protocol-utilities`: `SyntheticInterview` gives every node type the label that a new node type starts with, in English in the protocol's default language, and takes `columnMapping` for roster stages and panels and function rules in conditions. A node type's `setLabel` gives it its own label, with the conditions and functions that the label reads, and `setDefaultLabel` restores the label that it started with; a stage takes `conditions` and `functions`. It no longer takes stage `dynamicAttributes`. Synthetic data gives realistic names to the attributes that a node type's label reads.
  - `@codaco/fresco-ui`: the rich text editor's `insertVersions` command puts in a set of versions, and with `wrapSelection` it wraps the selected words, or the line, into the first version. `canInsertVersions` says whether one can go at the caret. With `versions: { onActivate }`, a set of versions is drawn as a pill that lists its versions and opens the host's settings, and `RichTextVersionField` is the one-line editor of a version.

- 9c1aeff: In Architect, text for participants can show values that are filled in during
  the interview: for example the participant's name, a person's answer, the two
  people that a census asks about, or today's date. In each text field that accepts values, **Attribute** in the **Insert** menu opens a searchable list of only the values available in that field. Typing `{` opens the same list. In the editor, a value
  shows as a pill, and a value that is missing during the interview shows
  nothing. Inserting, removing and editing values can be undone and redone like
  any other edit, and a value's pill can be dragged to another place in the
  text. A Boolean value shows as words only once both of its answers have
  labels, so until then the list shows it greyed out with a hint to add them
  (for a Toggle, which has no labels, the hint suggests conditional text that shows
  different wording for each answer instead). Values show as pills in the stage editors, the translation
  table and the protocol summary. The text refers to each attribute, option
  and set of rules by its id, so a pill shows the attribute's current name,
  and renaming an attribute or relabelling an option leaves the text as it is. Showing a value is optional in every
  language: a translation may leave out a value the default-language text
  shows. An attribute that a piped value shows cannot be deleted
  from the codebook, including while the stage that shows it is still unsaved.
  A problem with piped text names each value as the researcher knows it, by
  the attribute's name, and never by its id. A protocol whose text refers to an
  attribute that is no longer in the codebook is refused with "This wording refers
  to an attribute that no longer exists.", and one whose text has a case for
  a deleted option with, for example, "This wording chooses between cases by the
  "Pets" attribute of the ego, but one of its cases is for an option
  that no longer exists." A protocol whose formatted text has a value
  inside a link address is refused too. When a stage
  is not saved because of its piped text, the first field with a problem takes
  focus.

  - `@codaco/fresco-ui`'s rich text editor accepts insert tools from its host
    (`insertTools`, which are given the editor's commands, which put values,
    versions and blocks into the text; typing `{` opens the host's list of
    values), inline value pills, and a versions element
    for text with one version per case. The
    versions element shows as a pill that shows its versions. Clicking it, or
    pressing Enter or Space while it is selected, asks the host to open its
    settings (`versions: { onActivate }`), where each version is written in a
    `RichTextVersionField`. A version's edits belong to the field's undo
    history, undone and redone from the version or the line around it, and a
    value chosen from the
    host's list hands the caret back to the text (`returnFocus`). The editor keeps its history when a host
    passes the same placeholders in another order.
  - `@codaco/protocol-validation` exports `messageStructure` and
    `printMessageStructure`, which turn an ICU message into the tree of
    versions the editor shows and back, and `pluralValueExamples`, the plural
    categories a number answer can reach in a language, fractions included.
    It also exports `collectLocalizedStringsFromSchema`, which finds the
    localized strings of any value against the schema given, such as one
    stage against `stageSchema`.

- 7002c7c: During the interview, the dynamic values that a stage's text names are shown. A prompt, form question, Information screen or finish screen shows the case that applies, with each value written in the interview's language: dates in full, numbers and lists as the language writes them, and a categorical or Boolean value as its option's label. Values are read live, so a form question changes as the participant answers an earlier question on the same form (on a Family Pedigree form, also the name, gender identity and sex questions above it), and a correction made earlier shows at once. A form adding a person on a Name Generator prompt already has the attributes the prompt gives them.

  - Each filled-in value is tinted with the primary colour, so participants can tell it was filled in for them. Screen readers read it as part of the sentence. The value is isolated for bidirectional text.
  - In development, the interview warns once in the console about each message that uses a name that refers to nothing, which it reads as missing. The warning gives the name, never a value.
  - An answer stored as `"1"` is shown with the label of the option whose value is `1`, as the schema compares option values.
  - A value is only ever text. Markdown, HTML or message syntax in a participant's answer is shown as typed. It never becomes formatting, a link or an image, and it is never sent to analytics or written to the console.
  - A Dyad or Tie Strength Census prompt can show the two nodes that it asks about, a one-to-many census prompt its focal node, and a Geospatial prompt the node being placed. The question that a Categorical Bin asks about a node put in its "other" bin can show that node.
  - Each of those nodes, a form's node and the two nodes that an edge form's edge joins can be shown by the label that the interview draws on them, which on a form follows the answers as they are given. On a Family Pedigree form, that is the Label of the node type, as the pedigree shows it. For a person who has no name, the Label reads "You" (for the participant) or a description of how they are related to the participant, in the stage's wording, as the stage will save it.
  - A Geospatial or one-to-many census stage reached with nobody to ask about, such as a preview of it, shows no prompt, as a Dyad or Tie Strength Census with no pairs already did, instead of a question naming nobody.
  - `@codaco/fresco-ui`'s `RenderMarkdown` exports its default label elements (`ALLOWED_MARKDOWN_LABEL_TAGS`) so that a caller can extend them. It also exports `getMarkdownAttributeValues`, which lists the attribute values (link destinations and titles, image sources and text) that a piece of markdown produces.
  - `ProtocolField` takes a `label` to show in place of the field's authored label, as it already took a `hint`. Architect's form field preview uses it to show a question that contains values.

- c8dfb28: Encrypted attributes are no longer an experimental feature. The Anonymisation
  interface, which asks a participant for a passphrase and encrypts the
  attributes you choose so that researchers can't read them, is now always
  available when you add a stage in Architect. It no longer has to be switched
  on for each protocol from Architect's Experimental features page.

  In interviews, an attribute marked as encrypted is now always encrypted.
  Migrating a protocol to schema 9 keeps each attribute working as it did: if a
  protocol marked attributes as encrypted but had the experimental feature
  switched off, the migration unmarks them, so they go on being collected
  without encryption.

  Encrypted answers are now protected in a new way:

  - Each interview has one encryption key, made from the participant's
    passphrase with PBKDF2-SHA256 (600,000 iterations, with a salt derived from
    the interview's id) and used with AES-256-GCM. The key is made once when the
    passphrase is chosen and once each time it is entered again, and is only
    ever held in memory: it is never saved, synced or exported. Nothing else
    about the key is stored either: no salt, and no value for checking a
    passphrase against.
  - A passphrase entered again is accepted only if its key decrypts an answer
    the interview has already encrypted, so a mistyped passphrase is turned
    away at once instead of failing later. Until an answer has been encrypted,
    there is nothing a passphrase could be wrong about, and the passphrase
    entered becomes the interview's.
  - Each answer is bound to the person and the question it belongs to, so an
    encrypted answer copied anywhere else can't be read, and it is padded so
    that its length reveals less about it.
  - A participant now confirms the passphrase when choosing it. Entering it
    again only checks it. A minimum length set on the Anonymisation stage
    applies even if it is shorter than 8. Without one, the passphrase must be
    at least 8 characters long, or as long as the stage's maximum when that is
    shorter. Architect shows the minimum that applies where you set the lengths.
  - The passphrase stage now says whether the passphrase was set, accepted, or
    had already been entered. Password managers are asked not to fill in or
    save it, and when a passphrase is turned away the cursor goes back to the
    field so it can be typed again.
  - While a passphrase is being checked, the interview says so and the button
    can't be pressed twice.
  - The passphrase prompt now says that a forgotten passphrase can't be
    recovered, instead of suggesting someone can help.
  - The passphrase prompt now also appears when the navigation runs along the
    bottom of the screen, and a notice that answers are protected brings it
    up. Password managers are asked to stay out of it too, and it can't be
    closed while it checks a passphrase. It starts empty each time it opens,
    even when it is opened again as it closes.
  - Before the passphrase is entered, every form still opens, including the
    forms for editing a person in a name generator, the Network Composer and a
    family pedigree. Each protected answer is shown as a disabled password
    field: it shows dots when the question has been answered, and is empty when
    it has not. The participant can change the other answers, and saving the
    form never changes or clears a protected answer. A form shown over the
    screen offers the passphrase itself while it shows a protected answer.
    Adding a person still waits for the passphrase.
  - Next and Back still work on a form that shows protected answers, and a
    screen on which every question is protected can be passed. When a
    question's rule compares its answer with a protected answer, the answer is
    shown as not valid until the passphrase is entered, unless the question is
    left empty. The other questions on the same form are checked as usual.
  - The passphrase prompt explains how to keep a passphrase safe only while a
    new one is being chosen. When a passphrase chosen earlier is entered, it
    says that some answers are protected by it.
  - Back can't be pressed at the start of the interview, even after moving
    forwards and back again within the first stage.
  - An answer that can't be read is shown as "Answer unavailable" rather than
    asking for the passphrase again. Saving a form keeps such an answer instead
    of clearing it, and the participant can replace it with a new one.
  - Whether an answer is read as encrypted follows how it was saved, not the
    protocol's current setting.
  - A validation rule that compares an answer with protected ones, such as
    "must be different from" or "must be unique", uses the decrypted answers.
    While the passphrase hasn't been entered, the check asks for it instead of
    passing or comparing with encrypted text. When that keeps the answers in a
    form, or in the Network Composer's side panel, from being saved, the
    warning before discarding them says to enter the passphrase rather than
    that they are invalid. A check that waits for the answers to be decrypted
    compares with them as they are once it is done, so someone added or
    changed meanwhile, such as a person put back by an undo, is compared too.
  - A form shown over the screen, such as the add-a-person form, the "Other"
    question of a categorical bin, or a family pedigree's person forms, now
    offers the passphrase itself when one of its rules needs it, because the
    prompt in the navigation can't be reached while the form is open. A rule
    asks for the passphrase only when it reads a protected answer: a new
    person's form no longer asks for it to check the new person's own answers,
    which aren't saved yet.
  - A protected name is shown decrypted in a person's label and in the "Other"
    prompt of a categorical bin. While it is still being decrypted, the label
    shows the lock, as it does before the passphrase is entered.
  - A list sorted by a protected answer, such as a name, is sorted by the
    decrypted answers once the passphrase has been entered. Until then, and
    when an answer can't be read, the list ignores that sort rule and keeps the
    order its other rules give it, so the order never hints at what the answers
    say. A one-to-many dyad census, which shows people one at a time, keeps the
    order each prompt began with until the stage is left, so entering the
    passphrase part-way never skips or repeats anyone. When the passphrase has
    already been entered, it waits for the decrypted answers before showing
    anyone.
  - Typing a letter to move through a list of people finds them by their
    decrypted names once the passphrase has been entered. Until then, typing
    never finds anyone by a protected name. A name that can't be read is found
    by "Answer unavailable", and a person without a name by the name of their
    type, as each is shown.
  - The add-a-person form can't be closed or submitted twice while it saves.
    A family pedigree is saved all at once or not at all, and a relationship
    that can't be saved is reported rather than skipped. Choosing to keep
    editing while it is being saved saves none of it, so finalizing it again
    saves each relative once.
  - Going back from the first person or relationship in a form now saves the
    answers, or asks before discarding answers that can't be saved, as going
    back from any other person does. Leaving a Network Composer stage saves a
    change in its side panel that hadn't been saved yet, and asks before
    discarding one that is invalid or couldn't be saved. Closing the side panel,
    tapping another person, relationship or the background, choosing another
    tool or selecting with the lasso now does the same, so a change made just
    before is no longer lost, and keeping a change keeps the panel open on it.
    Deleting the person or relationship discards its change without asking, and
    closing the panel after an undo keeps the answer the undo put back.
  - Leaving a stage, moving to the next or previous question on a stage (or to
    the next person on the map), finishing or closing the interview waits for
    answers still being encrypted, so they are kept and the next stage is
    chosen with them. When one of them can't be saved, the participant stays
    where they are and the interview isn't finished or closed, so they see why
    and can try again. The confirmations to finish and to close the interview
    stay open while they wait, and cancelling either one keeps the interview
    open.
  - A name entered in the quick-add field of a name generator or the Network
    Composer counts as being saved from the moment Enter is pressed, while it is
    still being checked, so leaving the stage waits for it too. The field stays
    open, with the name in it, until the person is added or the name is refused,
    so a refusal is shown where the name was entered.
  - An area picked on the map is highlighted once it is saved, so a pick that
    couldn't be saved, such as a protected location picked before the
    passphrase was entered, no longer looks chosen. The map highlights only the
    location saved for the person shown, even when moving on while it is still
    loading.
  - Answers changed one after another in the Network Composer's side panel, and
    locations picked one after another on the map, are saved in the order they
    were made, so an earlier answer that takes longer to encrypt can't be saved
    last and replace a later one.
  - The summary of the family that a family pedigree saves alongside the
    interview names a relative whose name is protected by their relationship
    alone, so a protected name never reaches it, even inside another
    relative's label, such as "Rosa's Parent".

  Skip logic and filters are checked without the participant's passphrase, so a
  rule that compared the answers to an encrypted attribute only ever compared
  its encrypted text. A rule that only checks whether an encrypted attribute is
  answered still works. When you build skip logic, a stage filter or a panel
  filter, Architect offers an encrypted attribute only with "exists" and "does
  not exist". A stored rule that compares one is marked, and
  can't be saved until it is changed. Architect won't let you encrypt an
  attribute while one of these rules compares its answers. Migrating a protocol
  to schema 9 removes the comparing rules from skip logic, stage filters and
  the filters of panels that list people already in the interview's network,
  and keeps the other rules and the way in which they are combined. In a panel
  that lists people from an external data file, it removes every rule about an
  encrypted attribute, including rules that check whether it is answered,
  because no column of the file can be stored in an encrypted attribute. A
  filter left with no rules is removed, so it no longer limits whom its stage or
  panel shows. Skip logic left with no rules is removed, so its stage is always
  shown, and a stage shown only when a removed rule matched may never have
  appeared before.

  The `@codaco/interview` package can't read answers that the experimental
  feature encrypted in schema 8, and a forgotten passphrase still can't be
  recovered. An interview with such answers still opens, syncs and exports in
  it: its old encrypted answers show as "Answer unavailable" and export as
  `ENCRYPTED`, and if the participant continues, they choose a new passphrase
  that protects the answers they give from then on. Fresco and Interviewer run
  schema 8 protocols and their interviews as schema 8, where these answers can
  still be read with the right passphrase.

  In a one-to-many dyad census that takes people out of the list once they have
  been considered, going back to an earlier prompt now resumes on the last
  person that prompt showed, rather than on one it never shows on the way
  forward.

  For hosts of `@codaco/interview`: `ProtocolPayload.experiments` no longer has
  `encryptedVariables`, because an attribute marked as encrypted is always
  encrypted. The interview's key is derived from the passphrase and the
  session's `id`, so a host must keep a session's id unchanged for as long as it
  stores the session: under another id, its encrypted answers can no longer be
  read. Encrypted values' metadata is now `{ iv }`, and schema 8's
  `{ iv, salt }` is still accepted. Redux DevTools and
  the interview's action logger now connect only when the host passes
  `flags.isDevelopment`, and both show encrypted answers redacted.

- 2729855: The Family Pedigree is redesigned, and schema 9 carries the new stage. Schema 8
  keeps the Family Pedigree stage that has already been released, unchanged.

  **In the interview**, participants build their family on a pan-and-zoom canvas.
  Selecting a person opens a side panel for their details. Hovering a person, or
  focusing them from the keyboard, offers to add a parent, partner, sibling or
  child. Each person is shown with the Label of their node type. The participant
  is never asked their name, and is named "You" if they have no name. People whom the participant
  leaves unnamed are named with a kinship word in the stage's wording: gendered (mother, brother), gamete-based (egg parent, sperm parent),
  or the participant's own choice. When gender identity is asked, those words
  follow each person's gender identity; otherwise they follow sex assigned at
  birth. Gender identity may be left unanswered, because a participant may not
  know a relative's gender identity; an unanswered biological parent is then
  named from their sex assigned at birth.

  - Names the participant types follow the name attribute's validation in the
    codebook. Encrypted name attributes work, using the usual passphrase prompt.
  - When the participant leaves the stage, each unnamed person is given a
    distinct description as their name, so later stages can tell people apart, for
    example "Sister (partner of Tom)". The stage records who has a generated
    name in its stage metadata as a fingerprint, not as text. On a return visit
    these names follow the family as it changes, and a name typed on a later
    stage is kept. The `@codaco/shared-consts` stage metadata schema accepts this
    `generatedLabels` record and no longer requires a `framing`.
  - The stage draws only the participant's family: the participant and everyone
    connected to them through the stage's relationships. People of the same
    type added by other stages are never drawn, labelled, counted towards
    completeness or offered to nomination prompts. Removing someone also
    removes anyone connected to the participant only through them, after
    naming those people. A connection that is someone's only link to the family
    can't be removed.
  - Completeness settings can require, or recommend, that a minimum part of the
    family is recorded, along with every required detail about each person,
    before the participant continues. From the parents, siblings and children
    scope upwards, each of the participant's biological children needs their
    other biological parent; an unnamed parent counts, and that parent's own
    family is not required.
  - Which gamete each genetic parent gave is never asked. One shared rule
    derives it from sex assigned at birth (by elimination where one parent is
    neither female nor male), and the kinship words and the genetics engine
    both read it.
  - No addition gives anyone more than two genetic parents, or two of one sex
    assigned at birth: a placeholder parent is biological only while a genetic
    place is open, and "also parent of" links carry the anchor link's kind and
    carrier. Full siblings need the same parents.
  - A stage can record each person's relationship to the participant (parent,
    half sibling, cousin and so on) so later stages can filter on it. It is
    worked out from the family drawn every time the participant leaves the
    stage, given to everyone connected to the participant but never the
    participant, and cleared from anyone no longer connected.
  - The stage is not left forwards until the participant has chosen its
    wording, when the stage lets them choose.
  - The panel for someone new asks its questions a group at a time: who the
    person is, how they are related, then the study's own questions. It opens
    with the cursor in the name field. A question answered with a single
    choice brings the next unanswered one in its group into view, and
    answering a group's last required question moves on to the next group.
    A group whose remaining questions are optional can be skipped, and Back
    returns to the group before with its answers kept. Moving on slides the
    group out to the left and the next in from the right, and Back the other
    way round, unless the device asks for reduced motion. Changing someone
    already in the family still shows all their details at once.
  - Nomination prompts ask the participant to select the relatives a question
    applies to, and can leave out people recorded with one sex assigned at
    birth.
  - The layout keeps couples side by side when partnerships form chains,
    draws every child below each of its parents (including when a parent is
    one of the child's own descendants), and joins a step-parent to a child
    with a dashed line. Children adopted into a family share one solid sibship
    line with their parents' other children, whether or not the parents are
    recorded as partners, and only the line up to each adopted child is dashed.

  **The Narrative Pedigree** reads the redesigned Family Pedigree. It draws the
  same family on the same canvas, labels people as the Family Pedigree does,
  and can be operated from the keyboard: arrow keys move between people, Enter
  or Space focuses on someone, and + and − zoom. Its toolbar offers the
  conditions in a menu, each beside its colour, with a first choice that shows
  all conditions, and a key to the symbols appears once a condition is chosen. Sex-linked inheritance reads sex
  assigned at birth. An intersex person is treated as uncertain, and a parent
  whose sex isn't known is placed by the gamete their co-parent's sex implies.
  Arrow keys no longer start a drag of either pedigree's canvas.

  **The schema 9 Family Pedigree stage** names its people by its `subject` and
  has:

  - `prompt`, the translatable task instructions.
  - `nodeConfiguration`: `nameAttribute` (text), `sexAssignedAtBirthAttribute`
    (categorical, with the fixed `PEDIGREE_SEX_ASSIGNED_AT_BIRTH` options),
    `egoAttribute` (boolean), and optionally `genderIdentity`
    (`{ attribute, terms }`). Its `terms` give the kinship words
    (`PEDIGREE_GENDER_WORDS`) that each gender identity option takes. The
    options of a gender identity attribute that a pedigree binds can be edited
    only from that stage, though any stage may still record answers to it, and
    only one stage may manage them: two stages binding the same gender identity
    attribute are refused. `relationshipToParticipantAttribute` (optional) is a
    categorical attribute with the fixed `PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT`
    values, which only the pedigree may write.
  - `edgeConfiguration`: the family edge type, with `kindAttribute`
    (categorical, with the fixed `PEDIGREE_RELATIONSHIP_KINDS` options), and
    `gestationalCarrierAttribute` and `currentPartnerAttribute` (both boolean).
  - `framing` (optional): `gendered`, `gamete` or `participantPreference`.
  - `completeness` (optional): `scope`, `enforcement`, and the categorical
    `relativesNotRecordedAttribute` with the fixed
    `PEDIGREE_RELATIVES_NOT_RECORDED` options.
  - `form` (optional): extra person fields, asked after the interface's own.
  - `nominationPrompts` (optional): each has a translatable `text`, a boolean
    `attribute`, and optionally `onlyForSexAssignedAtBirth`. The id `pedigree` is
    reserved.

  The labels of the fixed option sets are translatable, and fixed options are
  validated by their values only. A Narrative Pedigree disease names its
  boolean person attribute as `attribute` (it was `variable`).
  `NarrativeDiseaseEntry` in `@codaco/protocol-utilities` takes `attribute`, and
  `SyntheticInterview` writes Family Pedigree stages in the new shape.

  **The v8 to v9 migration** converts a schema 8 Family Pedigree. The old
  attributes map to their new places, `censusPrompt` becomes `prompt`, and the
  framing carries over. Every converted stage gets a `completeness` setting,
  since schema 8 always required both of the participant's parents: the
  parents scope, required, or the grandparents scope at the `requireGrandparents`
  boundary's enforcement. A recommended grandparents boundary therefore makes
  the parents a recommendation too, and the migration notes say so. Each
  person type a converted stage uses gets a new `relativesNotRecorded`
  attribute, whose name ends in a number when the type already uses that name.
  An `introScreen` becomes an Information stage titled "Introduction", the
  heading schema 8 showed above it, inserted just before the pedigree. That
  stage takes the pedigree's skip logic, and skips that jumped to the pedigree
  now jump to it. Where a host migrates the interviews recorded against a
  migrated protocol, each stage's metadata and the resume
  position follow their stage, so an interview in progress resumes where its
  participant left it. Interviewer never migrates protocols or interviews:
  schema 8 ones stay in Interviewer 8. A schema 8 pedigree's stage metadata becomes the new shape,
  keeping the participant's framing and "no children" answer, and writing to the network any people and
  relationships that were only held in it. Parent relationships lose the
  `isActive` flag schema 8 wrote on them, which schema 9 reads as "current
  partner", and carry the gestational carrier flag as true or false, as the
  redesigned stage writes them. A person with no sex at birth recorded who gave
  an egg or a sperm, by schema 8's gamete role, is recorded as female or male.
  `requireChildrenContributors`, `relationshipVariable` and
  `gameteRoleVariable` are dropped; their attributes stay in the codebook. The
  old relationship attribute held English text, so a converted stage records no
  relationship to the participant until a categorical attribute is chosen for
  it. Node
  form fields collecting the name or sex at birth attribute are left out, since
  the stage asks both itself. A pedigree whose answers share an attribute (two
  nomination prompts, a nomination prompt and a node form field, or the name
  and another answer) is not converted: the migrated protocol fails validation,
  naming the attribute. The migration notes describe all of this to researchers.

  **In Architect**, the stage editor configures the new stage. It has a
  setting that gives person symbols a shape for each sex assigned at birth or
  gender identity, and edits a gender identity attribute's options together
  with their kinship words. The gender identity picker rules out an attribute
  whose options another stage manages. Recording each person's relationship to
  the participant is switched on in the person attributes, which creates an
  attribute with the fixed values labelled in the researcher's language, and
  the protocol summary lists it. Architect offers and summarises the Narrative
  Pedigree again, and won't let a Family Pedigree's person type change while a
  Narrative Pedigree reads it. The Colored Eco-Genetic Relationship Map template
  marks the people named in "People in your life" with a `non_kin` attribute,
  instead of treating anyone without a gender identity as non-kin.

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

- 685c481: A new Finish Screen stage is now named from how it is set up, like other stages: its outcome, and whether it finishes automatically, for example "Finish Screen (Completed)" or "Finish Screen (Ineligible, Automatic)". The name follows changes to those settings until you rename the stage yourself.
- c058462: The screen that ends an interview is now part of the protocol. Researchers can
  write what participants read before and after they finish, translate it like
  the rest of the protocol, and choose how an interview that ends there is
  recorded: completed, ineligible, or ended early. That outcome is saved with each
  interview and exported. A finish stage either waits for participants to confirm
  or finishes the interview as soon as they reach it, and a protocol can end with
  several, such as a separate ending for participants who are not eligible.

  **Protocols (`@codaco/protocol-validation`)**

  - Schema 9 adds the `FinishSession` stage type, with a stage name, a `mode`
    of `confirmation` or `automatic`, the closing screen's Markdown (`content`,
    heading included, shown only in `confirmation` mode), the finished screen's
    Markdown (`finishedContent`), the Finish button label, confirmation question
    and failure message, and an `outcome` of `completed`, `ineligible` or
    `terminated`. It has no skip logic.
  - Every schema 9 protocol must end with a finish stage, and may end with
    several. Validation refuses a protocol with no stages, one whose last stage
    is not a finish stage, and any other stage after the first finish stage.
    `findTimelineStructureProblems` reports the same problems for a list of
    stages without validating the stages themselves.
  - The v8 to v9 migration appends a finish stage in `confirmation` mode, with
    a UUID id, outcome `completed`, and the text that participants have always seen there, in English under the protocol's default
    language. Its notes say so.
  - A finish stage's name and text may have no translation at all while a
    protocol is being written, so a protocol in a language Network Canvas has no
    closing text for starts without any. `validateProtocol` still refuses a
    protocol whose finish stage has no finished text, or no closing text in
    `confirmation` mode, in its default language, with the issue code `finish_stage_text_missing`
    (`FINISH_STAGE_TEXT_MISSING`) naming what is missing. An editor passes
    `{ draft: true }` to allow it while the protocol is written.
    `findFinishStageTextProblems` reports the same problem without validating.
    Text made only of spaces or invisible characters counts as missing, and a
    translation of a finish stage's name or text that is given at all
    must not be blank, in any language and in a draft too.
  - `createDefaultFinishSessionStage`, `defaultFinishSessionText`,
    `defaultFinishSessionFields`, `hasDefaultFinishSessionText` and
    `withDefaultFinishSessionTranslation` supply that text in English, German,
    Spanish, French, Hungarian, Italian, Dutch, Brazilian Portuguese, and
    Simplified and Traditional Chinese.

  **Interview runtime (`@codaco/interview`)**

  - In `confirmation` mode the finish stage shows its closing text and a Finish
    button, which asks participants to confirm; once the interview is finished
    it shows the finished text. If finishing fails, the closing text comes back
    with an error toast. Participants can go back until they finish.
  - In `automatic` mode the interview finishes as soon as the stage is shown,
    and participants then see the finished text. They can't go back. If
    finishing fails they see the error with a button to try again.
  - No finish stage lets participants move forward. Finishing records which
    finish stage the interview ended at and its outcome.
  - **Breaking:** `onFinish` is now called as
    `onFinish(interviewId, { stageId, outcome }, signal)`. Hosts store both
    values and pass `finishStageId` back in `SessionPayload` when they reopen the
    interview.
  - A finished interview opens in its completed state: the finished text of
    the finish stage it ended at, with no way back into the interview. A host can add its own actions to it with
    the new `completedActions` prop. Review mode stops before the finish stage,
    and the stages menu no longer lists finish stages. A review of a protocol
    with nothing before its finish stage shows that stage's text read-only,
    with an **Exit review** button when the host passes `onExit`.
  - A host that lets a finished interview be changed passes the new
    `openFinishedAsActive` Shell prop. The interview then opens at its stages
    rather than in its completed state.
  - A finish stage with no text, which only an Architect preview of a protocol
    still being written can have, shows the Finish button alone.
  - `generateNetwork` leaves a completed synthetic interview on the finish
    stage its route reached, rather than one step past the last stage, and
    Fresco and Interviewer record that stage and its outcome.
  - Progress is 100% on every finish stage, not only the last one.
  - Skip logic that skips to the finish goes to the first finish stage after the
    stage that owns the rule. Skip logic can also name a later finish stage.

  **Exports (`@codaco/network-exporters`, `@codaco/shared-consts`)**

  - Each interview's outcome is exported: CSV ego files have a
    `networkCanvasFinishOutcome` column after `COMMIT_HASH`, and
    GraphML graphs an `nc:finishOutcome` attribute. **Breaking:**
    `InterviewExportInput` requires `finishOutcome`; pass `null` for an interview with no recorded
    outcome, whose CSV cell is then empty and whose GraphML attribute is left
    out. A variable exported under the column's name is renamed
    `networkCanvasFinishOutcome_2`, with a `'column-renamed'` warning.

  **Architect**

  - A new protocol starts with a finish stage, in each of its languages that
    Network Canvas has text for. The Finish Screen has its own editor, for its
    mode, closing and finished text, and outcome. More Finish Screens can be
    added from the New Stage chooser, and a skip rule can end the interview at
    any of them.
  - A protocol whose finish stage is missing text in its default
    language — a new protocol in a language Network Canvas has no text for, or
    text a researcher cleared — can be edited, saved and reopened, but not
    downloaded. The stage list says so, with a link to the finish stage's
    editor, and every download is refused with the same explanation.
  - Finish stages stay together at the end of the protocol: they can be
    reordered among themselves, but one cannot be moved above another kind of
    stage, and no other stage can be moved below one. A protocol's only finish
    stage can't be deleted. New stages are added before the finish stages.
  - Adding a language fills in the finish stage's text in that language while
    it is still the text Network Canvas supplied.
  - Finishing a preview shows the interview's completed state, with a button to
    start the preview again. The protocol summary prints the finish stage.

  **Interviewer**

  - A finished interview shows its completed state, with an **Exit** button. The
    outcome and finish stage are saved with the session (encrypted when the
    vault is on) and exported.

  **Fresco**

  - The `/interview/finished` page is gone: a finished interview's link shows
    its completed state, including to a participant who returns to it. That
    page is sent without the interview's answers or the protocol's resources,
    and nothing on it is saved back to the interview.
  - With **Freeze Completed Interviews** off, a researcher who opens a finished
    interview can still change it, as before. With it on, they see the completed
    state.
  - Each interview's finish stage and outcome are stored and exported, and
    included in the interview API. Interviews finished before this upgrade have
    no outcome.
  - The finish request must name a finish stage of the interview's protocol and
    its outcome.
  - The cookie that limits a participant to one interview per protocol now holds
    the finished interview's id. The browser no longer lets scripts read it, and
    it is sent only over HTTPS when the session cookie is (in production, unless
    `COOKIE_SECURE` says otherwise).
  - The dashboard's progress counts the finish stage as a stage.

- 9a7b577: In schema 9, a form is written as one piece of formatted text, and text of several lines can contain conditional sections.

  **Forms.** The form of an Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator (using forms) or Family Pedigree stage is written in Architect's text editor, under **Form content**. Each question is a field: a block in the text, placed where the question is asked, which shows the question, its hint and its input control as participants will see them. **Form field** in the **Insert** menu of the toolbar, or Ctrl+Shift+F (⌘+Shift+F on a Mac), adds a field at the cursor and opens the settings of the field, where you choose its attribute from a list. You can click in the field to type the question or choose the input control before you choose the attribute. To create an attribute, type its name, choose **Create “…”**, and then choose the type of answer that it records. Headings, paragraphs, lists, images, audio and video can come before, between and after the fields. When you add something from the toolbar, the page scrolls to show it in the middle of the window. When the pointer is over a block or the block is selected, a handle is shown at the start of its first line. Drag the handle to move the block, or select the block and press Ctrl+Shift+Up arrow or Ctrl+Shift+Down arrow. While the pointer is over a block or the block is selected, a frame is drawn around it, unless the block is a field. While the pointer is over a field, a light grey outline is drawn around it. While you work in a field, the outline is dark, and it is red if the field has a problem. When the pointer is over a field or the field is selected, a small tab at the top edge of the field shows its attribute, a settings button and a delete button. An image, a video or an audio recording shows a tab with a settings button and a delete button. The settings open only from the settings button, or when you press Enter on the selected block. The settings of a block open inside the block, under its content. A field's settings contain the attribute to which the answers are saved, the options of a categorical or ordinal attribute, the settings of its input control, such as the labels at the ends of a scale or the resolution of a date, its validation, **Show validation hints** and **Show the question beside the answer**. When **Show the question beside the answer** is on, the question is shown beside the participant's answer, rather than above it, where there is enough room. The question and the answer each take half of the width of the form. The field is drawn in the same way in the editor. The options are edited in the settings themselves. To choose a field's input control, click the input control that is drawn in the field. A list of input controls opens. Each control in the list is shown with a small picture of how it looks and a sentence that describes it. The list contains only the input controls for the attribute's type. If the field has no attribute yet, the list contains every input control, and the input control that you choose limits the attributes that you can then choose for the field. When a field is given an attribute that has no input control, the attribute is given the first input control for its type. Every form must contain at least one field. A Name Generator's form keeps its **Dialog title**. The forms of a Network Composer stage are unchanged.

  **Validation.** The validation rules of an attribute are shown as one list. Each rule has a checkbox, and a rule that needs a value, such as a minimum length, has its value at the end of its row. A rule that compares the answer with another attribute, such as **Must have the same value as another attribute**, chooses that attribute from the same kind of list that a field uses to choose its attribute. The list contains the attributes of the same type. An attribute that would make the rules impossible to satisfy is dimmed in the list, and choosing it shows why it cannot be used. For an attribute that a Date Picker collects, the earliest and latest dates that the participant can choose are set under Validation, as **Earliest date** and **Latest date**. In schema 9, the answer to a text attribute can be required to be an email address (**Must be a valid email address**) or to match a regular expression (**Must match a regular expression**), which is written with a hint and an error message that can be translated. The expression is read in the Unicode mode of JavaScript regular expressions (the `u` flag), so `\p{L}` matches a letter in any alphabet. The preview generates example answers that meet both rules. For example, it generates an email address that begins with the characters or ends with the domain that a pattern requires, an answer as long as a pattern requires, and an answer in the script that a pattern requires, such as Hangul or Hebrew. When a regular expression is valid without Unicode mode but not in Unicode mode, Architect says so, and where it can, it names the part of the expression that Unicode mode does not accept. For most of these parts, it also says how to write them: a backslash before a character that is neither a letter nor a character that has a special meaning, as in `\-` outside square brackets, which is written without the backslash; `\A`, `\Z` or `\z`, which other programming languages use to match the start or the end of the text, and which are written `^` and `$`; `\<`, `\>`, `` \` `` or `\'` outside square brackets, which match the start or the end of a word or of the text in R, grep and sed, but match the character itself in most other programming languages, so Architect gives a rewrite for each meaning; a hyphen in square brackets between a shorthand character class and another character, as in `[\w-.]`, which is written `[\w\-.]` to match the hyphen; or a `{`, `}` or `]` that is not part of a quantifier or a pair of square brackets. A backslash before another letter, such as `\h`, is named without a rewrite, because other programming languages give most of these escapes a meaning, and the letter alone would not match what they match. The minimum and maximum value of a number can be decimal numbers, and a decimal minimum or maximum in a schema 7 protocol is kept when the protocol is migrated to schema 9. A participant can answer a number with any value between its minimum and maximum, so the preview generates a decimal answer where whole numbers cannot meet the rules. For example, three attributes between 0 and 1 that must each be greater than the one before are answered 0, a decimal number and 1, and an attribute between 1 and 5 with **Must be unique** checked is given a different answer for each of eight people. Where whole numbers can meet the rules, the answers are whole numbers. When the minimum or maximum of a number is a decimal number, the buttons that raise and lower the participant's answer move it in steps of the smallest decimal place in the minimum and maximum, such as 0.1 for a maximum of 0.9. During the interview, an answer that does not match the pattern is refused with the pattern's error message, and an answer that is not an email address is refused with "Enter a valid email address." In a form, a Text Input whose answer must be an email address is an email field, so a tablet shows its email keyboard. In every field whose answer must be an email address, spaces before or after the address are left out of the answer. The rules **Must be unique**, **Must have the same value as another attribute** and **Must have a different value than another attribute** ignore spaces at the start and end of an answer to a text attribute, so that “Bob ” and “Bob” count as the same answer. A decimal minimum or maximum is shown to the participant with the decimal separator of their language. The note under **Must be unique** that warns that the preview cannot generate example data, because the attribute has too few possible values, now names the rule by its label. When Architect's preview, Interviewer or Fresco generates example data and finds no answer to an attribute that meets every rule, given the answers to the other attributes, the answer is left blank, as a participant could leave it, and the example data is still generated. As during the interview, the rules of an attribute apply to the example data only where a form shows a field for that attribute, and an answer is compared only with the answers that are present when the form is submitted. A value that a stage records without a form, such as a bin, a highlight, a tie strength, a prompt's attribute or a value from a roster, can break its own attribute's rules. A protocol is refused only when no participant could complete the interview: for example, when two required answers that a form always asks cannot both meet their rules, or when a required answer with **Must be unique** checked has fewer possible answers than the people who must give it. During the interview, the rules on the form of a Name Generator, such as **Must have the same value as another attribute**, compare the participant's answers with the attributes that the prompt gives, as the field of a Quick Add stage does.

  **The Ego Form introduction.** An Ego Form no longer has an introduction panel. A heading and text at the top of its form take its place.

  **Conditional sections.** Text of several lines, such as an Information page, the explanation on an Anonymisation stage, the text of a Finish Screen and a form, can contain conditional sections, added with **Conditional section** in the **Insert** menu of the toolbar. A conditional section shows different content in different cases: when rules are met or not met, for each answer to an attribute, or for singular or plural numbers. Its cases can contain any content, including further conditional sections, and in a form they can contain fields. The settings of a section are shown in place while it is selected or the cursor is in it: what its cases depend on, the rules or the answer of each case in the caption of the case, and buttons that add a case and delete the section. When a change to the settings leaves content without a case, Architect asks before it deletes that content. During the interview, a form shows the fields of the cases that apply, and it changes as the participant answers. When the participant submits the form, the answers to fields that are not shown are cleared. Until the participant enters the passphrase, a conditional section that depends on a protected answer shows all of its cases, and each field inside it is shown in the same way as a protected answer, as a disabled password field. These fields are not checked, and saving the form never changes or clears their answers. While a field is hidden, it has no answer: a validation rule that compares an answer with it, such as **Must have the same value as another attribute**, does not use the answer that was recorded before. In a form, the attribute lists of a conditional section's settings show the attributes that the form's fields collect first, under **Answers on this form**, and then those recorded before the form and the dynamic attributes, under **Other attributes**. An attribute that only a field inside the section collects, or only a field in another case of a section that contains it, is listed but cannot be chosen. A protocol in which a conditional section depends on such a field is refused.

  **Missing values.** A value that is missing shows nothing. Architect no longer asks for wording to show when a value is missing. To show different wording when a value is missing, use conditional text or a conditional section with a rule that the attribute **exists**, or the **Not known** case where the cases depend on an answer or a number. In the rules of both, a rule about an attribute of the ego, a node or an edge now offers **exists** and **does not exist**, which check whether the attribute has an answer. These rules use the same definition of a missing value as piped text, skip logic and filters: text that is empty or contains only spaces, and a categorical answer with no options selected, count as missing.

  **Languages.** Each language has its own form, and the forms in different languages can contain different fields. A field that is in the forms of two languages is the same field, and only its question and hint are translated. When the form in the language that you are editing contains different fields from the form in the default language, a note above the editor names them.

  **The translation table.** The text of a form can be edited in the translation table, with its fields shown as blocks. The question and hint of each field are shown in the language of the cell and translated in rows of their own. **Form field** lists only the form's own fields, so that a field from the form in another language can be added. Removing a field from one language's text also removes its question and hint in that language, and a change that would leave a field out of the form in every language cannot be saved. Conditional sections can be added and changed in any cell, as in the stage editor. Copying the whole content of one language's cell to another copies its fields and conditional sections with it. Fields that are copied from the translation table into a stage editor take their questions and hints in the language that the stage editor shows.

  **Migrating from schema 8** turns each form into one piece of text, with its fields in the order in which the form showed them, and turns the introduction panel of an Ego Form into a heading and text at the top of its form.

  - `@codaco/protocol-validation`: the validation of a schema 9 text attribute can contain `email` and `pattern` (`{ regex, hint, errorMessage }`, described by the new `PatternRuleSchema` and type `PatternRule`), and `minValue` and `maxValue` take decimal numbers. `isEmailAddress` tells whether a string is an email address. `decimalPlaces` gives the number of digits after the decimal point of a number, which the interview reads to step a Number Input and synthetic data reads to draw a number. `textPatternExpression` compiles the `regex` of a pattern rule as every reader of it does, in Unicode mode (`TEXT_PATTERN_FLAGS`), and `compilesAsTextPattern` tells whether it compiles; the schema refuses a `regex` that does not, and says that it is not valid in Unicode mode. A protocol in which an attribute requires an email address but has a maximum length shorter than the shortest email address is refused. A schema 9 form is `{ content, fields }`. `content` is a localized string of several lines that places each field as `![](field:<id>)`, in a paragraph of its own. A `select` or `plural` that is a whole block of a string of several lines is a conditional section, which the exported names call a conditional section. New exports read and print these documents (`readContentDocument`, `printContentDocument`, `fieldBlockMarkdown` and others), describe what the cases of one depend on with one type (`Logic`), choose the case that is shown (`chooseVersion`, `shownFieldIds`), and list what it reads (`logicReads`) and its cases (`logicVersions`). A link reference definition (`[label]: address`) applies to links in every block of a document, as the interview reads it, so a definition whose address or title contains a value is refused, as a link whose address contains one is.
  - `@codaco/fresco-ui`: the rich text editor can contain field blocks, conditional sections and inline value pills. In a document that can contain these blocks or files, every block (a paragraph, a heading, a whole list, a rule, a field, a conditional section or a file) has a drag handle that moves it, and every block except a field, a paragraph or a heading has a frame while it is selected or its settings are open. The frame has the colour and width of the focus ring of a form field. A field block has no border of its own. While the pointer is over it, it has a ring in the `platinum` colour. While the caret is in it, while it is selected and while its settings are open, it has the focus ring, which turns to the `destructive` colour while an element inside the view carries `data-field-invalid`. The focus ring is on one element at a time: the block, value or conditional text that the user is working in, or otherwise the whole editor. `useInlineSettingsOpen` keeps the ring on a value or conditional text while its settings are open. Mod-Shift-ArrowUp and Mod-Shift-ArrowDown move the selected block, or the block that contains the caret. The editor draws the frames and the handle over the text, so a block's view does not draw them. The views of field blocks and file blocks are given `hovered`, and `selectKeepingFocus`, which selects the block without moving focus. A view draws its tab with `BlockTab` inside the element that its frame is drawn round (`blockBoxProps`). Enter on the selected block presses the tab's control that carries `blockActionProps`, and Tab moves focus to the tab's first button. With `place="top-edge"`, `BlockTab` draws the tab as a row on the top edge of the block, above its first line, as a field's tab is drawn. A view draws its settings in a `BlockShelf`, inside a `BlockShelfRoot` that contains the whole view. The block keeps its tab and its ring while the shelf is open, and the shelf closes when the block is picked up. `BlockSettingsButton` and `BlockDeleteButton` draw a block's settings button and delete button. `BLOCK_FRAME_OFFSET` and `BLOCK_FRAME_WIDTH` say where the frame is drawn. The view of a file block marks its file with `assetBlockFileProps`; a press on the file selects the block. A press on a field block, outside its question and its control, selects the field. The editor no longer opens a block's settings when the block is selected: `fieldBlocks.onActivate`, `assetBlockControlsAt` and `assetBlockFrameVariants` are removed. With `insertTools: { render, items }`, the host adds its own controls: `render` draws them in the toolbar, and `items` lists entries for the **Insert** menu, each a `RichTextInsertItem`. Typing `{` asks the host's controls for a value at the caret. `render` is given a `RichTextInsertState`: the editor's commands, and whether a block can be added at the caret. The `commandsRef` prop gives the host the same `RichTextCommands`, an object that stays the same while the editor is mounted, for changes that are made from outside the toolbar: `insertContent` adds inline content such as a set of versions, `removeInlineValues` removes every use of a value as one change that can be undone, and `returnFocus` returns the keyboard to the text when the host's list closes. A field block contains its question and hint as text that is typed in the block, or, with `fieldBlocks.text: 'none'`, contains no text and is one unit that the caret moves past. `fieldBlocks.textOf` gives the question and hint of a field that is pasted without them. The view of a conditional section is given `fieldScope()`, which lists the fields inside the block, the fields in other versions of the conditional sections that contain it, and the other fields of the document. It is also given `branchesWithContent()`, the keys of its versions that are not empty. `ValidationContext` takes `formVariables`, the variables that the form's fields collect: a validation rule that compares with one of them uses only the form's value, so while that field is not mounted the rule has nothing to compare with, and the stored value is not used. Whatever is added from the toolbar, or from the host's toolbar controls, is scrolled to the middle of the area that scrolls the editor, at once when the user prefers reduced motion. `ToolbarButton` and the type `ToolbarLook` are exported from `./form/fields/RichTextEditor`. A toolbar button takes `look` (`'icon'` or `'labelled'`) and `selected`. The toolbar sets the `selected` colour for all of its controls, so a selected control keeps its colour while the pointer is over it. `./Button` exports `hasAriaSelectedState`, which tells whether a control's ARIA attributes mark it as selected. `SelectOption` gains `description`, a sentence shown under an option's label in the styled select, and `preview`, which the styled select draws before the label while its list is open. A group of options (`SelectOptionGroup`) gains `icon`, which the styled select draws before the group's label. The native select ignores `preview` and `icon`. A text field's validation props (`StringValidationProps`) gain `email`, which requires an email address; `email={false}` sets no rule. The `pattern` rule compiles its expression in Unicode mode. A field with the `email` rule leaves out the spaces before and after the address when it stores the answer, whatever its control. The `unique`, `sameAs` and `differentFrom` validators compare an answer to a `text` variable without the spaces at its start and end. A form with no validation context compares the values exactly, as before, so a confirmation of a password or a passphrase must match it exactly, including any spaces. The `remove` of a field block's view and the `takeBack` of a conditional section's view and of a set of versions take `{ focus }`: with `focus: false`, the keyboard stays where the user moved it, instead of going back into the text. A file block added from the toolbar is kept in the middle of the area that scrolls the editor while its file is drawn, until the user presses a key, presses the pointer or scrolls. The `minValue`, `maxValue`, `min` and `max` rules write a number bound in their messages with the decimal separator of the language that the field shows its values in, and without grouping. A dialog opened through `useDialog` takes `dataAttributes`, which are put on its popup. `PopoverContent`'s `anchor` takes whatever Base UI's positioner takes, including an object with `getBoundingClientRect` that the caller measures. The package adds the `./interfaceLanguage` export, and `./hooks/useFocusWithin`, which follows whether focus is in an element or in a popup that it opened. `Section` takes `accessibleName`, which names the section's region in place of its title, for a section whose title would repeat the name of another region on the same screen. Breaking changes:
    - `versions` is no longer a Boolean: it takes `{ onActivate }`, and a set of versions is always drawn as a pill that opens the host's settings. Versions are no longer opened in place in rows, and `hasVersionRowBeside` and `versionsPreview` are removed.
    - The editor's `tokens`, `insertMenu` and `logicMenu` props are removed, and so is `TokenPill`. A value in the text is stored as `{ type: 'inlineValue', attrs: { id } }` instead of `{ type: 'token', attrs: { id } }`. The editor cannot read a stored `token` node: a document that contains one opens empty, and the next edit saves the empty document over it. Convert stored documents before upgrading.
    - Popups are drawn in a new order. The positioners of `Popover`, `DropdownMenu`, `Tooltip`, the styled `Select` (previously `z-50`) and `Combobox`, and the portal of each `Modal`, carry `z-3000`, so the popup opened most recently is drawn on top. A `Popover`, `DropdownMenu` or `Select` that stays mounted while it is closed moves its portal node to the end of its container each time that it opens. The toast viewport carries `z-3001` (previously `z-10`), so toasts are drawn over every popup and dialog. Content that an app draws over popups needs a z-index above `z-3000`.
  - `@codaco/network-query` exports the functions that read the values of a text and test its conditions (`logicInputsFor`, `conditionMet`, `buildConnectivityIndex`), which the interview previously kept to itself. The interview and synthetic data both use them.
  - `@codaco/shared-consts` exports `isUnanswered`, the one definition of an empty answer. It also exports `distinctReadings`, which lists each different reading of a set of versions once, and `keepWithWords`, which keeps a value together with the words written against it, so that a line does not break between them. `datePickerMovedEnds` tells whether each end of a Date Picker's range that is not set is moved away from its default, as `datePickerWindows` moves it when the date set for the other end already lies past that default.
  - `@codaco/protocol-utilities`: `SyntheticInterview` writes each form as a document (`form.content`). It no longer takes `introductionPanel`; a form takes `content`, written from its field blocks. `generateNetwork` takes `formLanguage`, the language that the participant reads, and answers only the fields that the form in that language shows, leaving out fields that it does not contain and fields in cases that are not shown. An Ego Form's synthetic answers are drawn only for the attributes that its fields collect. A synthetic answer to a text attribute meets its `email` and `pattern` rules: an address is drawn with the domain that a pattern requires, an answer is drawn at the length that a pattern requires, and a pattern is read in Unicode mode. A number is drawn as any hundredth between its bounds, or, where a bound has more decimal places, as any value at the finest decimal place of its bounds, such as any thousandth between 0.001 and 0.009. The schema and the interview accept any number between the bounds, and the steppers of a Number Input move the answer by that decimal place. One whose declared bounds are whole is drawn as a whole number wherever its rules leave one, and as a decimal number only where they do not, or where a `unique` rule needs more values than there are whole numbers between its bounds. `valueSpaceSize` counts every value at that decimal place between a number's bounds, so a protocol that the schema accepts is no longer refused because there are too few whole numbers between the bounds. Synthetic data never contains an answer that breaks a rule that the interview checks. `generateNetwork` applies the rules of a variable only to the answers that a form asks for in a field that it shows, and compares an answer only with the values that the entity has when the form is submitted. The answers on the form of a Name Generator, like the answer to a Quick Add Name Generator, are compared with the attributes that the prompt gives. A synthetic person or edge has only the values that some stage writes: a variable that no stage writes has no value, so an edge that a census creates has only the census's edge variable, if it has one. A person added from a data-file panel of a Name Generator has only the attributes that the panel's column mapping names and the attributes that the prompt gives. To decide whether a required `unique` answer has enough values, `generateNetwork` counts the fewest people that each stage must add (its `minNodes`, or none) instead of the most that it can add, and counts no edges, because no stage requires an edge. It also refuses a protocol where a `sameAs` rule requires a `unique` answer to match an attribute that the prompt gives, and the people whom the prompt must add need more values than the prompt gives. While drawing, it adds no more people or edges than the remaining values allow, and keeps one value for each person whom a later stage must add, including a later stage that has skip logic. A stage that runs never adds fewer people than its `minNodes`. On a Name Generator with a data-file panel, the limit applies only to the people whom `generateNetwork` makes up, who answer the form, and not to the people from the panel. A value that a stage gives without a form (a prompt's attribute, a roster row, a bin, a Sociogram highlight or a Tie Strength Census answer) is drawn without its own variable's rules, but the rules of the answers that a form asks for are compared with it. A comparison and a `unique` rule ignore a blank answer, so only required answers can make a protocol impossible to complete, and `generateNetwork` throws `SyntheticDataConstraintError` only when no participant could complete the interview. Where `generateNetwork` or `SyntheticInterview` finds no value for an answer that meets every rule, given the answers that are present, it leaves the answer blank instead of throwing `SyntheticDataConstraintError`. A blank answer is not written, takes no `unique` value, and does not limit the answers drawn after it. `generateNetwork` refuses a protocol only before it draws, so whether it refuses does not depend on the seed. The `drawExhausted` reason code and its message are removed.

- 97a6ca1: On a Geospatial stage, the map's labels and the place search now follow the language the participant is reading the interview in, instead of always searching in English. A participant reading a Hungarian protocol sees Hungarian place names on the map and gets Hungarian search results. Changing the interview language updates the map in place, without reloading it, and replaces any search results already on screen.

  Where Mapbox has no labels in the language, the map shows each place's own name. Where place search has no results in the language (it has no Chinese, Korean or Arabic), the search uses the interview's interface language if it can, and English otherwise. The map's button labels keep following the interface language.

- f4cad80: An Information stage's page is now a single translatable string. Its page heading, text, images,
  audio and video, which were a title and a list of separate items, are written
  together in a single editor in Architect, in the order participants read them.
  The page heading is a heading at the top of the page. An image, audio recording
  or video is added from the editor's **Insert** menu and appears in the text as a block, which can be dragged to another place.
  The settings button of a block opens its settings beside it: a description for
  participants who cannot see or hear it, and, for audio and video, whether it
  starts playing automatically and whether it repeats when it ends. Both are on
  unless you turn them off. Every block is centered on its line. To resize a
  selected image or video, drag the handle at its corner, or press the arrow keys
  while the handle has focus; the block takes the nearest of the display sizes.
  The editor grows with the page, so all of it stays in view.

  Each language of a protocol has its own localized string for the page, so a
  page can show a different file in each language. The translation table shows each file as a line naming
  it and keeps it in place while you edit the words around it, and the printable
  summary lists each file where it sits in the page, with its settings.

  Upgrading a protocol from schema 8 joins each Information stage's page heading
  and items into a single translatable string, in the order in which they were
  shown, so participants see the
  same page. Where items joined as they are would read differently (two numbered
  lists one after the other, which would number straight through as one list, or
  links in two items that share a label), the page's text is written again in a
  form that reads the same and keeps them apart. An audio recording keeps playing once, at the start of its line, as
  it did before. A page heading that contained only spaces is left out; a page
  that would then be empty shows the name of its stage as its heading. A protocol
  with a page that shows a file that is no longer among the protocol's resources
  cannot be migrated. A note written on a block
  of text, which participants never saw, is not kept. The migration notes
  describe this in English; the other languages follow.

  Two fixes to how typed text is stored as markdown, in every rich text field:
  a run of `#` before a space (`Section ## 2`) keeps all its signs, where it was
  cut to one; and a numbered list item keeps
  what is written under its first line (a list inside it, a second paragraph),
  where saving again used to move it out of the item or run it into the
  line above. Two lists in a row stay two lists.

  For developers: the schema 9 Information stage is `{ content }`, a localized
  markdown string declared with `assetBlocks: true`, in place of `title` and
  `items`, and the `Item` type is gone. A file is written as a markdown image in
  a paragraph of its own whose address names an asset:
  `![description](asset:<assetId>?size=small|medium|large&autoplay=false&loop=false)`.
  Every block is centered on its line.
  `@codaco/shared-consts` exports what a block can be (`ASSET_BLOCK_KINDS`,
  `ASSET_BLOCK_SIZES`, `ASSET_BLOCK_DEFAULTS`, their
  guards and the `AssetBlockAttributes` type).
  `@codaco/protocol-validation` exports the grammar (`assetBlockMarkdown`,
  `readAssetBlockUrl`, `assetBlocksInMessage` and others) and how a block is
  shown (`assetBlockFile`, `assetBlockSettings`), reports a block whose
  asset is missing or is not an image, audio or video, or that is written where
  none can be shown (inside a heading, a link, a `select` or `plural` version,
  or with a dynamic value in its description or address), reading the text as
  standard CommonMark, as the interview shows it, and counts each block as
  an asset reference. `RichTextEditor` takes `assetBlocks` (a block view and an
  optional picker); `@codaco/fresco-ui` adds `assetBlockLayout` (the classes a
  block is drawn with), `SegmentedSwitcherField` and `testing/assetBlock`, and
  `Popover` passes on `collisionAvoidance`, `collisionPadding` and
  `collisionBoundary`; and `RenderMarkdown` takes `blockImages`, which draws
  matching markdown images with a component of the caller's and never draws one
  from raw HTML. `@codaco/protocol-validation` exports `informationPageContent`,
  which joins a page drawn as parts (a heading, text, files) into a single markdown string
  exactly as the 8 to 9 migration does, and `./testing/information-pages`, the
  pages its tests check that against. `SyntheticInterview` builds Information
  stages in the new shape through it: `addInformationStage`'s title, text and
  blocks are joined as a migrated page's title and items are.

- 01cf835: Interviews can now play short sounds: when the participant adds, removes, connects, highlights or sorts nodes, when they pick up a node to drag it, when they drop a node in a place that accepts it (the sound depends on where the node is dropped: on the trash, in a bin, on a sociogram or other node canvas, in the prompt's list, or back in a side panel), when they choose an answer in a form, while a node on a sociogram waits to be connected, when Back or Next moves the interview to another screen, when a form cannot be submitted because it has errors, and when the interview ends. Sounds are off by default. Turn them on in Interviewer under Settings → Interview, and in Fresco under Settings → Interview Settings. The sound files are downloaded only once sounds are on, and Interviewer stores them with the app so sounds also work offline. No sound plays until the participant first taps, clicks or presses a key, because browsers do not allow it.

  For developers: the interview `Shell` has an `interactionSounds` prop (default `false`). `@codaco/fresco-ui` adds `FormFeedbackListener` (`@codaco/fresco-ui/form/FormFeedbackListener`), which is told each time a form inside it refuses a submission and each time the participant chooses or clears an option in one of its fields. It also adds `DragFeedbackListener` (`@codaco/fresco-ui/dnd/DragFeedbackListener`), which is told when a drag starts and wraps each accepted drop, and a `dropFeedback` option on `useDropTarget` and `useDragAndDrop`, with which a drop target declares the feedback for a drop on it, either as a name or as a function (`DropFeedback`) that chooses it from the things that are dropped. A drop handler may now return `false`, or a promise of `false`, to say it refused the drop (`DropOutcome`), and the drop's feedback is then not given.

- 0610593: Participants can now change the interview language at any point in an interview. When a protocol has more than one language, the interview navigation shows a language button that lists the protocol's languages, each written in its own language, and choosing one changes the interview language immediately, as the Language Chooser does. Participants no longer need to go back to the Language Chooser to change the language. The button is not shown while a Language Chooser is on screen, or when the protocol has only one language.

  The interview navigation no longer has a settings menu. Exiting the interview and changing the text size each have their own button in the navigation, so participants can find them without opening a menu. The text size button offers five sizes to choose from, from 90% to 130%. The Back and Next buttons are now next to each other at the end of the navigation, in the side bar as well as in the bottom bar. In Interviewer, the text size button can be turned off with the new "Allow text size changes" setting in the Interview section of Settings. It is on by default. Fresco no longer shows the text size button, because participants use their own devices and can change the text size in their browser.

  In `@codaco/fresco-ui`, `LocaleSwitcher` no longer requires `automaticLocale`: without it, the list contains no automatic entry. A new `label` prop sets the name that screen readers read for the switcher, a new `icon` prop replaces the globe on its button, and `side` also accepts `left` and `right`, for a switcher in a side rail. `SegmentedSwitcher` has a new `plain` variant that draws no track, for a switcher whose container is its track, such as a pill-shaped popup. The popover arrow's class name and padding are exported from `@codaco/fresco-ui/popoverArrow`, for popups built directly on Base UI.

- dfc350b: The interview's navigation has a new layout. Progress is shown as a green strip across the top of the screen, which fills from left to right, or from right to left in a right-to-left language. The stage fills the rest of the screen, and its controls float over it in fixed places. The interview no longer switches between a bar at the bottom of the screen and a rail along its side.

  The navigation is a floating toolbar in the bottom-right corner of the screen, or in the bottom-left corner in a right-to-left language. It contains Back, the button that opens the list of screens, and Next, which turns green when the participant can continue. When a screen is too narrow for every button, the toolbar scrolls and keeps Next in view. In Interviewer, the hint under **Allow stage navigation** in Settings says that the list button between the arrows opens the list of stages.

  Exit, Display options and the passphrase key are separate buttons in the top-left corner of the screen, or the top-right corner in a right-to-left language. These buttons have the same border as the toolbar, and they grow in and shrink out as they appear and leave. Display options opens a menu with the text size and, when the protocol has more than one language, the interview language, each labelled in the same way as other fields. When some answers are encrypted, a message at the top of the screen asks for the passphrase. After the participant closes the message, the passphrase key appears next to Exit.

  Each stage's own controls also have fixed places:

  - Zoom, map search and other view controls are in the bottom-left corner. When the bottom row is too narrow for them, they move up a row.
  - On canvases, the prompt is in a card that floats over the canvas. The participant can drag the card, and can minimise it to a round button, which can also be dragged. On the Family Pedigree, the family stays where it is when the card is minimised or shown in full again.
  - The Name Generator's add button is at the start of the navigation toolbar, which is taller on that stage to fit it, with a divider after it. On the quick-add version, the name field opens in the toolbar, to the left of the button. The side panels and the list of people on the Name Generators end level with the bottom of the toolbar.
  - On the Dyad Census and Tie Strength Census, the answers are in a card, and the two people and the connection between them are joined to its top edge, as on the Per Alter Edge Form. The answers stay in the same place as the participant moves from one pair to the next.
  - On the Geospatial stage, the prompt card shows the person being placed next to the prompt, with the "Outside selectable areas" button below them. The card cannot be minimised. When the participant moves to the next or previous person, the person slides in from the direction of travel. Search opens from a button in the map toolbar.
  - On the Narrative stage, the preset panel can be minimised into the navigation toolbar, and its sections can be expanded or collapsed.
  - On the Narrative Pedigree stage, the condition picker, the snapshot button and the button that clears the focus are in a vertical toolbar on the left of the screen, or the right in a right-to-left language, as on the Family Pedigree. The condition picker is an icon button that takes the colour of the chosen condition, and its tooltip names the condition.

  In `@codaco/interview`, the `Shell` no longer accepts the `navigationOrientation`, `navigationClassnames` and `hideNavigation` props, and the `NavigationOrientation` type is no longer exported. In `@codaco/fresco-ui`, `ProgressBar` accepts `tone="success"`, a vertical `SegmentedToolbar` opens its tooltips and popovers towards the inline end, and `SegmentedToolbar` accepts `size="xl"`. In `@codaco/protocol-validation`, the schema 9 interface text entries include the labels Text size and Language for the navigation.

- 0eaa8d8: Messages to the participant during an interview have one look: a rounded panel with a coloured icon, the message and a close button. A message about the whole screen appears at the top of the screen. When there are several, the newest is in front of the others. It can be closed with its close button, or swiped away up, left or right. A message about moving on, such as asking the participant to name more people or to place everyone before they continue, appears next to the Next button and points at it. It closes when its reason has gone, or with its close button.

  - The request to enter the passphrase is one of these messages. Clicking it opens the passphrase dialog. Closing it shows the key button next to Exit, and moves focus to that button. The request appears again only when the participant tries to see or change an answer that the passphrase protects.
  - On the Anonymisation stage, the message that the passphrase was accepted appears at the top of the screen instead of in place of the form. Architect's walkthrough of the stage shows it there too.
  - While the passphrase has not been entered, a stage does not let the participant do anything that would save a protected answer. For example, a Categorical Bin whose "other" answer is protected does not take anyone into its "other" bin, and a stage whose people are named by a protected answer does not let them be placed. Before, the stage refused the action with a message.
  - If an answer cannot be saved, or the interview cannot be finished, a dialog says so. This replaces the messages that said that an answer could not be saved.

- 7fa80c2: The Language Chooser stage's heading can now be set by the protocol. It reads
  "Choose a language", in each of the protocol's languages that Network Canvas
  has wording for, until the researcher rewords or translates it in the stage's
  Participant wording section in Architect. The interview shows the stage's
  heading, in the language the participant has chosen.
- 2449843: The stage list now shows a note when a protocol has more than one language but
  no Language Chooser stage. It explains that each interview then opens in the
  language that best matches the participant's browser settings, and suggests
  adding a Language Chooser stage if participants should choose the language
  themselves. Leaving the stage out is still valid, so the note can be dismissed,
  and it stays dismissed for that protocol.
- c5f2bc2: The side panels of the Name Generators are now as wide as a whole number of people. They show three people on each line at first, and each move of the handle adds or removes one person per line, up to half of the width of the screen.

  The roster on the Name Generator for Roster Data can no longer be made so large that it leaves too little room for the people who have been added. Beside the roster, there is always room for two people on each line. On a tall screen, where the list is below the roster, there is always room for one line of people.

- 7b15c86: Stage editors for the name generators, Sociogram, Ordinal Bin, Categorical Bin, Per Alter Form, Ego Form, Per Alter Edge Form, Dyad Census, One to Many Dyad Census, Tie-Strength Census, Narrative, Geospatial, Information, Language Chooser, Anonymisation, Finish Screen, Network Composer, Family Pedigree and Narrative Pedigree have a new **Walkthrough** button beside the stage's name. It opens a floating guide that explains what the stage collects and when to use it, then walks through each setting with short animations that show what participants will see. The panel moves beside the setting each step describes. You can also drag it anywhere, or minimize it while you work and return to the same step with **Resume walkthrough**.
- ba494e6: Each preset of a Narrative stage can now have its own filter, so one stage can
  show a different part of the network in each preset: everyone in one view, and
  only family members in the next.

  **Protocols (`@codaco/protocol-validation`)**

  - In schema 9 a Narrative stage has no `filter` of its own. Each entry of
    `presets` takes an optional `filter` instead, with the same rules as a stage
    filter.
  - Migrating a protocol to schema 9 copies a Narrative stage's filter to every
    preset of that stage and removes it from the stage, so each preset shows the
    same people as the stage did, except where the migration changes the
    filter's rules (for example, by removing rules about the participant).

  **Synthetic protocols (`@codaco/protocol-utilities`)**

  - `addPreset` takes a `filter` for the preset.

  **Interview runtime (`@codaco/interview`)**

  - A Narrative shows the people and connections the current preset's filter
    leaves, and switching presets switches filters. A Narrative stage is left
    out of the interview only when no preset has anyone to show.

  **Architect**

  - The Narrative editor's **Stage filter** section is replaced by a **Preset
    filter** in each preset. The protocol summary prints each preset's filter
    with that preset.

- b864df6: An interview is now shown in one language from start to finish. Every word a
  participant or interviewer reads comes from the protocol, including the
  interview's own buttons, menus and messages, so a browser set to French and
  Spanish no longer gets a Spanish protocol inside French buttons.

  - The interview chooses its language once, from the protocol's languages: the
    language a Language Chooser stage or the host states, or else the
    protocol language that best fits the participant's browser languages, or
    else the protocol's default language.
  - Text that only screen readers read, such as announcements and the names of
    icon buttons, stays in English. It is not interface text, so a protocol
    never holds it and it is never offered for translation.
  - Icons beside text that already says what they mean are hidden from screen
    readers.

  **Protocols (`@codaco/protocol-validation`)**

  - Interface text gains an `interviewer` group for the words only an interviewer
    sees (leaving the review of a finished interview, showing a screen that
    earlier answers hid), and the interview's remaining built-in words: copying
    debug information, loading, the default label of a node, and a failed exit.
  - Words that every stage of one type shows alike are held once in interface
    text, in a group named for that stage type: `familyPedigree`,
    `categoricalBin`, `quickAdd` (the quick-add name box's placeholder),
    `networkComposer`, plus `familyTreeView` for the controls both pedigree
    stages share. A protocol may word a group only while it has a stage that
    shows it, and an entry that only some configurations show (such as a
    Categorical Bin's Place here button, shown only when it places nodes by
    tapping) only while one does.
  - A protocol may hold any of the interface text it shows, or none of it. For
    each text it does not hold in a language, the interview shows Network
    Canvas's wording, where Network Canvas has wording in that language
    (`interfaceTextShown(interfaceText, group, key, localization)`, from
    `@codaco/interview/supplied-wording`, as are the other functions below
    that read Network Canvas's wording). Every text
    a protocol shows must have words in its default language, counting Network
    Canvas's wording, before the protocol leaves its editor: a protocol whose
    default language Network Canvas has no wording in must hold each one there.
    A protocol contains only the wording its author changed: Architect and the
    schema 8 migration write none of Network Canvas's wording into it, and a
    translation that reads exactly as Network Canvas words it is not kept.
    So a correction to Network Canvas's wording reaches every protocol that has
    not changed that text.
  - Buttons that any stage might show are worded once, among `buttons`: `undo`,
    `redo`, `skip`, `zoomIn` and `zoomOut` join `copy`.
  - `STAGE_TYPE_INTERFACE_TEXT` names the groups each stage type shows, and
    `suppliedInterfaceText(group, key, localization)` gives Network Canvas's
    wording of one entry in a protocol's languages.
  - `sharedStageInterfaceTextUsed(protocol, stage)` names the shared interface
    text a protocol would use with one stage saved as given, and
    `interfaceTextWithUpdates(interfaceText, updates)` writes the researcher's
    own wording for entries into a protocol's interface text.
    `withoutSuppliedWording(protocol)` gives a protocol as it is stored, and
    `withSuppliedWording(protocol)` gives it with the wording it shows written
    out, for a tool that lists, translates or prints every text.

  **Architect**

  - Every stage editor's wording section is called "Customize built-in wording"
    ("Customise" in British English), with the same description on every stage.
    It appears only on a stage that has interface wording to edit: a name
    generator with no nomination limits has none.
  - The section can be switched off, which puts back Network Canvas's wording in
    every language, asking first if you changed any of it. It starts switched on
    when the protocol has more than one language, so missing translations are in
    view, or when the stage already holds wording of your own.
  - A stage whose type shares wording with every stage of that type lets you
    edit that wording in the section itself. When the stage also has wording of
    its own, the section opens and closes two parts, "Specific to this stage"
    and "Shared by every stage of this kind". Shared wording is saved as you
    leave each field, because it changes every stage of that type, and switching
    the section off resets it too. The shared part follows the stage as you
    edit it: turning on a setting that needs shared wording the protocol does
    not show yet, such as a map stage's search, lists that wording at once with
    Network Canvas's text, and turning the setting off hides it again. That
    wording is saved with the stage, as one step, and discarded if you cancel;
    its field says so. If a collaborator saves a stage that uses the same
    wording first, a change you made to it is saved straight away instead. The
    Categorical Bin editor gains the section for its shared wording.
  - Every field in the section has a hint saying where the participant sees that
    text and what it is for, including when it is shown only as a tooltip.
  - The Family Pedigree editor lists all of its wording under "Specific to this
    stage", without the headings that used to split it into groups.
  - The translation table lists the new Interviewer controls group and a group
    for each stage type's shared wording.

  **Breaking for hosts of `@codaco/interview`.** The `./locales` and `./catalog`
  entry points are gone, and the interview no longer loads a message catalog of
  its own: everything it shows comes from the protocol. A host component rendered
  inside the Shell that should match the interview's language reads it with
  `useContentLocale()`, or with `useContentLocaleIn(locales, fallback)` to get
  the nearest of the languages the host translates its own text into (es for a
  protocol in es-MX).

- 9f8cdca: Two options of one attribute, or two diseases of a Narrative Pedigree stage,
  can no longer have labels that read the same in any language a participant can
  see, including where one label has no translation and falls back to another
  language's text. This covers categorical, ordinal and yes-or-no attributes, so
  the two answers of a yes-or-no attribute must differ by more than capital
  letters or spaces. A protocol being edited may hold such a pair for a while,
  but validation of a finished protocol refuses it, and so does upgrading an
  older protocol to schema 9: the upgrade stops with an error naming the
  attribute and both labels. Network Canvas does not change the labels for you.

  A stage name may now be at most 100 characters in every language, counted as
  a reader sees them. Upgrading an older protocol with a longer stage name to
  schema 9 stops with an error naming the stage; shorten the name in the version
  of Architect that made the protocol, then open it again. Architect's stage name
  field stops at 100 characters.

  In Architect:

  - Changing the protocol's default language, or its languages, can leave two
    labels that read the same where one falls back to another language. The
    change is made, and the Stages page lists each such pair with its attribute
    or stage, both labels and the language, and a link to where it is fixed.
    The protocol can't be downloaded or sent to Interviewer until every pair
    differs.
  - Opening an older protocol that one of these rules refuses explains which
    attribute or stage is at fault and how to fix it.
  - The translation table applies the same rules to each translation as the
    editor that owns the text. A repeated disease name or option label, a stage
    name longer than 100 characters, and interview text with no words in the
    default language are each shown in the cell. Saving checks the whole
    protocol first: if the translations would leave it broken, nothing is saved,
    and Architect shows the cell at fault, even when a search or a hidden
    language column was hiding it. A pair of labels that already read the same
    before you started does not stop you saving; it stays listed on the Stages
    page.
  - An option label that differs from another only by spaces at either end is
    now reported as a repeat.

  `@codaco/shared-consts` no longer exports `isUnwrittenLabel` or
  `hasDuplicateOptionLabels`. Use `findDuplicateOptionLabels` from
  `@codaco/protocol-validation` instead.

- f0b90d1: The Family Pedigree and Narrative Pedigree now draw custom node shapes. A person whose type gives them a custom shape, as its default shape or through a mapping, is drawn with that shape on the pedigree, where they used to be drawn as a circle. The lines joining them to their relatives end at the edge of the box their drawing fills, and stay hidden behind a drawing that is partly see-through. In the Narrative Pedigree, a person with a custom shape is drawn with it until a condition is chosen. Once one is chosen they are drawn as a circle, as before, because standard notation is drawn only on a circle, a square or a diamond. A saved snapshot shows custom shapes in the person type's color.

  For developers: `SyntheticInterview`'s node type handle gains `setCustomShapes`, which records custom shapes on the generated codebook's node type.

- 0e9243e: A question on a Family Pedigree stage's person form can be worded for the
  participant when it is about them: "Are you still living?" for the
  participant, and "Is this person still living?" for everyone else in their
  family.

  A rule that the stage's participant marker attribute is true chooses the
  version for the participant.

  **Interview runtime (`@codaco/interview`)**

  - When the participant leaves a Family Pedigree stage, "You" is saved as the
    name of their own node, in the participant's language, unless the node
    already has a name. It is saved and encrypted in the same way as the
    labels of unnamed relatives.

  **Architect**

  - The CEGRM template's living-status and birth-year questions have one version
    for the participant and another for each relative.

- be92228: The Family Pedigree has Undo and Redo buttons in its toolbar, so a participant can take back their last change to their family and bring it back again. Ctrl+Z (⌘Z on a Mac) undoes and Ctrl+Shift+Z (⇧⌘Z) or Ctrl+Y redoes. Each saved change is one step: adding someone, saving their details, removing someone, connecting or disconnecting two people, answering a checklist question, or selecting someone for a question. The zoom and Show the whole family buttons have moved to a small toolbar of their own beside the main one.
- b92ccdb: The Family Pedigree editor's wording fields now use the piped-text editor that
  other stages' prompts use. Choosing **Attribute** in the **Insert** menu, or
  typing `{`, lists what each piece of wording can show, such as a family member's
  name, under **Placeholders**, and what it can depend on, such as whether it is
  about the participant or the number of parents still to add, under **Choices and
  numbers**. Choosing something that the wording can depend on inserts a version
  for each of its cases, or for each plural form of the language. Wording that
  depends on something is shown as one folded piece, and opening it shows one
  version for each case. In the **Attribute** menu, something that the wording
  must show but does not yet contain, such as the person's name, is marked
  **Required in this wording**, and the **Insert** button shows a dot. Wording
  that leaves it out is refused with a message that names it, for example "This
  wording must include the attribute “Name”." The translation table and the
  protocol summary show these pieces folded in the same way.
- d0118fe: The per-person form now shows the person joined to their form. On a wide screen the person sits beside the form, and on a tall screen above it, staying in view as a long form scrolls. Moving on, the questions clear, the last person shrinks away, the next slides into place, and their questions appear one after another. The form about each connection between two people shows the pair the same way, joined to the top of the form. Moving to the next connection, the line between them is taken back, anyone not in the same place in the next pair shrinks away, the new people drop in one after another, and the line is drawn between them again. With reduced motion turned on, they simply fade.
- 965a657: A protocol whose default language is one Network Canvas has no wording of its
  own in, such as Swahili or Mexican Spanish, now names a fallback language: the
  language participants see text in when a later update adds that text to the
  interview and the protocol has no translation of it.

  - **Architect.** The Languages page shows a Fallback language list while the
    default language needs one. It offers every language Network Canvas has
    wording in, whether or not the protocol uses it. Nothing is chosen for you,
    and the protocol can't be downloaded until you choose. Making a language
    Network Canvas has wording in the default removes the choice.
  - **Interviewer and Fresco.** A protocol that needs a fallback language and
    names none is refused on import, with a message saying so.
  - **The interview (`@codaco/interview`).** Text a later update adds to the
    interview, which no protocol holds, is shown as Network Canvas words it. The
    languages are tried in the order a protocol's own text is, as far as the
    default language, and the first one Network Canvas has wording in is shown.
    When there is none, the text is shown in the protocol's fallback language,
    and not in another language of the protocol. No update has added text yet,
    so nothing a participant sees changes. Such a message has an id beginning
    `interview.added.` and a translation in each catalogue under
    `src/locales/added`.
  - **Protocols (`@codaco/protocol-validation`).** `localization` gains an
    optional `fallbackLocale`. It must be one of `SUPPLIED_LANGUAGES`, and it is
    refused when the default language is one Network Canvas has wording in.
    A protocol being written may lack the one it needs; one handed over may not
    (`FALLBACK_LANGUAGE_MISSING`). `needsFallbackLanguage`,
    `isFallbackLanguageChoice`, `findMissingFallbackLanguage` and
    `withFallbackLanguage` state the rule for tools that edit a protocol's
    languages. `resolveAddedText` chooses the language text a later update adds
    is shown in. A protocol's hash is unchanged unless it names one.
  - **`SyntheticInterview` (`@codaco/protocol-utilities`).** `setLocalization`
    accepts a `fallbackLocale`.

- 606ab75: When a protocol is not valid, Architect now explains each problem in plain
  language. The problems are listed under the name of the stage or codebook entry
  that they are in, with the prompt, field, rule or attribute that has the
  problem. The technical details are no longer shown, but you can copy them to
  include in a request for help. The same dialog, "Protocol Validation Failed", is
  now shown when a file cannot be opened and when a change makes the open protocol
  invalid. A validation issue for a setting that the schema does not recognize now
  includes the names of the settings in its `params`.
- 7c512a5: The Validation section of an attribute can now be switched on and off, like the other optional sections, in every stage editor that shows one. Switching it off removes the validation rules, and the earliest and latest dates of a date attribute, after asking you to confirm. The section also has a description, except in the settings of a form field.
- 7caef22: Alerts in Architect, in the Interviewer and Fresco dashboards, and on the documentation site are quieter. An alert now has a light tint of its colour, a slightly darker line along its bottom edge, a smaller icon and a title in sentence case. The icons keep their illustrations in new colours. Each kind of alert has its own short animation that plays when the alert first comes into view, in Architect and during an interview alike. Nothing moves when reduced motion is turned on. Alerts during an interview keep their solid colours and their titles in capital letters, with slightly smaller icons. In Interviewer, the notice that appears while you review a finished interview now has the same solid look as the other alerts during an interview. Warnings during an interview now have white text. Links in an alert take the alert's colour in Architect and the dashboards, and the alert's own text colour during an interview.

  The banners across the top of Architect and Interviewer, such as the install banner and the notice that a protocol is open in another tab, now run the full width of the window with no border. The notice that a protocol is open in another tab is now a warning. The smaller alerts in Architect's editors, in protocol review and in preview now have the same size as the other alerts.

  Breaking: `Alert` no longer accepts the `appearance` prop. The tinted look that `appearance="soft"` gave is now the look of every alert outside the interview theme, so remove the prop. The default theme defines a new `--alert-tint` variable for the strength of the tint.

  Breaking: `Alert` no longer accepts the `density` prop, and the compact density is gone. A banner across the full width of an app uses the new `fullWidth` prop, which removes the rounded corners, the border and the margins. The new `dismissible` prop adds a close button, which hides the alert and calls `onDismissed`; `dismissLabel` sets the button's accessible name. `StorageRiskBanner` now takes `onDismissed` in place of `onDismiss`.

- 43acfe0: Per Alter Form, Per Alter Edge Form, Dyad Census and Tie-Strength Census
  stages no longer have an introduction panel. Instructions for participants
  before these stages now live in Information stages, so they are written,
  translated and skipped in one place.

  Per Alter Form, Per Alter Edge Form, Dyad Census and Tie-Strength Census
  stages now open straight on their first question or pair, and Back from
  there leaves the stage. When one of these stages has no one to ask about (no
  person or relationship of its type, or fewer than two people for a census),
  the interview passes over it going forwards and backwards, and the stages
  menu shows it as hidden by the answers given so far. Architect no longer offers an introduction section
  for these stages.

  Upgrading a protocol from schema 8 turns each introduction panel into an
  Information stage just before its stage, with the panel's title and text.
  The new stage copies the original stage's skip logic, and skip logic that
  jumped to the original stage now jumps to the new one. The migration notes describe this in every supported language.

  For developers: no schema 9 stage has an `introductionPanel`, and
  `SyntheticInterview` no longer takes introduction panel options.

- 799a82a: Rich text fields suggest emoji as you type. Typing a colon and the first two characters of an emoji's name (`:ro`) shows a short list beside the caret, each row showing the emoji and its `:shortcode:`. The keyboard stays in the text: what is typed next narrows the list, the arrow keys move through it, Enter or Tab inserts the highlighted emoji, and Escape closes the list and keeps what was typed. A colon in a sentence ("Note: …", "10:30") suggests nothing. **Emoji** in the **Insert** menu opens the same emoji as a list to search.

  An emoji is inserted as the character itself, so it is stored as the emoji and every interview shows it. The list contains the emoji named by GitHub's `:shortcodes:`, and it is loaded the first time it is asked for. Its names and tags are in English.

  In Architect this reaches every field that contains text that a participant reads: prompts, form questions, option labels, node labels and the rest.

  - `@codaco/fresco-ui`: `RichTextEditor` takes `emojiMenu` (on unless set to `false`). `gemoji` is now a direct dependency.

- abb9034: The toolbar of the rich text editor is simpler, and always fits on one row.

  - One list offers the style of the line: a paragraph, or each level of heading. It replaces a button for each heading. Bullet lists and numbered lists also share one button.
  - **Insert** opens a menu of what can be added to the text, in three groups: an attribute, conditional text, a conditional section or a form field; an image, audio, video or a horizontal line; and an emoji. Each item has a description of what it is for. The menu lists only what the text can contain. Typing `{` still opens the list of attributes at the cursor.
  - Type `/` at the start of a line or after a space to open the same menu at the cursor. Type part of a name to filter the menu, and press Enter to add the highlighted item.
  - In a narrow editor, a **More** button opens a menu of the controls that do not fit.
  - The toolbar stays in view while you scroll through a long page or form.
  - Every control has a tooltip that shows its name and its keyboard shortcut. When a control cannot be used, the tooltip gives the reason.
  - An image or another block is added after the line that contains the cursor. If the cursor is in the question or hint of a field, a new field or another block is added below that field.
  - The Tab key reaches the toolbar before the text, and screen readers announce the name of the field that each toolbar belongs to.

  In `@codaco/fresco-ui`, the toolbar of `RichTextEditor` is now the first child of the field, before the text. Update any style that selects the text as the first child. While a list is open at the cursor, the field has the attribute that is exported as `RICH_TEXT_CARET_LIST`, so that a host with its own use for Enter, Tab, Escape or the arrow keys can leave those keys to the list.

- 7bc3d43: A Name Generator for Roster Data stage now has a required panel title, the
  heading above the people a participant can add, which the interview used to
  show as built-in "Available to add" text. Researchers can change and translate
  it like any other protocol text, in the **Roster configuration** section of the
  stage editor, and Architect's protocol summary lists it. A new roster stage starts
  with "Available to add" in each of the protocol's languages that Network Canvas
  has wording for, and in English in a default language it has none for.
  Architect fills it into a language added later, even where the researcher has
  changed it in another language, and into a language the protocol's text is
  corrected to where it is still Network Canvas's title. Upgrading a protocol from schema 8 gives each roster stage the
  heading that participants have always seen, and the bundled sample and development
  protocols carry it.
- 58c0e84: When a rule compares the result of a function, the parameters of the function are now written inside its pill, as they are in the rich text editor. They can also be changed later without choosing the function again.

  - `@codaco/fresco-ui`: `form/fields/InlineValueControl` shows one value with parameters in a form, with the same slots and menus as a value in the text of `RichTextEditor`.

- f1e2c72: In skip logic and in filters, a sentence above the rules now says how they are combined, such as "Show this stage if any of these is true". You choose "all" or "any" in the sentence. It was a separate setting below the list.

  - The rules are now numbered lines of text under the sentence, and an error refers to a rule by its number.
  - The line beside the rules is solid if all of them must match, and dotted if any of them can match.
  - When you add a second rule, "all" is selected. Before, nothing was selected, and the stage could not be saved until you made a choice.

- 16c0061: Rules are now easier to read and to edit in Architect. A rule looks the same everywhere: in skip logic, in the filters of stages, side panels and narrative presets, in conditional text and conditional sections, in the values of dynamic attributes, on the codebook page and in the printable protocol summary.

  - An attribute or a function in a rule is shown as its pill, a node type or an edge type is shown with its symbol, and each value has a border of its own.
  - A rule is edited with the button with a pencil beside it, and deleted with the button beside that one. The only rule of a case in conditional text, a conditional section or a dynamic attribute has no delete button. Delete the case instead.
  - The rules of skip logic and of filters are listed in compact rows, as the options of an attribute are.
  - When a rule cannot be used, the reason is shown as an error under the list of rules. If the list contains several rules, the error gives the number of the rule. In skip logic and in filters, that rule also has a red border. Every problem is listed. Problems in skip logic and in the filter of a stage are shown as soon as the stage is opened, and problems in the filter of a side panel or a narrative preset are shown when that panel or preset is opened.
  - The dialog in which a rule is written is the same everywhere. Rules of conditional text, of conditional sections and of dynamic attributes now show node types and edge types as skip logic and filters do, instead of in a menu. Every type of the protocol is shown. The types that the rules cannot be about are faded and cannot be chosen, and each one shows the reason. The introduction to the dialog now describes every use of rules, and links to the documentation of each.
  - A Boolean value is called "true" or "false" everywhere that Architect shows one to the researcher: in rules and in the control where a rule's value is chosen, in the names of cases, in the shapes of a node type, in the values that a prompt assigns, and in the printable protocol summary. The labels that participants see on the two answers have not changed.

- 1c6f90a: Interviews run schema 9's directed edge types, allowed connections, layouts
  and stages with several node types.

  - On a Sociogram, each prompt sets a task: position nodes, nominate nodes or
    connect nodes. Participants can also position nodes during a nomination or
    connect task, unless the prompt turns that off. Nodes that cannot be tapped
    during the current task are dimmed. For a directed edge type, the first
    node tapped is the source and the second is the target, and the edge is
    drawn with an arrowhead at its target. When edges run in both directions,
    one line is drawn with an arrowhead at each end. The Narrative and Network
    Composer draw directed edges in the same way.
  - The Dyad Census and Tie-Strength Census ask about each direction of a
    directed edge type on its own screen, and skip pairs that the edge type's
    allowed connections rule out. The One-to-Many Dyad Census gives a turn as
    the focal node only to nodes of the prompt's focal node types, lists only
    nodes that the focal node can be connected to, and puts each focal node at
    the end of the edge that the allowed connections permit. An edge created on
    one focal node's turn shows as selected when the node at its other end has
    its turn.
  - A Network Composer has a button for each node type that participants can
    add. Its inspector shows both edges of a pair that runs in both directions,
    and can reverse the direction of a directed edge.
  - In Architect, an edge type can be made directed and can list its allowed
    connections, in the **Direction and connections** section of the edge type
    editor. The codebook lists layouts and shows each edge type's direction and
    allowed connections. The Sociogram, Narrative, Network Composer and census
    editors accept several node types, and a Sociogram's layout and layout mode
    are set in one **Layout** section. Each Sociogram prompt has a **Task type**
    setting: **Position nodes**, **Nominate nodes** or **Connect nodes**. For a
    nomination or connect task, **Allow nodes to be repositioned** controls
    whether participants can also move nodes. **Nomination configuration** sets
    the attribute that each node type's nominations are stored in, and the
    **Edges** section sets the edges to display and the edge type to create.
    The **Sort unplaced nodes** section of a Sociogram prompt, and the sort
    sections of the census and bin editors, contain a single list of sort rules
    that covers every node type. A rule can sort by an attribute, a dynamic
    attribute, a function or the node type, and a rule about a categorical or
    ordinal attribute can put the attribute's values in a custom order. In a One-to-Many Dyad Census prompt, **Focal node types**
    sets which node types take turns as the focal node on a stage with several
    node types. **Edges created on this prompt** sets the direction of the
    edges, and is shown only when the edge type's allowed connections let a
    focal node type be at either end of an edge. **Nodes that have already
    been the focal node** replaces the stage's **Node availability** section,
    and is shown only on a prompt that could ask about the same edge twice.
    Architect shows an error that names the edge type and the node types when
    a setting leaves a focal node type with no nodes to be asked about, and
    does not save an edge type's allowed connections if they would do this to
    a prompt. Architect warns
    when a Sociogram's first prompt needs nodes that no earlier stage has
    placed, and when a stage shows positions from a layout in which no stage
    places some of its nodes.

- 069c9d0: The screen error message, the interview text shown when a task cannot be
  displayed, can now be formatted. Architect's translation table edits it with
  the rich text editor, so a researcher can add bold or italic text, lists and
  links, for example to a page where participants can get help. The interview
  and the printable protocol summary show it formatted. The wording Network
  Canvas supplies, and the wording of protocols upgraded from schema 8, reads
  as before.

  For developers: the schema 9 `interfaceText.messages.stageError` is a
  localized markdown string, and an interface text entry may declare its
  `format`.

- 20cd773: Words that several interfaces show in the same way are now worded once for the
  whole protocol, as interface text, instead of once per stage.

  **Protocols (`@codaco/protocol-validation`)**

  - Interface text gains `buttons.save` and `buttons.dontKnow` (Family
    Pedigree), `buttons.pauseLayout` and `buttons.resumeLayout` (Sociogram and
    Narrative with automatic layout), `messages.externalDataError` (name
    generators whose panels or roster read a data file), and a new `search`
    group holding `searchLabel` and `searchNoMatch` (Geospatial and roster
    search). Each is held only while something in the protocol shows it.
  - The stage settings they replace are gone: `externalDataError`
    (NameGenerator, NameGeneratorQuickAdd, NameGeneratorRoster), `searchLabel`
    and `searchNoMatch` (Geospatial, NameGeneratorRoster), the Sociogram's
    `tooltips` and the Narrative's `tooltips.pauseLayout` and
    `tooltips.resumeLayout`, and the Family Pedigree's `wording.save`,
    `wording.dontKnow` and `wording.zygosityUnknown`. Geospatial `searchFailed`
    stays on the stage.

  **Synthetic protocols (`@codaco/protocol-utilities`)**

  - `SyntheticInterview.setInterfaceText(group, key, text)` words one interface
    text the researcher's way.

  **Interview runtime (`@codaco/interview`)**

  - These words come from the protocol's interface text. The Family Pedigree's twin question uses the same
    Don't know answer as its other questions.

  **Architect**

  - These words are reworded and translated with the interview's other shared
    words, under Buttons, Messages and a new Search group, rather than in each
    stage's editor. The Sociogram editor no longer has a Words on the canvas
    section.

- 3f3397a: Interviews now pass over any stage that has nobody to show, not only empty
  forms and censuses. A Categorical or Ordinal Bin, Geospatial, Sociogram or
  Narrative stage with no person of its type to show is skipped, as is a One to
  Many Dyad Census with fewer than two people. Next and Back move past these
  stages in either direction, and the stages menu lists them as hidden by
  answers. Name generators, the Network Composer, and Narrative stages that let
  participants draw are never skipped, because the participant can still do
  something there.
- 087f8fa: In schema 9, sort rules can sort nodes by dynamic attributes and functions, and the `*` option is now the contextual attribute **Existing order**.

  **Sorting in Architect.** Each sort rule has a **Sort by** control. Under **All node types**, it lists the contextual attributes **Node type** (where a stage shows several node types), **Existing order** and **Node number**. It then lists the attributes and dynamic attributes of each node type, and then the functions. **Existing order** sorts nodes by the order in which they were added to the interview, and the cards of a roster by the order of the rows in the data file. It replaces the `*` option and **Order of nomination**. The cards of a roster can be sorted by an attribute that a column of the data file is mapped to, or by **Existing order**. A dynamic attribute or a function that reads the answer to an encrypted attribute cannot be used to sort. The printable summary shows the sort rules of each prompt, including rules by functions and dynamic attributes. Protocols that are upgraded from schema 8 keep their sort rules, and each rule by `*` becomes a rule by **Existing order**.

  **Corrections to the order of nodes.** Two orders that participants see can change:

  - When several nodes have no answer to the text, date or ordinal attribute that a sort rule uses, the next sort rule now decides their order. Before, the next rule could be ignored for these nodes.
  - On a stage whose filter matches nodes that meet any one of its rules, **Existing order** now gives the order in which the nodes were added. The `*` option gave the order in which the filter found them.

  **Reviews by your own model.** The reference that Architect gives to a model that you provide for a protocol review describes sort rules by dynamic attributes and functions.

  - `@codaco/protocol-validation`: **Breaking:** the constant `NOMINATION_ORDER_SORT_KEY` is removed, and a schema 9 sort rule with `property: '*'` is refused. A sort rule can instead be `{ id, function, direction }`, where `function` is the id of an entry in the stage's `functions`, or `{ id, contextual, direction }`, where `contextual` is `existingOrder` or `nodeNumber`, or `{ id, contextual: 'nodeType', order }`, where `order` lists node types. `SORT_SITES` says what the sort rules in each place can use, and `sortSiteAllowsFunction` applies it to one function. `stageSortRulesOf` lists every sort rule of a stage, `isStoredFunctionSortRule` recognizes a sort rule by a function, and `functionNamesInSortRules` lists the functions that sort rules name.
  - `@codaco/network-query`: `functionReading` gives the result of a function for one node, and `dynamicAttributeReading` is now also exported from the root entry point.
  - `@codaco/protocol-utilities`: a sort rule given to `SyntheticInterview` can name a function, as `{ function, direction }`, or a contextual attribute, as `{ contextual, direction }`. It no longer accepts `*`.

- c8862a4: Architect now shows a drawing of each type of stage on the Stages page, in the stage editor, in the list of new stage types and in the printable summary. On the Stages page, in the stage editor and in the summary, the drawing uses the colours of the node and edge types of the stage. The drawing of a Sociogram, Narrative or Network Composer stage also shows the background image of the stage, if it has one.
- 5f835c7: Architect now proposes a new stage's name in the protocol's default language
  when Network Canvas supplies wording for it: English, German, Spanish, French,
  Italian, Dutch, Brazilian Portuguese, and Simplified and Traditional Chinese.
  The name follows the protocol's default language, not the language Architect is
  shown in. When the default language is any other one, Architect proposes no
  name: the name field starts empty, nothing is filled in for you, and you name
  each stage yourself. English protocols, and protocols that declare no
  languages, are named as before. `@codaco/protocol-validation` now exports
  `SUPPLIED_LANGUAGES`, `stageNameWordingFor` and the types that describe the
  stage-name wording.
- ad201b2: Every kind of stage now has one colour and one icon, the same in every app. Stages that do similar work share a colour family: naming people in coral reds, describing them in blues, sorting them in oranges, mapping in teal, finding ties in purples, reflecting in sea greens, and the screens that collect no network data in greys. Every colour carries a white icon at the WCAG AA contrast ratio of 4.5:1. Eight interfaces get new icons drawn in Lucide's style: Ego Form, Per Alter Form, Per Alter Edge Form, Sociogram, Network Composer, Narrative, Dyad Census and Tie-Strength Census.

  **Architect**

  - Each stage is drawn in its new colour and icon wherever Architect lists stages. Information stages are a lighter grey instead of charcoal.

  **Tailwind config (`@codaco/tailwind-config`)**

  - Adds `interfaces.css`, which `fresco.css` loads, with `--interface-<stage-type>` and `--interface-<stage-type>-contrast` tokens for each stage type and `--color-interface-*` aliases for Tailwind utilities. An app that keeps its own theme instead of `fresco.css` imports `colors.css` and then `interfaces.css`.

  **Fresco UI (`@codaco/fresco-ui`)**

  - **Breaking:** `STAGE_TYPES` in `stages/stageTypes` replaces `STAGE_TYPE_COLORS` and `STAGE_TYPE_ICONS`, mapping each stage type to its colour token and icon. `stageTypeColorStyle` now returns the stage type's `--interface-*` tokens instead of a palette colour, and `stageTypeIcon` returns the new icons. `StageBar` draws its segments in the new colours.

- c8862a4: The stages menu of an interview now shows a drawing of each stage. The drawing uses the colours of the node and edge types of the stage. For a Sociogram, Narrative or Network Composer stage, it also shows the background image of the stage, if it has one.
- adeffb0: Formatted text in a schema 9 protocol is now read as standard Markdown
  everywhere. The interview, Architect's editor and protocol validation all read
  it in the same way, so opening a prompt or a page in Architect and saving it no
  longer changes what participants see.

  When you upgrade a schema 8 protocol, its formatted text is rewritten so that
  participants see what they saw before:

  - A `<` or `>` that you typed stays a character.
  - `<br>` becomes a line break. In one-line fields, such as a prompt or an
    option label, it becomes a space.
  - A web address typed into a longer field, such as an Information page, stays
    a link. A web address in a one-line field is no longer a link.
  - An emoji written as a code, such as `:smile:`, becomes the emoji itself.
    Emoji that you added with the editor are already stored as emoji and do not
    change.

  Two kinds of formatting are no longer shown. Formatting that only GitHub's
  version of Markdown offered (strikethrough, task lists, tables and footnotes)
  is shown as typed. HTML tags are also shown as typed.

  One-line fields, such as a prompt, a question or an option label, show only
  bold and italics, which are the only formatting that the editor offers there.
  A link or a list in one of these fields is shown as plain words.

  A link is shown as a link only when its address is a whole web address
  (starting `https://` or `http://`), an email address (`mailto:`) or a
  telephone number (`tel:`). Any other link, such as one to a page address with
  no `https://`, is shown as plain words in both the interview and the editor.
  The editor's link box asks you to correct any other address. Telephone links
  are now kept when you save, and saving without making a change no longer
  changes where any link leads.

  Bold and italic words written directly beside a letter, a digit or an emoji,
  such as part of a word, now stay bold or italic when participants see them.
  This includes words that begin or end with punctuation, such as a bracket. In
  a few of these places, Architect stores the letter beside the bold or italic
  words as a character reference, such as `&#97;` for `a`. Participants still
  see the letter, and the editor still shows it.

  For developers:

  - `@codaco/fresco-ui`: `RenderMarkdown` reads standard CommonMark only. It no
    longer draws GitHub's additions, emoji codes or HTML; HTML is shown as the
    characters typed. A caller can still pass `remark-gfm` in `remarkPlugins`.
    `RenderMarkdown`'s defaults are for protocol text.
    `ALLOWED_MARKDOWN_LABEL_TAGS`, its default, is now only `em` and `strong`,
    so `FieldLabel`, `OptionLabel` and `Hint` draw links and lists as plain
    words; pass `ALLOWED_MARKDOWN_SECTION_TAGS` for longer fields, or use
    `markdownElementsFor`, which gives either. A caller that draws text written
    by the application itself states its elements and passes
    `applicationTextUrlTransform` as `urlTransform`, which keeps relative links.
    `getMarkdownAttributeValues` now returns every address, whether or not it
    would be drawn as a link. The new `@codaco/fresco-ui/linkAddress` subpath
    exports `linkAddress`, the rule for which addresses are links, which
    `RenderMarkdown`, `RichTextRenderer` and Architect's editor share, and
    `LINK_ADDRESS_PATTERN`, the same rule for an input's `pattern`;
    `RichTextRenderer` no longer links relative addresses. The new
    `@codaco/fresco-ui/markdownTypedHtml` subpath exports `showHtmlAsTyped`,
    which the renderer and Architect's editor both use.
  - `@codaco/protocol-validation` exports `markdownTree`, the one parser for
    stored text; `linkDestinationMarkdown` and `linkTitleMarkdown`, which write
    a link's address and title so that they read back unchanged; and
    `CHARACTER_REFERENCE` and `ASCII_PUNCTUATION`. The
    `./testing/information-pages` subpath exports `schema8MarkdownAsStandard`,
    which rewrites a schema 8 translatable string as the migration does.

- 2488dcf: Use dynamic values and other schema 9 features in the protocol templates

  The templates now show participants the names they gave, and earlier answers,
  where that makes a question clearer:

  - Questions about one person name them, instead of saying "this person". This
    covers every Per Alter Form, the "something else" question on the Categorical
    Bin stages of the IPV Help-Seeking and Colored Eco-Genetic Relationship Map
    templates, the Social Connection & Isolation template's "who knows whom"
    stage, and the Transnational Networks map. The Colored Eco-Genetic
    Relationship Map's family pedigree asks about each relative by the name or
    relationship that the pedigree shows ("Is Mother living or deceased?"), and
    asks participants about themselves as "you".
  - Life Transitions & Turning Points: the Network Composer's questions about
    "before" and "since" give the month of the change the participant described.
  - Care & Support Networks: questions about the pregnancy or the baby follow
    whether the participant is pregnant or has given birth.
  - Sexual & Injection Risk Networks: the question about when a partnership ended
    reminds participants when they said it began, and the question about HIV
    treatment is asked directly of participants who said they are living with HIV.
  - Transnational Networks: the question about years lived in the country reminds
    participants of the year they said they arrived.

  The Narrative stages of the Life Transitions, Mental Health and Colored
  Eco-Genetic Relationship Map templates label their highlights in words, instead
  of with attribute names. The Social Connection & Isolation template's closeness
  stage lets participants tap a person and then a band, instead of dragging.

  The IPV Help-Seeking template's "who knows whom" Sociogram now shows services
  as well as people. A new prompt asks which people helped the participant find
  or get in touch with a service, and records a directed "Helped you reach" edge
  from the person to the service. "Know each other" edges can connect only two
  people.

- c236d04: Translate the Transnational Networks template into Hungarian and Spanish

  The Transnational Networks template is now written in English, Hungarian and
  Spanish. A Language screen after the researcher notes lets participants choose
  one, and the notes explain how to remove languages you don't need.

  Checking the translations turned up some English wording to fix:

  - Answer options say "this country" instead of "host country", which was the
    answer offered to people born in the country they live in. "Citizen" is now
    "Citizen of this country".
  - The answers about where a participant was born speak in the participant's own
    voice, like the other answer options.
  - The welcome screen no longer says that only some people go on the map.
  - The Narrative stage's view that groups people by where they are from is named
    "Where people are from" instead of "Where people live", and its highlight is
    labelled "Same ethnic or cultural background" instead of the attribute's name.

- baf5ad7: In schema 9, a protocol can have dynamic attributes: attributes whose values are worked out during the interview from other attributes, contextual attributes, functions and rules. They can be shown in text, compared in rules and exported.

  **Dynamic attributes.** A node type, an edge type, the ego and the interview can each have dynamic attributes in the codebook, such as an age that is worked out from a date of birth. Each has a name, an optional description and a type: Text, Number, Boolean, Date or Categorical. A Text dynamic attribute of the interview can use the interview ID, the protocol name, another Text dynamic attribute of the interview, or a function that gives text, because the interview has no text attributes. A Text, Number or Date dynamic attribute has one value, or a different value in each of several cases, which are chosen by rules. A Boolean dynamic attribute is true when its rules are met. Rules choose the option of a Categorical dynamic attribute. A dynamic attribute is data and not wording, so its value is the same in every language. Words for participants belong in a node type's Label, in conditional text or in the labels of options. A dynamic attribute is created on the Codebook page, or with **Create dynamic attribute** in the **Attribute** list of a text field, and it can be deleted only while nothing uses it. Its description is shown in the codebook, in the **Attribute** list and in the printable summary, and participants never see it. A dynamic attribute cannot use itself, either directly or through others. A Text dynamic attribute can use an encrypted attribute. Its value is shown once the participant has entered their passphrase, and rules can test only whether it has an answer.

  **The interview in the codebook.** The Codebook page has an **Interview** section, for dynamic attributes that describe the whole interview, such as the number of people who were named. Every string that can show values can show them, and the dynamic attributes and Labels of every type can use them.

  **Functions.** Strings, dynamic attributes and rules can use functions, which are calculations that Network Canvas provides: **Find attribute**, **Number of nodes**, **Number of edges**, **First letters**, **Initials**, **Years since**, **Add**, **Subtract**, **Multiply**, **Divide** and **Average**. Values that Network Canvas supplies, such as **Node number** and **Today’s date**, are contextual attributes and not functions. The contextual attribute **Existing order** can be used only to sort. A calculation that needs a missing answer has no value. In a text field, a function is a pill that contains its parameters.

  **Rules.** The rules of skip logic, filters, conditional text and conditional sections can test dynamic attributes and functions, with the operators for their types. A rule about **Number of edges** can also test whether a node has the highest or the lowest number of edges among all the nodes of its type in the interview. Nodes that tie for the highest, or for the lowest, all match. No node matches when every node of the type has the same number. Sort rules can sort nodes by dynamic attributes and functions.

  **When values are worked out.** The value of a dynamic attribute follows the answers as they change. Skip logic is checked when the participant is about to reach a stage, and never while they are on it. Today’s date is the date on the participant's device, and is read again each time the participant moves to another stage. After an interview has finished, it is the date on which the interview finished.

  **Reviews by your own model.** The reference that Architect gives to a model that you provide for a protocol review describes dynamic attributes, functions and the rules that test them.

  **Pedigrees.** The Family Pedigree and Narrative Pedigree stages now show each person's Label, as other stages do. Until the participant leaves the stage, a person who has no name is labelled with the kinship words that will be saved as their name.

  **Exports.** Every dynamic attribute is exported with the attributes of its owner. The dynamic attributes of the interview are in the ego file, and in GraphML they are attributes of the graph. A Text dynamic attribute whose value comes from an encrypted answer is exported as `ENCRYPTED`. In exports, today's date is the date of the interview in UTC, which can differ by one day from the date that the participant saw.

  - `@codaco/protocol-validation`: a codebook can contain `interview`, and a node type, an edge type, the ego and the interview can have `dynamicAttributes`, `conditions` and `functions`. A dynamic attribute is `{ name, description?, type }`, with a `conditionId` for a Boolean and a `value` for the other types (`CodebookDynamicAttributeSchema`). Text names one as `<role>_dynamic_<id>`, or as `interview_dynamic_<id>` where it belongs to the interview. Rules gain the types `interview` and `function`. `functionRuleOperators` lists the operators with which a rule can compare the result of one function, which for `numberOfEdges` include `MOST` and `FEWEST`, and `FunctionRuleOperators` is the schema of the `operator` of a function rule: the operators of every other rule, and `MOST` and `FEWEST`. Use `functionRuleOperators` to find the operators that one function accepts. `definitionOwnersOf` lists the owners of dynamic attributes in a codebook, and `ownerDefinitionOf` gives what the codebook contains for one of them. `definitionReads`, `nameReads`, `readsReachedFrom` and `dynamicAttributesReading` list what the definitions of a codebook read, `findDynamicAttributeProblems` lists every problem with one dynamic attribute, and `RULE_SITES` says which rules each place can contain. `exportedAttributes`, which has its own entry point, `./exported-attributes`, lists the attributes that are written to one export file. `collectEntityTypeUses` lists everything that uses a node type or an edge type, including each function that reads one of its attributes or dynamic attributes, so that a type is deleted only while nothing uses it. `entityTypeWithAttributes` describes a type that has already been removed from the codebook, so that `collectEntityTypeUses` can still find its uses. `flatMapMessageNodes` replaces the nodes of a message structure (`messageStructure`), including those inside its versions.
  - `@codaco/network-query`: **Breaking:** rules are read against an interview, not only against a network. The signatures are now `filter(config, reads)(network)`, `getQuery(config)(reads)` and `isStageSkipped(skipLogic, reads)`, where `reads` is `{ interview, functions }`: the result of `createInterviewReads({ network, codebook, today, interviewValues })`, and the functions of the stage that contains the rules. `getRuleFunction` and `getSingleRuleFunction` are removed. New: `networkPanelNodes({ nodes, edges }, promptId, panelFilter, reads)`, which gives the nodes that a side panel lists, `filteredNetwork(network, filter, reads)`, which gives the network itself where there is no filter, `localCalendarDate`, which gives a date as `YYYY-MM-DD` in the device's time zone, and `localToday`, which gives the date now in the same way. `dynamicAttributeReading`, in the entry point `./label-reading`, gives the value of a dynamic attribute.
  - `@codaco/interview`: **Breaking:** `getLastAvailableAuthoredStageIndex` takes `(protocol, network, today, interviewValues)` instead of `(stages, network)`. `interviewDate(finishTime)` gives the date to pass as `today`. `Shell` takes `storedStep`, the step that the host has stored, for a host that opens the interview at another step.
  - `@codaco/network-exporters`: the values of dynamic attributes are worked out once for each interview, from its whole network. They need no additional export input.
  - `@codaco/protocol-utilities`: `SyntheticInterview` has `addDynamicAttribute(owner, definition)`, `addCondition(owner, condition)` and `addFunction(owner, use)`, and accepts rules about the interview and about functions. `GenerationConfig` has `interviewDate`, the date that Today's date and Years since read in rules. By default it is the supplied `today`, or the device's local date.
  - `@codaco/fresco-ui`: an item of the rich text editor's **Insert** menu takes a `group`, and the menu lists its items by group. The host gives the settings of a set of versions in `versions.settings`, and they open under the line that contains the versions. `form/fields/ArrayField/useRemovalConfirmation` is a new entry point, which asks the question that an `ArrayField` asks before it deletes a row. `Button` takes `wrap`, with which a label that is wider than its container wraps between its words instead of being cut short.
  - `@codaco/shared-consts`: `readOwnProperty` accepts an object or a key that is `undefined`, and gives `undefined` for it. New: `formatYmd`, which writes a year, a month and a day as `YYYY-MM-DD`, and `utcDate`, which gives midnight UTC on a date, also in a year before 100.

### Patch Changes

- 18a9704: Data tables are easier to use with a screen reader or the keyboard. Every table now has a name that is read out when you reach it, column headers say which column is sorted and in which direction, and the number of selected rows and the current page ("Page 2 of 5") are announced as they change. A table that is wider than its space can be scrolled with the keyboard. In `@codaco/fresco-ui`, `DataTable` accepts an `aria-label` or `aria-labelledby` to name the table and warns in development when it has neither, and a new `selectedCount` prop lets a table that keeps its own selection announce it.
- e223df4: A control inside an open accordion section now shows its whole keyboard focus
  ring. The ring was cut off on the left, right and bottom, for example on the
  fields under "Customize built-in wording" in Architect and on the options in
  an interview's Narrative legend. A section still clips its content while it
  opens and closes.
- 65d1d5d: The Sexual & Injection Risk Networks template and the development protocol now explain correctly what the participant's passphrase protects. Previously, both told participants that nobody else could read the encrypted names or labels. Encryption protects the saved and exported data, but the names and labels are shown on the screen during the interview, so an interviewer or anyone else who can see the screen can read them. If you created a protocol from this template, check the text of its "Welcome & Confidentiality" and "Create your private passphrase" stages.

  The development protocol now also encrypts the names of the people in its pedigree, so its Family Pedigree and Narrative Pedigree stages ask for the participant's passphrase.

- 50cc7c9: In the Family Pedigree, adding a sibling as an adopted child of the parents they share no longer asks whether they are a twin or who carried the pregnancy. Someone else carried them, so the parents who adopted them are recorded as not having carried them, and they are not anyone's twin. The twin question still appears when the participant was adopted by the same parents, since twins can be adopted together. If a parent who adopted someone is later changed to another kind of parent, the recorded answer that they did not carry the pregnancy is cleared and the question is asked again.
- bc7e02b: The Next button on Ego, per-person and per-connection forms now lights up as soon as every question has an answer, or once every required question is answered and the participant has scrolled to the end of the form. Answers already given, and an answer typed into the last question, now count without the participant first leaving the question.
- dea88af: Screen readers now announce whether each screen in the list of interview screens is selected. The current screen is selected.

  In Architect, when the resource library is used to choose a resource, screen readers now announce the resource that is already chosen as selected, and every other resource as not selected.

- 9f851e6: Network Canvas now supplies its own interview wording in Arabic. A schema 9
  protocol with Arabic as one of its languages shows Network Canvas's Arabic for
  every built-in text it does not reword: buttons, validation messages, the
  Family Pedigree's tools, questions and relationship words, the finish screen,
  and the answers for sex assigned at birth and the kinds of relationship.
  Architect writes the Arabic finish screen text and proposes stage names in
  Arabic, like the other supplied languages.

  In a right-to-left interview, a name drawn inside a person's symbol keeps its
  punctuation in place ("team-b!" no longer shows as "!team-b"), and the Family
  Pedigree's add buttons wrap a two-word relationship onto two lines inside the
  circle instead of running out of it.

  For developers: `SUPPLIED_LANGUAGES` includes `ar`, with
  `packages/interview/src/locales/wording/ar.json` and Arabic entries in the
  option-label, finish-text and stage-name tables. The Arabic was checked by
  blind back-translation and adversarial comparison, and waits for review by a
  native speaker.

- 28ff7c6: Text in Arabic, Persian, Urdu and other languages written in the Arabic script
  no longer has its letters pulled apart in Safari. Small labels and buttons use
  a little extra space between letters, and Safari put that space inside words,
  where the letters of this script must join. It showed wherever a protocol's
  text or the interface was in one of those languages, on an iPad in particular.
  Text in these languages now takes no letter-spacing.

  Arabic set in the monospace style, such as Interviewer's status line, is now
  drawn in Readex Pro like the rest of the page, in place of a wider system
  font.

  `@codaco/tailwind-config`: `--font-monospace` now reads `--monospace-font`,
  which the theme sets for `lang="ar"`; a theme of your own may set it too.

- 0c32e46: The “Copy API Key” button of a resource now says whether the key was copied.
- b0cd5a1: Links from Architect to the documentation go to the new address of each page.
- c0c8224: The space between the "Attribute" and "Shape for each value" fields in the "Map attribute to shape" section now matches the space between other fields. The same extra space has been removed from other parts of Architect, including the editor for an attribute's options and the dialog for choosing a resource.
- 552956e: Architect opens faster: the start screen loads first and the editor downloads
  in the background, so it is ready, and works offline, by the time you open a
  protocol.
- abcaee5: Names a researcher gives (stages, attributes, node and edge types, resources and the columns of a data file) now read in their own direction wherever Architect shows them, so a name in Arabic reads correctly in an English interface and an English name keeps its punctuation in place in Arabic. The printable protocol summary now names input controls, attribute types, the One-to-Many Dyad Census removal setting and map selection colours in the interface's language, instead of showing the protocol's internal keys.

  In `@codaco/fresco-ui`, `PresentationalText` accepts `{ text, dir: 'auto' }` for text in no recorded language, such as a name someone typed. A token pill's label, a `RichTextEditorToken`'s, a `RichTextInsertMenuItem`'s and a versions element's `summary` may now be `PresentationalText` (exported for pills as `TokenPillLabel`): a plain string is the interface's words, shown in the interface's language and direction even inside text in the protocol's language, and `{ text, dir: 'auto' }` is a name someone wrote, which reads in its own direction. `tokenPillLanguage` and `useTokenPillLanguage` give the `lang` and `dir` for such a label.

- 66da157: Status messages in the translation table, the protocol details card and the
  translation problem notes are now `<output>` elements, the new-stage
  capability filters are a `<fieldset>`, and the validation error dialog's
  scrollable message is a labelled `<section>`. Screen readers announce them as
  before.
- d38b1e4: The Node configuration section of the Per Alter Form, Categorical Bin, Ordinal Bin and Geospatial stage editors now says what the stage does with the chosen node type. Before, it said that these stages create nodes of the type, which they do not.
- b31f88d: On a Name Generator for Roster Data stage, the Attribute column of **Card display properties** and **Sortable properties** now uses the attribute picker, as other attribute settings do. An attribute that another row of the same list already uses is dimmed, and choosing it shows the reason. When the stage editor is too narrow for both columns of a row, the second column moves under the attribute.
- c20c816: A validation or skip rule you are editing is no longer lost when the codebook
  changes elsewhere while its editor is open. A resource's preview no longer
  shows the previous resource for a moment when you switch between resources.
  Status messages and grouped fields in the stage editors use native HTML
  elements, so screen readers announce them as before.
- a2c78b7: Architect's screen-reader-only text is now English in every language, and is marked `lang="en"` wherever that does not also mark translated text, so a screen reader reads it in an English voice. This covers the names of icon-only buttons, drag and resize handles, lists, toolbars and regions, visually hidden status text, and announcements such as undo, redo and stage moves. Visible text, placeholders and tooltips stay translated.

  `@codaco/app-i18n` adds `checkScreenReaderText` to its catalog guards. It reports an accessible name, description or value text that is given a translated message.

- 9ae0814: Buttons in Architect now have a consistent size. Every button in a section or a popover is small, and the buttons of dialogs, toolbars and the top bar keep their normal size. A button beside a text box or a select box is as tall as the box.

  When you edit the options of the gender identity attribute, the choice of kinship words is now labelled "Kinship words" on every option.

  `@codaco/fresco-ui` adds `ButtonSizeByContainer` and `ContainerButtonSize`, exported from `@codaco/fresco-ui/ContainerButtonSize`. An app that wraps its root in `ButtonSizeByContainer` gives a button without a `size` prop the size of its nearest container: small in a `Section`, a popover, a compact `ArrayField` or the settings of a rich text block, and medium in a dialog. Apps that do not use it are unchanged.

  `ContainerButtonSize` also exports `ButtonSizeByAction`. In an app that wraps its root in it, a dialog's buttons without a `size` prop are medium if their color is `primary` or `destructive`, and small otherwise. Icon buttons are always small. Buttons that this option or their container makes small, and the Add button of an `ArrayField`, are drawn in the default color instead of the primary color, so that they do not compete with the main action of the screen. The titles of sortable columns in `DataTableColumnHeader` and the close button of `DataTableFloatingBar` are now small, and the button that applies a column filter no longer has the primary color.

- a4ed200: Opening a stage editor no longer makes its content jump. Node types are no longer shown by their ids for a moment before their names appear, and a node type whose custom shape is still loading is shown with a loading spinner. The help buttons beside the section headings no longer push the sections down when they appear. In fresco-ui, a `Section` with a `headerAction` keeps the height of a small icon button in its title row.
- 43a407c: Opening Architect at an address it has no page for, such as a bookmark or restored tab for a page that no longer exists, now shows the start screen instead of a blank page. An unknown address inside an open protocol now shows the protocol's Stages page.
- 21f7006: When a schema 8 protocol cannot be migrated because something that schema 9
  requires is empty in it, such as a prompt, an option value or an attribute
  name, Architect now says so. It lists each problem with the stage and prompt,
  or the type, attribute and option, where the problem is. Correct them in the
  version of Architect that was used to make the protocol, then open the
  protocol again. Nothing is saved.
- 84cd431: The dialogs for creating and editing node types, edge types and the participant's attributes are wider.
- 8e9737e: In Architect's lists of attributes, the heading of each node or edge, and the **Ego** and **Interview** headings, are now larger than the headings of the groups below them. A node's **label** is listed first, before its attributes, and **Interview** now has groups of its own. The headings of the groups have more space above and below them. In the settings of the **Number of nodes** function, each node type is now shown with its own shape and color instead of as a categorical attribute.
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

- 97fa878: Category and ordinal bin labels now resize when their bin does. Before, a bin that changed size while the window stayed the same kept its label at the old size, which could cut off the end of the text.
- d64bc8c: Buttons without a chosen colour now take their text colour from the area around
  them and a fill close to that area's background, so they stay readable on any
  background. In a family pedigree interview, the buttons in the progress list
  are now in the primary colour. In a narrative interview, the button that opens
  the list of presets now looks like the selected button in every other toolbar
  while the list is open.

  In `@codaco/fresco-ui`, the `dynamic` colour of `Button` and `IconButton` is
  removed because `default` now behaves the same way: leave out `color` where you
  passed `color="dynamic"`. A `link` button keeps the link colour; give it the
  `text-current` class to match the text around it.

- 1e6448f: Sociogram, Narrative and Network Composer stages use less battery. The lines between people and the shaded group areas are now redrawn only when someone moves, instead of on every frame for as long as the stage is open.
- 4df3238: When a category opens on a categorical bin stage, its circle now changes smoothly into the rounded panel, and the panel changes smoothly back into a circle when it closes. Before, the corners changed shape at once while the bin moved and resized.
- 9aa1374: The burst of coloured dots that celebrates a completed task is now hidden from screen readers, which have nothing to read in it.
- c97571a: The prompt tips of the Dyad Census, One-to-Many Dyad Census and Tie-Strength
  Census editors no longer ask researchers to refer to "these two people". Each
  tip now says which nodes the participant sees, and how to show their labels in
  the question with the "First node: label", "Second node: label" or "label"
  entries of the **Attribute** menu in the toolbar. The Tie-Strength Census tip also asks for a
  prompt that every point of the scale, and the decline response, answers
  sensibly, in place of a yes-or-no question. The tips are translated into every
  Architect language.

  The sample protocol now uses piped text: its University Per Alter Form names
  the university in both questions, and its Classmates Dyad Census names the two
  classmates in its prompt.

- 9ac5cd2: Three attribute icons are easier to recognize at small sizes. The icon for location attributes is a map pin without the map behind it, the icon for scalar attributes has thicker lines, and the icon for number attributes is larger.
- 983cc80: Renaming an attribute on the Codebook page now refuses a name for the same reasons, and in the same words, as the attribute editors inside a stage. A name made only of spaces is now refused as missing.
- cea5e81: `ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together. A compact list has no frame of its own, so its rows sit directly on the surface behind the list. Each row has the same accent background as the rows of any other list, but no shadow. The message that is shown when the list is empty has only a little padding. The component that draws an item also receives `onDiscard`, which removes the item at once, without a confirmation, and moves focus to the add button.

  In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space.

  The options of a categorical or ordinal attribute are now listed and edited in the same "Options" section everywhere: in the settings of a form field, in a prompt, and in the attribute editor of the codebook. Each option is shown on one compact row, and options can also be put in another order in the attribute editor. The button that deletes an option is on its row. While an option is being edited, its fields and the buttons that cancel or finish the change are on one line where there is enough room for them, and on several lines where there is not. Cancelling, or pressing Escape, restores the option as it was. If the option has just been added, it is removed.

- 24c3716: On the Network Composer, the names of groups now show their formatting in the Groups list and on the buttons that add selected people to a group. Bold and italic text appear as formatted, and characters such as `<`, `&` and `'` appear as typed.
- cd874c1: On a Network Composer stage, turning on automatic layout can now be undone, which puts everyone back where they were placed by hand. Turning automatic layout off keeps everyone where they are shown, and moving someone while it is on no longer adds an undo step that does nothing.
- d179c39: A date field now shows the keyboard focus ring in Safari. It showed none
  there, whether or not the date had an error, so someone moving through a form
  with the keyboard could not see when they had reached a date question. Other
  browsers already showed the ring.
- 97933ea: The published apps no longer include the Development protocol, a test protocol that only developers can open. Its media files, including a 24 MB video, were copied into every release even though nobody could use them there.
- 54a4f0d: Areas that accept dragged items now remove their event listeners when they are disabled or removed from the page. Previously, some of these listeners stayed behind, and more were added each time that an area was enabled again or renamed, so the position of the area was measured more often than necessary during a drag. In `@codaco/fresco-ui`, the position that is stored for a drop target is now also updated after scrolling or resizing when the target was disabled at first.
- 5669fa1: Menu, select and combobox items now have a small gap between them, so a run of checked or selected items no longer merges into one block.
- 5d177a3: On the Ego form, the button that tells the participant there are more questions below now floats over the bottom of the form. The form no longer gets shorter when the button appears, so the scroll bar and the faded edge stay where they are. The button is now round and white, with chevrons that move downwards, and it disappears as soon as the participant scrolls.
- 32e9d32: Deleting an Anonymisation stage no longer turns off the encryption of your attributes while the protocol still has another Anonymisation stage. Previously, Architect marked every attribute as not encrypted, without a message, although participants were still asked for a passphrase. The attributes now stop being encrypted only when you delete the last Anonymisation stage. If you deleted one of several Anonymisation stages in an earlier version, open the remaining stage and check which attributes are selected under **Encrypted attributes**.
- 75b5fc4: During an interview, and in the preview in Architect, pressing Escape now cancels a drag that was started with a mouse, a finger or a pen. A node that was dragged from a list or from the drawer returns to its place, and nothing is recorded. A node that is already on the canvas stays where it was when Escape was pressed. Before, Escape cancelled only a drag that was started from the keyboard.
- d37caeb: Network Canvas now uses its built-in wording, such as button labels and the
  closing screen, only for a language it has that wording in. A protocol in
  Mexican Spanish is no longer given Spain's Spanish wording as its own, and a
  default language Network Canvas has no wording in no longer gets English
  wording recorded as that language.

  - `suppliedTextFor` matches the same language only. `SUPPLIED_LANGUAGES` lists
    the languages Network Canvas has wording in, and each is written for the
    region CLDR assumes for it (its English is American English, its Spanish is
    Spain's, its Traditional Chinese is Taiwan's), so `en-US`, `es-ES`, `zh-TW`
    and `pt` count as `en`, `es`, `zh-Hant` and `pt-BR`.
    `hasSuppliedWording(locale)` says whether a language is one of them, and
    `suppliedBaseLanguage(locale)` gives the one a variant for another region
    belongs to (es-MX to es, en-GB to en, zh-HK to zh-Hant).
  - Built-in wording may hold no text while a protocol is being written. A
    protocol leaving its editor (`validateProtocol` without `draft`) must have
    words in its default language for every built-in text it shows, counting
    Network Canvas's own wording for that language: each text without them is a
    `BUILT_IN_WORDING_MISSING` issue (`findBuiltInWordingProblems`). The check
    that a text has at least one translation now runs over the whole protocol and
    leaves built-in wording out.
  - `defaultFinishSessionFields` takes the localization declaration rather than
    a list of languages.
  - The interview no longer formats a language without built-in wording with
    English plural rules, and shows the catalog wording for interface text that
    holds no translation at all.
  - When a researcher adds a regional variant of a language Network Canvas has
    wording in, or creates a protocol in one, Architect asks whether to also add
    that language. Participants using the variant then see Network Canvas's
    wording in that language wherever the variant has no text of its own; it is
    never made the default. While the default language has no built-in wording, the stage list
    says so, links to the wording to translate, and the protocol can't be
    downloaded.
  - While the default language has no built-in wording, a stage editor's
    "Customize built-in wording" section is always shown, with no switch:
    there is no Network Canvas wording to put back, and the researcher writes
    it.
  - The Sample Protocol, the templates and the development protocol are tagged
    English (`en`) rather than American English (`en-US`).

- a9b0214: A rule that checks whether an attribute **exists** now checks whether the attribute has been answered, in the same way as the check for a required question. Text that is empty or contains only spaces, and a categorical answer with no options selected, count as not answered. An answer of 0 or "no" counts as an answer. Previously, skip logic and filters counted an answer that the participant typed and then deleted as an answer, because it was saved as empty text. The same check applies to interviews saved before this change, so the empty answers that they contain now count as not answered.

  When a participant deletes an answer before submitting a form, the form now saves no answer to that question, instead of empty text.

  In Architect, the rules of skip logic and filters now offer **exists** and **does not exist** for an attribute, as well as the comparisons for its type.

- e28359f: Leaving or finishing an interview now waits until the latest answers have been
  saved. If saving them fails (for example, because the connection dropped), the
  interview stays open and the confirmation explains that the answers could not
  be saved, so the participant can try again. Previously the interview closed or
  finished anyway, and the answers given since the last save could be lost.
- 671b1cc: The Family Pedigree's completeness ring now uses the shared progress ring, and no longer animates as it fills when the participant's device asks for reduced motion.
- b6c19d5: The stage editor section that narrows which people and relationships a stage works with is now called **Filter network** (it was **Stage filter**), in every language Architect offers.
- e19212d: The French interface now follows the shared French glossary: name interpreters are "interpréteurs de noms", piped text is "texte dynamique", Fresco's analytics setting speaks of "statistiques d’utilisation" as Interviewer does, interface names appear as proper names in guillemets (« Arbre généalogique », « Information », « Narration »), the Anonymisation interface is described as encrypting attributes, and a no-break space now keeps punctuation such as ":" and "?" from wrapping onto a new line.
- ac486db: Previewing a GeoJSON map file no longer fails when one of its features has no properties. The table now lists the properties of the features that have them.
- b42f631: Making the last line of a rich text field a heading no longer leaves an empty line under it. Press Enter at the end of the heading to carry on writing below it.
- 9483e9e: An inline field, such as a switch beside its label, is now drawn on one row when its container is at least 20rem wide. Previously, the container had to be at least 32rem wide. In Architect, the switches that style an answer of a Boolean attribute as negative are now beside their labels, including in the settings of a form field.
- b12b0fa: Some interface labels and messages are reworded. In Architect, the "Interview text" group on the Languages page and the "Interview text" section of the printable protocol summary are now called "Interview wording". The message shown when a translatable string has not been translated into a language yet now says "will see the English wording" (or the name of another fallback language) instead of "will see the English text". In the "Customize built-in wording" section of the Network Composer stage editor, "Warning about an overtaken edit" is now "Warning about an edit that was replaced by an undo or redo". The Spanish, French, Italian, Dutch and Brazilian Portuguese translations no longer call the wording of a stage "texts": the change is in the note above the wording that every stage of one type shows, and (except in Dutch) in the dialog that asks whether to switch off a stage's wording section.
- 5b94aea: In an interview in any language other than English:

  - Close buttons on dialogs no longer show an English "Close" tooltip.
  - The quick-add button no longer shows an English tooltip, and a name being typed into it is shown in the interview's language, so an Arabic name gets the Arabic typeface.
  - Names and details on roster cards read in their own direction, so a Latin name keeps its punctuation in place in an Arabic interview.

  Both buttons that add a person are named for screen readers from the icon of the person's type, such as "Add a place", or "Add" for an icon that does not say what it adds. The form's button was "Add a person" whatever the icon, and the quick-add button had no name with such an icon.

- db8a2af: The interview shows less built-in text, and some of it reads more
  consistently:

  - In Family Pedigree, the answers to the sex assigned at birth question and
    the kinds of parent a participant chooses from now show the labels the
    protocol's codebook gives them, so a researcher can reword and translate
    them like any other protocol text. The choice of a biological parent who
    carried the pregnancy uses the protocol's label for a biological parent.
    Since participants choose from these answers, none of their labels may be
    blank. Architect fills those labels in for each of the protocol's
    languages that Network Canvas has wording for, when the attribute is
    created and when a language is added, and gives a default language it has
    no wording for the English labels. The supplied English label for a donor
    is now "Egg or sperm donor".
  - When a researcher adds a language, text Network Canvas supplies (the
    finish screen's text and name and the Family Pedigree answer labels) gets
    its wording in that language wherever it has no translation there, even
    where the researcher has reworded it in another language. When a researcher
    changes the language a protocol's text is recorded as, each translation
    that is still Network Canvas's wording becomes its wording for the language
    chosen, so a protocol upgraded as English and corrected to German reads the
    German text, while text the researcher wrote keeps their words.
  - The button that confirms finishing the interview says "Finish", like the
    button that opens the confirmation.
  - Several buttons and messages now use one wording instead of two: "Pause
    automatic layout" and "Resume automatic layout" on the Sociogram, "Enter
    your passphrase" in Family Pedigree, "Zoom in" and "Zoom out", "Nothing
    matched your search term." on the Geospatial search, and the same Cancel,
    Save, Back, No and loading text the rest of the interview uses.
  - The debug-information button no longer repeats its own label as a tooltip.
  - A stage name made only of spaces is no longer valid, so the interview never
    needs a name of its own for an unnamed stage.
  - `ResizableFlexPanel` breakpoints no longer take a `label`, which nothing
    read. A caller that passes one must remove it.

- a44b7cb: Status messages, the navigation bar and the pedigree regions now use native
  HTML elements (`<output>`, `<nav>` and `<section>`) in place of ARIA roles on
  generic elements, so assistive technology reports them as before without
  relying on the role. The stand-in location search, used when no map key is
  set, now links its search box to its suggestion list. Audio items no longer
  carry an empty captions track.
- 12ef71f: An interview in a right-to-left language, such as Arabic, now lays out its
  stages from the right. The panel for adding a relative to a pedigree, and the
  panel for a person's details in the Network Composer, open from the left
  and are swiped away to the left; the arrow keys and the drag that resize the
  composer's panel follow. The button that adds a person, the preset controls on
  a Narrative stage and the controls over a map sit on the mirrored side, and
  arrows that mean "next" or "continue" point the way reading goes. A pedigree
  is drawn the same way round in every language, so the buttons that add a
  relative stay where they were, and the arrow keys move between them as they
  are drawn.
- a14e7a6: The new `@codaco/interview/stage-availability` entry point exports `buildStageAvailabilityMap`, which tells a host which stages are passed over during an interview with a given network, without loading the interview's React code. `buildStageAvailabilityMap(protocol, network, today, interviewValues)` takes the protocol's `stages` and `codebook`, today's date in the interview, which `interviewDate` gives, and the interview's ID, protocol name and language. The main entry point exports `interviewLanguageAtOpening`, which gives the language in which an interview opens in the same tab. The entry point also exports `interviewDate` and `getLastAvailableAuthoredStageIndex`.
- 362070b: Numbers, lists, coordinates and alphabetical order inside an interview now
  follow the language the participant is reading the protocol in, even when the
  interface itself is in another language. A participant reading a protocol in
  German sees `1.234,5`, a list as "a, b und c", and names sorted by German
  rules, rather than English formats and the browser's default order. Form
  fields in the interview follow it too: a date picker names its months, and a
  scale writes its value, in the protocol's language. Sentences the interface
  speaks, such as validation messages, stay in the interface language.

  On a roster card, an empty value or empty list now reads "No value" in the
  interface language (translated for every interface language) instead of a bare
  dash, and numbers, lists and locations are formatted for the protocol language.

  `@codaco/fresco-ui`: `Collection` takes a `sortLocale` prop (and
  `createCollectionSorter` a `locale` argument) to choose the language text is
  ordered in. Without it, `Collection` orders text in the interface language
  instead of the browser's default. `ContentLocaleProvider`
  (`@codaco/fresco-ui/form/ContentLocale`) names the language form fields write
  their values in; without one they use the interface language.

- fdae501: A field with an error now shows the keyboard focus ring like any other field.
  Text inputs, text areas and native drop-downs with an error showed no ring at
  all, so someone moving through a form with the keyboard could not see which
  field they were in; styled drop-downs, comboboxes and the icon picker showed
  the browser's own outline instead of the usual ring. The red error border
  stays.
- b2fbf5b: Architect keeps the blank lines that you add in the text editor. Previously, a blank line between two paragraphs was removed when the text was saved, so the stage did not show as changed and the line was missing during the interview. A blank line is kept wherever there is text, a field, a file or a conditional section both before and after it. Blank lines at the very start or end of the text are still removed.

  In `@codaco/protocol-validation`, `BLANK_LINE_MARKDOWN` is the markdown of a blank line, and `isBlankMarkdown` tests whether markdown contains nothing but blank lines and white space.

- a441dc8: The menu of kinship words for each gender identity option now shows a long answer on more than one line instead of cutting it off.
- 3cf9f81: In a protocol with several languages, the button that opens the language menu of a field now contains the **Default** badge and the number of missing translations, so that they are on one line. In lists whose rows have an attribute and a label, such as **Card display properties** and **Sortable properties**, the label is now below the attribute when the protocol has several languages.
- 1e0625d: The Add languages dialog now names the languages you have chosen, rather than
  only counting them. When the names do not fit the field, it shows as many as
  fit and counts the rest, such as "English, Spanish, and 4 others".
- d070046: The language picker no longer shows an "Interface language" heading above its list of languages. The list opens straight onto the languages (with the search box first when there is one), and screen readers still announce the picker as "Interface language".
- a0b3db7: On the Languages page, the pencil in a language's row now opens the translation
  table on that language, beside the default language, so its translations can be
  written and changed there. Changing which language a row is (for translations
  recorded under the wrong language) moved to its own two-way arrows button.
- 8139734: The language menu above translatable text now takes its text colour from the surface it sits on, so it stays readable on dark and coloured backgrounds.
- 3af50e5: Popovers, menus, tooltips and the language picker keep their content inside their rounded corners, so a scroll fade or highlighted row no longer spills past the curve. The pointer on these popups is slimmer and joins the popup's border cleanly, including on tooltips shown beside their trigger.
- 3342763: A long stage name with no spaces, such as a web address, no longer runs out of
  its place. In the interview's stage menu on a phone it now breaks onto a second
  line and ends with an ellipsis. In Architect it now wraps in the translation
  table and in the protocol summary, including when printed.
- 1d2b623: Architect's fields for wording that runs to a sentence or more, such as the
  message a Finish Screen shows when finishing fails, now wrap onto more lines
  as the text grows, instead of hiding the end of it past the edge of a
  one-line box. This covers the Finish Screen's confirmation question and
  failure message, the Family Pedigree's hints and descriptions, the notices and
  error messages on name generator, bin, geospatial and network composer
  stages, and an image or video's description.

  The guidance under a Family Pedigree's name question can now be formatted in
  bold or italics, like a form field's hint, which it is shown as.

- 4480267: The Geospatial stage now picks the map's label language and place search's
  language with Network Canvas's own locale negotiation: Mapbox's languages are
  matched against the participant's interview language, then their browser's
  languages. Only a fit in one of the participant's own languages counts, so a
  participant reading Afrikaans never sees the map labelled in Dutch (or
  Belarusian in Russian) unless they also listed that language. With no fit,
  the map shows each place's local name, and search uses English.
- 9813a06: Three changes to how the Narrative Pedigree handles an X-linked recessive condition.

  When a stage shows possible statuses, the children of a woman recorded as affected are now marked: her daughters may carry the condition and her sons may develop it, and this continues down through her daughters. A child whose sex is uncertain is left unmarked. Before, her children were only marked when her own mother had been worked out to carry or possibly carry the condition, so the result depended on which other relatives had been recorded. On its own, her being affected adds nothing about her parents.

  A woman who is not affected is now shown as carrying the condition when it appears on two sides of her. A side is the line of one of her children or her mother's family. Two affected sons are one example. Others pair an affected son, or an affected grandson through a daughter, with an affected mother, a mother who carries the condition, an affected brother who shares her mother, an affected sister who shares her mother and whose father is recorded, or an affected maternal uncle. Before, only two affected sons, or an affected son with an affected brother who shares her mother, had this effect. The sides count only when no one man could account for all of them through his daughters, so daughters by the same father give nothing on their own, and a daughter with no recorded father may be the daughter of any man recorded as the father of her mother's children. A female's line counts only when neither her father nor any man who may be her father is affected, and an affected female whose father is not recorded counts for nothing and ends her line. Both conditions apply to every female the line passes through, whether a daughter, a sister, an aunt or a niece. The women between her and those relatives are judged the same way, so with an affected maternal uncle her mother and grandmother are shown as carrying it too unless her father or her mother's father is affected, while the mother of two sisters by one father, or of one sister by a recorded father and one with no recorded father, is not marked on their lines alone. Only biological and donor links count.

  When a woman who carries the condition is focused and her father is affected, the highlighted path now runs only through her father, even when her mother is also affected. If she is herself affected, the path still runs through both parents.

- 0912a1f: In the Narrative Pedigree, the highlighted line for a focused person no longer has gaps where it meets a dimmed line: where it turns at a line that carries on, or where a relative's dimmed line joins it. Every dimmed line is now drawn underneath the highlighted ones, in the interview and in saved snapshots.
- 34e9455: When a Narrative Pedigree stage shows possible statuses for an X-linked recessive condition, the possible-carrier status now climbs the mother's line for as many generations as the pedigree records. Above the mother of an affected male, and above every woman shown as carrying the condition, her mother and the sisters who share her mother may carry it and the brothers who share her mother may develop it, and the same applies again from her mother. Before, only the mother, maternal grandmother, maternal aunts and maternal uncles of an affected male were marked, so a woman three or more generations above the affected males could have no status even when two of her daughters were shown as carrying the condition.

  The climb stops above a woman who is not affected and whose recorded father is affected, because his X accounts for hers. Her mother was marked before when the woman had an affected son, and is no longer marked.

- 3d1b535: In the Narrative Pedigree, the button that clears the focus on a person now sits in the toolbar instead of above it, and the toolbar's labels use smaller text.
- 8eaeab2: The usage analytics for the Narrative interface now count a change to a preset only when someone makes one. Previously, the `narrative_preset_updated` event was also sent each time that a Narrative stage was opened, and again when switching to another preset restored the highlight, groups or links that had been changed. As a result, earlier totals for this event are too high.
- 935d2c2: When a button appears in or disappears from the interview's navigation bar, it now grows in or shrinks away, and the other buttons and the progress bar move smoothly to their new places, as the buttons on a segmented toolbar do. When the bar first appears, its buttons fade in once the bar is in place, and every button on the bar now has the same small space around it. The exit, text size and language buttons are one size smaller than Back and Next. In `@codaco/fresco-ui`, `LocaleSwitcher` accepts `inline-start` and `inline-end` as its `side`, so a popover beside a side rail opens on the correct side in either reading direction.
- 2c1d478: A new stage's suggested name is now selected when you click into it, so typing replaces it instead of landing in the middle of it. Cancelling a new stage you have not changed now closes it without asking whether to discard changes.
- fac582d: Usage and error reports from interviews in Fresco and Interviewer, and from the analytics client that `@codaco/interview` creates, no longer include the time zone of the device, because it shows roughly where a participant is. `@codaco/shared-consts` exports `POSTHOG_LOCATION_PROPERTIES` and `POSTHOG_RESEARCHER_PAGE_HEADER` for this. Architect's own reports have not changed.

  While analytics are enabled, reports from Fresco's researcher pages now let PostHog receive the researcher's IP address and work out an approximate location from it. Interview and onboarding pages never do.

- 5dda5bb: When the drawer of people still to place (on bin stages and the sociogram) is
  closed, it is a button in the centre of the bottom row. The button shows the
  first few people in the drawer in the colour and shape of their node type, the
  number of people left and an upward chevron. When the participant selects the
  button, it grows into the open drawer, which has a close button on its corner.
  On the sociogram the open drawer is on top of the canvas, on the Ordinal Bin
  it slightly overlaps the bins, and on the Categorical Bin the bins move up to
  make room for it. The open drawer shows up to three and a half people, and the
  participant scrolls to see the others. When a stage starts, the drawer comes on
  screen closed, pauses, and then opens. When the participant leaves the stage, the drawer
  fades out with it. While the participant is dragging a person out of the drawer,
  they can still put that person back. When the last person is placed, the drawer
  closes and then leaves by the bottom of the screen. On the sociogram it comes back when the participant drags a placed person, and it opens
  while that person is over it. It also comes back when the participant returns a
  person with Delete or Backspace. Screen readers
  still announce how many people are left. On bin stages where people are placed by tapping, the drawer
  stays open and has no close button, so the person being placed is always in
  view.

  `@codaco/fresco-ui` adds `NodeDropAnimation`, a decorative loop of a pointer
  bringing a node down into a drop zone, for empty drop targets. `useDropTarget`
  accepts `acceptsReturns`, which lets an item that was dragged out of a drop
  target be put back into it.

- c34db26: Node labels are easier to read. The node colors are adjusted, most of them darker, so their white labels stand out: all eight node colors now meet the WCAG AA contrast ratio of 4.5:1 for text, and the lighter half of each node stands out at 3:1 against the interview background. Nodes keep their two-tone diagonal.

  The node colors in the default and interview themes (`--node-1` to `--node-8`) are now derived from the brand colors rather than equal to them. The brand color Neon Coral is slightly lighter and less saturated, and Mustard, Neon Carrot, Sea Serpent, Kiwi and Paradise Pink shift in hue, so edge, ordinal and categorical colors, the destructive and warning colors, the loading spinner, Background Creator's color swatches, and generated background patterns built from them change color slightly too.

  In Architect, a read-only shape picker now tells assistive technology that its shapes are unavailable, matching the read-only type picker.

- 3df528b: The pointer now shows the "not allowed" cursor over a disabled `Node` in `@codaco/fresco-ui`, so a node still looks unavailable when its custom shape is drawn in greys or fixed colours. The class that draws a disabled node is exported as `NODE_UNAVAILABLE_CLASS`.

  In an interview, the nodes that cannot be tapped during a Sociogram task, and the people who cannot be chosen in a Family Pedigree, use the same class and show the same cursor.

- 2d174b5: The validation rules **Minimum selection** and **Maximum selection** are now called **Minimum number selected** and **Maximum number selected**.
- c9d86ee: Every list of attributes in Architect now shows the attributes that cannot be used in the same way: they are dimmed in their place among the others, and choosing one shows the reason. The lists of values that can be inserted into text, and the list in the **Data file columns** table of a roster, now work in this way too. In that table, you can also search the list, and create an attribute with a name that you type. You can choose an attribute of any type that can store every value in the column. When you create an attribute, you choose its type from the types that can store the column, and a new categorical or ordinal attribute starts with an option for each different value in the column. The **Searchable attributes** and **Encrypted attributes** settings now show the type of each attribute beside its name. The type of an existing attribute can no longer be changed in the table. The sentence that counted the mapped columns has been removed.
- faa4a73: On a touch screen, a node in a list that scrolls now shows the same feedback whenever a press on it is held still for a moment. Before, the feedback appeared only when holding the press would show the node's full label. It did not appear when holding the press let the node be dragged in the direction in which the list scrolls.

  On a Sociogram stage where the participant positions nodes, a node that has already been placed can now be picked up from the keyboard with Ctrl+D or Alt+Space, in the same way as a node in the drawer. The arrow keys then move between the places where the node can be dropped, and Enter or Space drops it. Dropping it on the drawer puts it back in the drawer. When the node has not been picked up, the arrow keys still move it on the canvas, and Delete or Backspace still puts it back in the drawer.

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

- 4ad6198: On the One-To-Many Dyad Census stage, the nodes in the list can no longer be dragged. Before, a participant could pick one up and move it, although dropping it did nothing.

  The list of nodes now works in the same way as other lists in which several items can be selected. Tapping a node, or pressing Space or Enter while the node has focus, creates or removes the edge between that node and the focal node. Before, pressing Enter had no effect. Holding down Shift while tapping a node, or while pressing an arrow key, extends the selection to a range of nodes and creates an edge to each node in the range. Pressing Ctrl+A (Cmd+A on a Mac) creates an edge between the focal node and every node listed, and pressing Escape removes those edges. Edges to nodes that are not listed, such as nodes that were removed from the list after they were considered, are not changed.

  Screen readers now announce that several nodes can be selected, and announce each node as selected or not selected. A node is selected while there is an edge between it and the focal node. Holding down Space or Enter creates or removes the edge only once. When the full label of a node is shown, pressing Escape closes the label and does not remove any edges.

  The stage now looks like the Per Alter Form stage. The focal node is shown above a card that contains the list of nodes, and it is joined to the card in the same way as the node on the Per Alter Form stage. The card fills the rest of the area below the focal node, and the list scrolls inside the card. When the participant moves to the next focal node, the list stays in place and only the selected nodes change. If the next focal node is in the list, it moves from the list to its place above the card, and the previous focal node moves back into the list. Otherwise, the previous focal node shrinks and fades out, and the next one moves into place along the top edge of the card. The label of a node that moves between the list and the place above the card keeps the same line breaks in both places. Nodes that are added to the list grow into place, and nodes that are removed from the list shrink and fade out. When the device is set to reduce motion, nodes fade in and out instead of moving.

- 4ce6d84: Only one tooltip is shown at a time. Previously, when the pointer moved quickly along a toolbar, the tooltips of the controls that it had left stayed on the screen for a moment beside the new one.

  In `@codaco/fresco-ui`, `RichTextEditor` and `AppUpdateIndicator` no longer render a `TooltipProvider` of their own. Render one `TooltipProvider` at the root of your app, so that a tooltip that opens closes any other tooltip on the page.

- 77264fa: An Ordinal Bin prompt now warns about having too many bins only beyond six, matching the documented guidance, instead of beyond five. A six-point scale no longer raises the warning.
- 51d36af: A rule about the participant in the filter of a Name Generator side panel now works. Such a panel lists people from the interview's own network, and the rule keeps or removes all of them: when all rules must match, the panel lists nobody unless the participant matches the rule, and when any rule can match, the panel lists everyone when the participant matches it. The interview used to ignore these rules.

  A side panel that lists the rows of a data file cannot use a rule about the participant, and protocol validation now refuses one there. When a schema 8 protocol is migrated, these rules are removed from such panels and from the filters of stages, where the interview always ignored them. The other rules of the filter and its join are kept. A filter whose rules were all about the participant is removed, so it no longer limits whom its stage or side panel shows. Under schema 8 such a filter showed everyone if its rules were joined with `AND`, and no one otherwise, so it now shows everyone in both cases.

  - `@codaco/network-query`: `filter` tests ego rules against the network's `ego`.

- 277c544: On the Family Pedigree, the buttons that add a relative no longer flash
  shortly after they appear when the pointer rests on a person in Safari and
  Firefox.
- ef8d925: In a family pedigree, the birth parents of someone who was adopted away from
  them no longer count as the people who raised them; a birth parent whose
  partner adopted the child, as in a step-parent adoption, still does. An unnamed birth father of the
  participant's adopted partner is now shown as "Daniel’s Biological father"
  rather than "Father-in-law", and his relationship to the participant is
  recorded as another relative rather than a parent-in-law. The same holds for
  every step and in-law tie, such as a birth parent's partner or an adopted-out
  child's partner.

  Such an unnamed birth parent is now called "Biological mother" or
  "Biological father", beside the adoptive parents, wherever
  their gender identity is known.

- e6fedd4: In the Family Pedigree stage editor, the words of the completeness checklist moved from the completeness settings to the participant wording section, as its last group, "Completeness checklist". The group is shown only while the stage has a completeness requirement. Its labels now say which part of the checklist each box holds, such as "Missing parents item" and "No children button".
- 7955bc8: The labels and hints of the Family Pedigree stage editor have been rewritten to say more clearly what each setting does. The section "Person attributes" is now "Person configuration", "Relationships" is now "Relationship configuration", and "Symbols" is now "Map node shape".
- 7d2293b: The Family Pedigree asks fewer questions whose answer it already knows:

  - Adding an adopted child or an adoptive parent no longer asks who carried the pregnancy; the adoptive parent is recorded as not having carried it. A parent who did carry it can still be recorded from their panel.
  - Someone born to a couple is no longer offered as the twin of a child they adopted, whichever of the two is added, and the person panel's twin list leaves them out too.
  - When two twins cannot be identical, the sibling form offers only "No" or "Yes, fraternal", and the person panel records them as fraternal without asking. In the sibling form that is when they differ in sex at birth or do not share both genetic parents; in the person panel, where answering identical brings the twins' genetic parents into line, it is when they differ in sex at birth or their parents cannot be brought into line. The question returns, unanswered, if a change makes identical twins possible again.
  - A new twin is recorded as carried by whoever carried their twin, without being asked. If the twin answer is changed to "No", the question comes back.
  - The twin question appears only once the new sibling shares whoever carried the participant.
  - When adding a parent, the question about their partner waits until the kind of parent is chosen.

- df1708b: In the Family Pedigree and the Narrative Pedigree, Show the whole family (and every automatic reset of the view) now zooms in as far as the family fits, up to a fifth larger than its natural size, instead of stopping at its natural size.
  The Family Pedigree no longer keeps empty room around the family for the add-relative buttons, so the family fills the space between the prompt and the toolbar.
- af48c8c: In the Family Pedigree stage editor, the name attribute's validation no longer offers the "Required" rule. The interview gives every family member a name, either the one the participant types or a label generated from their relationship to the participant, so the rule could never apply. A rule already set on the attribute can still be switched off there.
- e31a3c9: In the Family Pedigree, more answers saved by mistake can now be corrected without deleting anyone. The newest answer wins:

  - Recording, when adding a parent or connecting two people, that someone carried the pregnancy (a Surrogate included) is no longer unavailable when another parent is recorded as having carried it. That parent is left with nothing recorded about carrying.
  - Choosing a biological parent or donor while a biological parent with the same sex at birth is recorded is no longer unavailable. The form asks what kind of parent they are instead.
  - Answering that two twins are identical gives both of them the same biological parents and donors, where that is possible.

  A hint under the answer says what choosing it will change, and Undo reverses it once saved. The question about a parent's kind now reads "What kind of parent is Julie to you?" instead of "Julie is your…". The stage wording gains `carrierReplaced`, `geneticParentReplaced` and `identicalTwinSharesParents`.

- ab9a884: In the Family Pedigree, a sex at birth saved by mistake can now be corrected from the person's own panel. Previously a parent recorded as having carried the pregnancy could not be changed to male, and a genetic parent could not be given the same sex at birth as the other genetic parent, so swapping two parents' answers meant changing a relationship first. Now the newest answer wins: every sex at birth stays available, and saving one that contradicts another record clears that record so it can be answered again. The record that the person carried a pregnancy is removed, and the other genetic parent's sex at birth is cleared. The hint under the field says what saving will change before the participant saves, and Undo reverses it. Only a surrogate still cannot be recorded as male. The stage wording `unavailableSameSexAsCoParent` is replaced by `sexChangeClearsCoParentSex` and `sexChangeEndsCarrying`, and `unavailableCarried` now applies only to surrogates.
- 014feb9: In the Family Pedigree stage editor, the descriptions of the nomination prompts and of the additional person fields have been rewritten.
- 3c5d750: The Family Pedigree's person panel asks "Who carried the pregnancy?" once, as the add forms do, instead of asking whether each parent carried it. The participant chooses one of the parents who could have, or "Someone else, or I don’t know". Choosing another parent moves the answer to them. Choosing "Someone else, or I don’t know" no longer records the parent as having carried it. The question is not asked while one of the parents is a surrogate.

  Choosing "Someone else, or I don’t know" for a twin takes back the carrier their twins were recorded with, and keeps any recorded "No".

  The twin question now reads "Are any of these siblings your twins?", or "Are any of these siblings twins with “Sophie”?" about someone else.

- 6cc9d9d: Family Pedigree labels that describe someone through a relative no longer capitalise the kinship word after the relative's name: "Ana’s parent" rather than "Ana’s Parent". Languages that put the kinship word first ("Parent de Ana") or capitalise every noun, such as German, are unchanged.
- f8bf0c3: Refinements to the family pedigree:

  - The side panel casts a clearer shadow over the pedigree, and moving between its groups of questions no longer flashes a horizontal scrollbar. After the last required answer in a group, the answer shows a little longer before the next group slides in.
  - The menu for adding a relative now opens on top of everything else on the screen, after the pointer rests on a person for a moment, and its buttons cast soft shadows.
  - The pedigree never shows anyone larger than their natural size when it fits the family to the screen, and no longer shrinks a little each time the side panel opens; zooming in is left to the participant. Selecting someone centres them together with their partners and children.
  - The progress list shows what is done, ticked and struck through, as well as what is still needed. Missing details are listed person by person until all are given, then as one item, ticked once nothing else is needed.
  - Gender identity, where the stage asks it, must be answered before a person is saved, and counts as a missing detail until it is. "Did this parent carry the pregnancy?" must be answered too, and now offers "Don't know", which records nothing.
  - Long kinship words break inside a symbol at the places the interview sets for the stage's own languages. Wording a researcher writes can carry its own break points as soft hyphens, which are kept, so any language can have them.

- 0336cf4: In a family pedigree, a question limited to people of one sex assigned at birth
  no longer shows a note under the pedigree saying who can't be selected. The
  people it leaves out are still shown unavailable. The note's wording setting is
  gone from Architect and from the schema 9 Family Pedigree stage.
- 84bf796: Family pedigrees draw the lines of donors, surrogates and social and adoptive
  parents more simply.

  - Each line runs straight from the centre of one symbol to the centre of the
    other, bending only to get round someone in the way. Where lines cross,
    they cross plainly; they no longer hop over each other.
  - A donor or surrogate of some of a sibship has a line to each child. A line
    for a whole sibship joins the sibling bar where the line of descent meets
    it.
  - Children carried by a surrogate hang from her, as before, unless hanging
    them from their genetic parents gives fewer crossing lines. A child she
    carried with no biological parent recorded shares a sibling bar with the
    others she carried, so twins hang from one bar.
  - People are seated so that lines can run straight: a seating whose lines
    would have to bend round someone's symbol is passed over for one where
    they need not, even at the cost of a crossing.
  - A line may leave a symbol closer to where another line meets it, as long
    as the two part at a clear angle.
  - A parent no longer sits straight above a child they draw a line of their
    own to, where that line would run down over the line of descent. Where a
    row has no room to move them aside, the people beside them move half a
    seat with them.
  - A donor sitting straight above where their children's line of descent
    meets the sibling bar draws a straight line down that joins it, as two
    co-parents' lines do, instead of hooking round it.
  - Lines into an adopted child cross the adoption bracket to the child's
    centre, and the brackets are drawn in the text colour.
  - Lines into one child each arrive from a direction of their own, and a
    family is still laid out within one frame budget.

- aa76c59: In the printable protocol summary, the Family Pedigree and Narrative Pedigree
  tables keep their labels to a third of the page width, wrapping long labels
  onto more lines. The wording beside them, such as the long hints about
  unavailable answers, now has room to read across the page instead of running
  down a narrow column.
- 33f0a91: In the Family Pedigree stage editor, the "Map node shape" setting has its usual space again before the "Record each person's relationship to the participant" section.
- 624a6f8: Every Family Pedigree toolbar button now has a tooltip that names it and says what it does, including the Show the whole family button, which had no tooltip before.
- a8c2a11: Family Pedigree: choosing an item from the "what's still needed" list now
  puts the list away, so it no longer covers the details panel it opened. The
  notice listing missing details no longer ends a question with "?.".
- 6cc9d9d: The Family Pedigree's add-person steps no longer pre-select any answer: the kind of parent, child or sibling, the other parent, whether two people are still together, shared parents and twins all start unanswered. A step's button reads "Skip" only while nothing on it is answered, and "Continue" once anything is. The "Some details are missing" notice is removed, along with its `missingDetailsList` wording. When participants add their own child, the step-child, donor and surrogate options now say "you" ("A child you carried as a surrogate"), through a new `isYou` argument on the `childKindSocial`, `childKindDonor` and `childKindSurrogate` wording.
- 72b189a: In the Family Pedigree, twins share one carrier: answering who carried one twin answers it for the other, and the add-child and add-sibling forms now require "Who carried the pregnancy?" to be answered. Continue on a step with a required question left unanswered now shows the same error Save does, instead of doing nothing visible. When participants add a partner, "Are they still together?" names the person ("Are they still together with “Dina”?"). Two people recorded as female and male at birth are not offered as identical twins. Questions no longer put a possessive after a quoted name ("Are they a twin of “Cara”?" instead of "Are they “Cara”’s twin?"). A new sibling who would not share the person who carried someone cannot be their twin. When editing someone's twins, a twin recorded with a different sex at birth from another twin already answered identical cannot be identical too, since all of them would then be identical. Editing someone no longer offers as their twin a sibling someone else carried, and adding a sibling checks "Yes, identical twins" against the sex at birth of every twin identical to the person. Whoever is recorded as carrying one twin counts as having carried them all, so adding or connecting a parent cannot record someone else as carrying another twin. When someone recorded as male at birth cannot be a surrogate, the hint gives only that reason, not also who else carried the pregnancy. Adding a parent asks whether they carried the pregnancy only once their kind of parent is chosen. `validateField` in `@codaco/fresco-ui`'s form store takes a `showErrors` option that marks the field touched so its error shows.
- 7d6ebb8: In the Family Pedigree, the view now goes back to the whole family, centred, whenever the participant presses Show the whole family, moves to another prompt, or finishes adding or editing someone, instead of keeping where they had dragged or zoomed it. The zoom fits the whole family, no larger than its natural size and no smaller than the furthest the zoom buttons go.
- b7a7d08: The Family Pedigree opens framed as Show the whole family frames it, and moving between prompts keeps the participant's zoom and pan. Show the whole family frames the same family the same way on every prompt, and, like the opening view, zooms out no further than names stay legible, centring on the participant when the whole family would be drawn smaller.
- 949dba2: Empty date pickers, selects, comboboxes and icon pickers are easier to read. Their placeholder text is now darker, so that it meets the WCAG AA contrast ratio of 4.5:1 for text in every theme.
- e057e77: Every typeface the app ships is now saved for offline use as soon as the app
  is installed. Before, a device kept only the fonts it had already shown while
  online, so text with accented or Cyrillic letters could appear in a different
  font the first time it was shown offline.
- 042f94c: When several notes show above the protocol card on the Stages page, they now sit closer together, with the same space above them (below the toolbar) as below them (above the protocol card).
- 8a83835: The published builds of `@codaco/fresco-ui` and `@codaco/interview` are now
  compiled with the React Compiler, which avoids unnecessary rendering. Fresco
  installs these builds, so its interview screens and its shared controls are now
  compiled in the same way as they already were in Architect and Interviewer.
  Nothing changes in Architect or Interviewer.

  For developers: the builds import `react/compiler-runtime`, which is part of
  React 19. The exports, the types and the supported React versions have not
  changed. In `@codaco/fresco-ui`, only the modules that declare `'use client'`
  are compiled, so a server component can still render the other modules.

- 7ff3557: The quick add field on a name generator now shows its whole keyboard focus ring. The edge of the ring was cut off while typing a name.
- e405448: Arabic text is now set in Readex Pro, a typeface that ships with the apps, so
  it looks the same on every device instead of depending on the fonts each one
  has installed. This applies to text marked as Arabic: an interface or
  interview shown in Arabic, and Arabic wording inside another language where
  the app knows its language. Text in every other language is unchanged,
  including languages such as Persian and Urdu that share the script.

  `@codaco/tailwind-config` adds `fonts/readex-pro.css`, and its themes add
  Readex Pro to the heading and body stacks for `lang="ar"` only. A host that
  imports `fonts/nunito.css` and `fonts/inclusive-sans.css` should import the
  new file beside them; without it Arabic falls back to a system font as
  before. Only the Arabic subset is declared (23 KB), and a browser fetches it
  only for a page that shows Arabic. Each theme now names the Latin face of its
  stacks as `--heading-face` and `--body-face`; a theme of your own that sets
  `--heading-font` or `--body-font` should set those too. The site navigation
  bundle ships the file in `dist/fonts/`.

- 644061d: The Next button now exposes its ready state to assistive technology. When the current step is complete, a status message reads "You can continue to the next step." and the Next button carries the same sentence as its description.
- 92cf293: Reduced motion now follows `AnimationProvider`'s `reducedMotion` setting everywhere, not only in Motion components. `@codaco/fresco-ui/reducedMotion` adds `usePrefersReducedMotion()` (use it instead of Motion's `useReducedMotion()`, which reads only the operating system) and `prefersReducedMotion(node)` for code outside React. The provider marks the document root with `data-reduced-motion` when it overrides the system, and `@codaco/tailwind-config`'s `motion-reduce:` / `motion-safe:` variants and its global reduced-motion rule follow that mark. With the default setting nothing changes: motion follows the operating system's preference as before.
- 83711be: Buttons that were drawn as a hollow outline are now filled, or plain text where
  they sit beside another filled button, so secondary actions read more clearly.
  In Background Creator the Delete button is now solid red. In
  `@codaco/fresco-ui`, the `outline` variant of `Button`, `IconButton` and
  `buttonVariants` is removed: use `default` for a secondary action, or `text`
  beside a neutral filled button. `CollectionSortSelect` now defaults to the
  `default` variant.
- 9799da4: When an action in the protocol editor fails because of an unexpected error, the
  optional analytics now include the name of the action, the type of the error and
  the time that the action took. They never include the message of the error or
  any part of the protocol.
- a6525c3: In fields that choose a resource, such as the data source of a roster, the button that opens the resource browser is now below the bordered box, like the buttons of the node type picker and of lists.
- 7111c0e: Draggable nodes and drop zones no longer carry the `aria-grabbed` and `aria-dropeffect` attributes. Both were removed from the ARIA standard and no current screen reader reads them, so nothing a participant hears changes: drag and drop is still announced through the live region. The drag state that styling and tests need is now exposed as `data-dragging` on a node being dragged and `data-drop-target-valid` on a drop zone that accepts the item.
- c13a53b: Text that you type immediately after you select Bold or Italic is no longer lost when the page responds slowly.
- f00c6fc: Rich text fields, such as a stage's prompt text, now show a focus ring around
  the whole field while you are working in it, as other text fields do. Before,
  nothing showed which of them had focus.
- 128756f: In a right-to-left language, the labels on a roster card now sit next to their values instead of away from them.
- 9f94e43: In the editor of a Name Generator for Roster Data stage, the **Data file columns** table is now part of the section that chooses the data file, which is now called **Roster configuration**. The table, which is also used for side panels, has a wider column for the headings and example values of the data file. It no longer repeats on each row that a column was matched by name. The title of the roster panel is now the first field of this section, instead of a section of its own. The **Card display** section has been removed, and its list of additional properties is now in this section too, as **Card display properties**. The settings for sorting and searching the roster are now part of this section too, as **Sort behavior** and **Search behavior**, each with its own switch, and **Searchable attributes** and **Search accuracy** are no longer in separate subsections of the search settings.
- 9226062: When you drag a person over a roster, the person drawn in the drop area is no longer read out by screen readers as a button with no name. It is now treated as a picture. The message below it, which says what dropping does, is read as before.
- 04391dd: On name generator and roster stages that limit how many people can be added, participants can no longer add more than the limit. Before, when names were encrypted, a participant could add another person while an earlier one was still being saved, and both were added. Once a name generator reaches its limit, people already named for another question on the same stage can still be dragged from a side panel onto the current question, because adding them does not take the stage past its limit.
- 839c557: A value such as `1e999` in a CSV data file now selects the categorical or ordinal option that has the same value. Previously, it was read as an infinite number, so the option was not selected.
- e206c13: The search of a Name Generator for Roster Data stage now uses only Text and Number attributes. Architect offers only these attributes in the search settings of the stage, and a search during an interview no longer matches the answers to attributes of other types. When a protocol is migrated to schema 9, attributes of other types are removed from the search settings. If a stage was searched only by such attributes, its search is turned off.
- cab27f7: The windows in which prompts, conditions, and Network Composer fields and node types are edited now group their settings in sections, as the other windows already did. On a Family Pedigree stage, **Nomination prompts** is now a section that you switch on when you want to use it.

  In a form, a field that is dragged into an empty case of a conditional section now takes the place of the empty line there. Previously, the empty line stayed above the field and could not be deleted.

  - `@codaco/fresco-ui`: `form/fields/Select/InlineOptionList` draws the styled `Select`'s list of options in place, for a list that opens in a `Popover` from a button of its own.

- 861c4ed: `ArrayField` writes the id `getId` returns for an item on that item's row as `data-item-id`, so a host can find the row an item is drawn in. A row a host moves focus to shows the focus ring.

  When Architect refuses to add a stage because of one item in one of its lists, such as a prompt, focus now moves to that item's row.

  When a stage cannot be added because part of it is not valid, the message now says that your changes are still in the editor. It used to say they had been discarded, which was not true.

- b6e823b: Rules about the options of an attribute now read correctly in Architect's lists of rules and in the printable protocol summary.

  - In a rule about an attribute that is answered with one option, such as an ordinal attribute, the options after "includes" are now joined with "or". The rule matches an answer that is any one of these options, but its description used to join them with "and", which described a different rule.
  - The value of an option that the attribute no longer has, or of an option that has no label, is now shown exactly as it is stored. It used to be read as Markdown, so a value such as `_other_` was shown as "other" in italics.
  - When a note or a refusal in Architect puts names in quotation marks, such as the names of the stages that read a pedigree, or the option values that a rule compares answers with and that the attribute no longer offers, it now uses the quotation marks of Architect's language.

- 84540f7: In Architect's stage editor, a change to the rules of conditional text or of a conditional section in a text editor is now a step in that editor's undo history. Undo and Redo in the text's toolbar, and Ctrl+Z and Ctrl+Shift+Z (Cmd+Z and Cmd+Shift+Z on a Mac) in the text, take the change back and make it again. Because Undo takes back a deleted rule, deleting one of these rules no longer asks for confirmation. Rule lists outside a text editor still ask first.

  The captions of the cases of conditional text and conditional sections, and the sentences that describe their rules, now show each name in the direction in which its language is written. When the names are written in a right-to-left language and Architect is in a left-to-right one, or the other way round, punctuation at the end of an attribute name or an option label is no longer shown at the wrong end. The same applies to the names of the rows of the translation table, to the headings of the protocol review's dialog for correcting a problem, and to the name of an option in the **Data file columns** section, where the parts of a name are joined with "›". An option label that names a case is now shown in the direction of the protocol's language, not of Architect's.

  `@codaco/app-i18n/messages` exports `isolateValue`, which isolates one string in the same way as the values of a message, and `joinNameSteps`, which isolates each step of a name and joins the steps with " › ".

  In `@codaco/fresco-ui`, when a row of an `ArrayField` is deleted without a confirmation while its Delete button has focus, focus moves to the next row's Delete button, or to the Add button when the list is empty, as it does after a confirmed deletion.

- 40ff4e9: The schema 9 upgrade notes Architect shows before upgrading a protocol are
  shorter and plainer, in every supported language. Related changes are
  grouped under one heading, so the notes about text that may no longer be
  empty and the notes about the Family Pedigree each appear as a nested list.
  The heading above each schema version's notes now reads "Changes in schema
  version {version}:".
- 01189fd: Clearer German, Spanish, French, Italian, Dutch, Brazilian Portuguese and
  Chinese wording for the schema 9 text. Every translation added since the last
  release was checked by blind back-translation and adversarial review, and
  fixed where it read differently from the English: participant messages now
  use the polite form throughout in Chinese, the pedigree uses the same words
  for relatives in the editor as in the interview, and several labels no longer
  read two ways.
- 21c0963: `@codaco/protocol-validation` adds a `./schema-version` subpath that exports `CURRENT_SCHEMA_VERSION` without loading any protocol schemas. `@codaco/interview/protocol-schema-version` now reads the version from it, so a page that only needs the schema version no longer downloads the whole validation library. In Fresco, this removes about 200 KB of compressed JavaScript from the landing, onboarding, sign-in, and dashboard pages.
- 3819e04: Text that only a screen reader reads is now English in every language, and is marked `lang="en"` wherever that does not also mark translated text, so a screen reader reads it in an English voice. This covers drag-and-drop and list announcements, the names of icon-only buttons, sliders and toolbars, and visually hidden status text. Visible text, placeholders and tooltips stay translated.

  `@codaco/fresco-ui` breaking changes: its 78 messages for screen-reader text are removed from its catalogs and written in the components as English. `getKeyboardDragAnnouncement` and `getDropTargetDescription` no longer take an `intl` argument.

- 3cb36bc: A section that can be switched on and off now closes smoothly, in the same way as it opens. Previously, its contents disappeared at once. This applies to every `Section` in `@codaco/fresco-ui` that is `toggleable`. The fields of the section still leave the form as soon as it starts to close.
- 2221946: In Architect's edge type editor, the lists for choosing the node types of an allowed connection now show each node type's shape and color beside its name.

  In `@codaco/fresco-ui`, an option of the styled select can have a `glyph`, which is drawn before the option's label in the list and in the box.

- 5a706c9: Animations now share one small set of springs, so that similar movements have the same speed and bounce in every app. Some animations are faster or bounce less than before. `@codaco/fresco-ui/motion` exports the springs (`press`, `snap`, `pop`, `settle`, `heavy`, `bouncy` and `glide`), a short exit tween, stagger delays, a `reduced()` helper for reduced motion, and shared enter and exit variants. `@codaco/tailwind-config` no longer provides the `spring-*` utility classes; use the Motion springs instead.
- 85ae5f3: Resources have a new card, used in the Resource Library, in fields that choose a resource and in the resource browser. In the library, the picture takes up most of the card, and a menu contains the actions to preview, download and delete the resource. In fields and in the resource browser, the card is a single row. Screen readers announce the library as a grid, so that the menu of each card can be reached.
- b1ba41f: Text fields that hold a single line, such as a prompt, now start one line tall and grow as the text wraps, instead of opening as a tall box that suggests you can write paragraphs. In fresco-ui, `RichTextEditorField`'s `singleLine` now sets this height as well as limiting the value to one paragraph.
- 74074b3: When an item of a list opens for editing in place, or closes again, its text is no longer stretched during the animation. The item now grows and shrinks to its new height while its summary and its fields fade into each other, and the items below it move with it. This applies to every `ArrayField` in `@codaco/fresco-ui`.

  In Architect, the settings that open under a form field, a file or conditional text, or from a function in text, now grow and shrink smoothly when their contents change, for example when an option is opened or the "Validation" section is switched on. Settings that open from a function in text stop growing at the edge of the window and scroll from there. In `@codaco/fresco-ui`, `BlockShelf` does this for the settings of a block, and `PopoverContent` does it when it is given the new `followsContent` prop.

  All of these changes happen at once for people who prefer reduced motion.

- dd7498b: On a Sociogram prompt that only asks the participant to position people, the Next button now lights up once everyone has been placed, as it already does on the Ordinal Bin and the Categorical Bin.
- e2dba2a: In Architect, the control that sets what a sort rule sorts by is now the same picker that the rest of the stage editor uses for attributes, and each attribute is listed under its node type. An attribute that another rule in the same list already sorts by is shown as not available, with the reason.

  In the prompt dialogs of the Dyad Census and One-to-Many Dyad Census stages, the participant prompt is now the first section, as it is in the other prompt dialogs.

- 74763f9: The Spanish interface now uses gender-neutral wording for participants and
  researchers ("la persona participante", "quienes participan", "quienes
  investigan") and for the person running the interview ("la persona
  entrevistadora", as in the «Guía para la persona entrevistadora» section)
  instead of the generic masculine or "quien realiza la entrevista", which could
  also be read as the participant. It also follows the shared Spanish
  glossary: tie strength is "fuerza" ("Censo de fuerza de vínculos"), one-to-many
  is "uno a muchos", a prompt is always a "pregunta", interface names appear as
  «Información», «Genealogía familiar» and so on, and several strings that named
  the same thing in different ways now agree.
- be251ac: Changes you make to the codebook while editing a stage are now part of that
  stage's edit. This includes an attribute's validation rules (for example under
  "Quick add configuration"), new attributes and types, answer options, input
  controls, renamed attributes, encrypted attributes and family pedigree symbols. The same
  goes for wording shared by every stage of a kind, under "Customize built-in
  wording". "Finished Editing" now appears after such a change, and the changes are saved
  when you save the stage. Cancelling the stage undoes them. Cancelling a dialog
  inside the stage editor, such as a form field, undoes the codebook changes made
  in that dialog. Previously these changes were saved immediately and stayed even
  after you cancelled the stage.
  If somebody else changed the same type in a way that clashes with yours, for
  example by adding an attribute with the same name, saving the stage explains
  the clash and keeps your changes so you can fix them.
- e6cddd0: Stage editors do much less work each time they redraw, so editing a stage stays more responsive in large protocols.
- 1a32a22: The stage editor now checks a stage in one way for **Preview**, for the
  **Issues** list and for saving. A stage that cannot be previewed always has its
  problems listed under **Issues**, and the stage editor refuses to save it, so
  your changes stay in the editor. Previously some problems turned **Preview** off
  without being listed, the stage was saved anyway, and Architect then showed the
  "Misconfigured Protocol" dialog, which could only undo the change. If a change
  in the stage causes a problem in another stage or in the codebook, for example
  when a Categorical Bin elsewhere would have more than 10 bins, that problem is
  listed in its own group under **Issues**, with the name of the stage. The
  tooltip on a **Preview** button that cannot be used now gives the actual reason.
- 614ea98: Architect's stage editor has clearer headings and guidance for node types, prompts, side panels, forms, page content and the quick add attribute, and clearer names for validation rules, such as **Must be unique** and **Must be a valid email address**.
- 9fdb4ff: When an interview task cannot be displayed, the error screen's copy button now reads "Copy" and changes to "Copied" for a moment once the debug information has been copied, which screen readers also announce. The message above it is now set out as a heading and short paragraphs instead of one block of text, in every language the interview ships. New protocols get the new wording; a protocol that already holds its own wording for this message keeps it.

  In Architect, the Languages page now offers the translation table even when a protocol has only one language, since that is where the protocol's own words for the interview, such as this error message, are edited.

- 3393bd4: The list of screens in the interview no longer shows "Hidden by answers" or "Outside current path" under the name of a screen. The badge on the screen's picture still marks a screen that is hidden by the answers or outside the current path, and screen readers still read out the reason.

  In `@codaco/fresco-ui`:

  - `RadioGroupField` and `CheckboxGroupField` create a size container (`@container`) only when `useColumns` is set. A popover that contains one of them is now as wide as its content.
  - While its segments fit, `SegmentedToolbar` does not clip them, so a segment's focus ring or glow can extend past the edge of the toolbar. While the segments scroll, the toolbar still clips them.
  - `motionItemProps`, exported from `./motion`, gives the motion props for a control in a row of controls that grows in and shrinks out as it appears and leaves.

- 63063c7: When Architect runs in a browser tab and shows its install notice, the list of sections beside a stage's settings now fits on screen. Before, its last sections could sit below the bottom of a short window, out of reach.
- 2b8b262: Fixed a problem that could make the interview skip a stage. Some stages move on by themselves shortly after the last question is answered: the dyad census, the tie strength census, and the per-person and per-connection forms. If the participant answered the last question on one of these stages and pressed Next quickly, the interview could move past the following stage as well, so the participant never saw it. The following stage is now always shown.
- 7b38b84: When you create a protocol from a template, its suggested name is now selected, including after you click into it, so typing replaces the name instead of landing in the middle of it. fresco-ui gains a `useSelectOnFocus` hook that Architect's stage names and protocol names share.
- 0182371: Show the highest value first on the Ordinal Bin stages of the protocol templates

  The first bin on an Ordinal Bin stage has the strongest color. In seven of the
  protocol templates, that bin was the lowest answer, such as "Not close" or "No
  contact". The bins now run from the highest answer to the lowest. The value
  stored for each answer has not changed.

- 7b5c54c: A rule that checks whether an attribute **contains** a value no longer matches an attribute that has not been answered, and a rule that checks whether it **does not contain** the value always matches one. Previously, the missing answer was compared as the word "undefined" or "null", so an unanswered attribute could match a rule such as **contains** "fine".
- 332df6a: Rounded corners now always come from the theme's radius tokens, including on elements that animate their size. The segmented toolbar is a full pill at every screen size, so its ends match its round buttons on large screens too, and its corners stay round while tools appear and disappear. Lists of items in forms, the expanded category in the categorical bin interface, and dialogs that open out of a list row keep the theme's corner radius throughout their animations.

  `@codaco/fresco-ui` adds `useTokenRadius` (`@codaco/fresco-ui/hooks/useTokenRadius`), which reads the radius an element's `rounded-*` class resolves to so it can be passed to a Motion component's `style.borderRadius`. `ModalPopup` applies it itself for a `layoutId` morph.

- 4f8334a: - `@codaco/fresco-ui`: `ToolbarButton` takes `collapsible`. While the controls of a horizontal `SegmentedToolbar`, drawn with their labels, are wider than the room that the toolbar has, each collapsible control that has an `icon` is drawn as its icon alone. Controls with `collapsible="last"` collapse only if the others were not enough, and the new `ToolbarRow` makes toolbars that share a row collapse in the order of their `collapseOrder`. Its label is then its accessible name and is shown in a tooltip. The labels are drawn again when the toolbar has room for them. `ToolbarButton` also takes `badge`, which is drawn after the label and stays beside the icon while the control is collapsed.
  - `@codaco/architect`: when the controls at the bottom of the window do not fit on one line, the actions on the left are all shown as icons, and the name of each is shown when you point at it. The controls on the right are shown as icons only if there is still not enough room. The number of issues is always shown. The number of problems that are still to be decided stays beside the icon of **Review protocol**. Previously, the first control was cut off at the start of the toolbar, for example in the editor of a stage while the protocol review experiment is on.
- 6a26bd3: In the translation table, a text that shows values is edited in the same
  frameless cell as any other text, with its formatting toolbar above the text.
  Before, its editor kept its own frame, and the toolbar slid down over the
  words it formats.
- fb5a9b1: Text boxes lay out what is typed in its own direction. A Latin name typed in
  an Arabic interface keeps its punctuation at its end ("team-b!", not
  "!team-b"), and Arabic typed in an English interface does the same; each line
  of a longer text, and each paragraph of rich text, follows its own first
  letter. Phone numbers, numbers, email addresses, web addresses and passwords
  stay left to right. Text still starts on the interface's side, and an empty
  box shows its placeholder there. In Architect, a translation or other text whose
  language is known keeps that language's direction: an Arabic translation that
  starts with a Latin product name stays right to left.

  For hosts, `@codaco/fresco-ui/form/textEntryDirection` gives the direction
  and class for a box they draw themselves; a region whose typed language is
  known is marked with `data-typed-language` beside its `lang` and `dir`; and the `text-own-direction` and
  `text-interface-side` utilities are in the shared Tailwind config.

- 89c11a9: Architect, Interviewer, Background Creator and Fresco now show a short message asking you to update your browser when it is too old to run them, instead of failing partway through loading. They work in Chrome and Edge 119 or later, Firefox 128 or later, and Safari 16.4 or later (iOS and iPadOS 16.4 or later on an iPhone or iPad). The message appears in your browser's language when Network Canvas has a translation for it.

  `@codaco/shared-consts` exports `UNSUPPORTED_BROWSER_SCRIPT`, the browser check and message as the source of a classic script, along with the messages it shows (`UNSUPPORTED_BROWSER_MESSAGES`), the id of the element that shows them, and the attribute that makes it prefer the page's own language.

- 28b2e79: The number of resources that no stage uses is now shown under Issues in the toolbar, with a button that opens the Resource Library, where you can remove them.
- f0e4c67: When there is no other attribute of the same type, the validation rules that compare an attribute with another attribute are still listed and their checkboxes are disabled, but the sentence "No other attribute of this type exists to compare against." is no longer shown.
- a7ca9c1: When a value's versions are open in a text field, a version that wraps onto more lines now stays inside its dashed box in Safari, and each version's label sits level with the version's first line.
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

- Updated dependencies ([18a9704](https://github.com/complexdatacollective/network-canvas-monorepo/commit/18a9704dafa62cfa67a6b83e8b9b3671d8fbcc38), [e223df4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e223df472e2b4e0778a2b1418a9cf587ff38256c), [50cc7c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/50cc7c9c97a835bde5752f614b683dda7a66a9c4), [b8a5637](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b8a563797c356e3ad9091a9200d59666e8851c66), [bc7e02b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bc7e02bd1214ed20e5c5eccfe416a1ed07db7542), [dea88af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dea88af2ec5215eb0ef4d50efdfa668d80a0536a), [0aee4be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0aee4be0be8a8efe379ea249b47b6ca754702d21), [f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [4f17d2b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4f17d2bb8e4210ca03ef07e31114ccbf9684336a), [2c391db](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2c391db98702a99edecba552d5d4d74015ba06a5), [6157b55](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6157b55921001a37d90ed63a6123e7c3085d2ed8), [9fdb4ff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9fdb4ff704487d4178d6ad5470e5440c056ebd55), [dbe200d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dbe200d929c68fa361a292ef043b3511c290c1e2), [15155f3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/15155f30295aadbf41691556a7251685b392ee52), [9f851e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f851e634613886b43064e63d8ef8298658e6ea1), [28ff7c6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/28ff7c67668defa0e6868972223c1a2eff6ecae6), [c512d27](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c512d27443dcb5ce025d2bfa4d5f7364ee8c8483), [d8cf8b0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d8cf8b09d07d57cbfc7da2f3756134250bb1d9e9), [abcaee5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/abcaee57107ae362e332c4978a50ed05ec9e6c6a), [a2c78b7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a2c78b76dd606d7c57bcf827776a4594fdcff521), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [9ae0814](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9ae0814c08c09e1ebe947a533eddb518e6b77f37), [a4ed200](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a4ed20038937749f0fb2bacbc577eb6efc44ff5f), [22a05bd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/22a05bd3791fb5bf42355ae59959c650b2e63da0), [f1e2c72](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f1e2c72f214967f2086e8bedfd44a2d8e322a4a8), [3d7bcc6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3d7bcc6e0f461d0c8526b5528cd1b32f59277f4c), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [7d8e136](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d8e13644eaf7da31b7c2192c4faad0b7104bc10), [8b35658](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8b35658a427674b37ae8fada8c4f38f6b0689b16), [97fa878](https://github.com/complexdatacollective/network-canvas-monorepo/commit/97fa878d015f3d724d617d96e4ef0e2401021080), [8884dec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8884dec06e921f61be7ea36b5c1c81384c302d82), [d64bc8c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d64bc8cae2667b83f82c074d3e758d6644e27767), [1e6448f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1e6448f37732a0953e71044ed6cf6c38288e1f31), [4df3238](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4df3238bcac82a35beaaf90eb6acf83545e8265f), [716e3d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/716e3d75854022d1becf9d207eb2b159ead8185a), [9aa1374](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9aa1374573636c417f2f23072006a0f1b3e7a516), [fae4bb6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fae4bb60c8dfd889b49e838621788d1728d2ee74), [dfcee00](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfcee00beb5a93d6e8ef0bea602d266091c6c5d7), [c7496db](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c7496db097c866a4a25d39077d11a279475d00cf), [731bfea](https://github.com/complexdatacollective/network-canvas-monorepo/commit/731bfead9a4b0c2ebd587c8ea47866577b813f53), [8ec020b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8ec020b77afd7c6fb46464d12728227e1754e5a3), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [cea5e81](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cea5e817b26f3daa78a41abec766fc2789643515), [24c3716](https://github.com/complexdatacollective/network-canvas-monorepo/commit/24c371606fc81b91db9ebfe0481d08073714a73c), [cd874c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cd874c140a5042a9ad011190cd15cce02b6fed8f), [19be67e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19be67e377272df56f5eac9b4d735b567820bf03), [80decb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/80decb060a59d10ce7fa4f500bfd48cdf9da97f4), [66ba22c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/66ba22ca6f35ce2e4b8bf9397329693645c78912), [d179c39](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d179c39829969829cd9690919dcb0272da0af220), [c44d07e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c44d07edb3c2f4dcc05d1a4125079ac9c72f7e2b), [54a4f0d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/54a4f0d8202d0d8c073020a6a09682ea3f60dc6e), [5669fa1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5669fa125753a8159779edf013fa4aeb20a75db0), [49c1df4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/49c1df49373146e2e4fe4898bde139a428433fe7), [c210bce](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c210bcea0f237d5e98e71921f297fb5411540f30), [772826c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/772826c9f1ee481ca3b6b27ee0f9174f5807fac0), [8d6c0af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8d6c0af4148f117a4884ec841e931341c3b310f7), [9c1aeff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9c1aeff40eca424c3ed29d3f98ff6b6b4e1a4c74), [7002c7c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7002c7c68cda62a061bc2d66869b4830a727b7e2), [e749c06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e749c06db7d8ee60d34a06d232ebbe33b4a38ba0), [5d177a3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5d177a38a304996480a65f79118b3f6c6bbad2d2), [ed8fef3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ed8fef34d368c0db913e7db78077a701bbb23144), [ffd921b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ffd921b1e8dceff6e082d886025b7b7885dd8e43), [c8dfb28](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c8dfb284ef838c2aa54496e56d8274ee11332085), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [75b5fc4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/75b5fc4c8a5ae218282d594f8d89b4a1a1953240), [d37caeb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d37caeb88177c822197e0088d21d1a2270976cbb), [a9b0214](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a9b0214cf383b7e30535bd9d6dfbd3cd4d501d24), [e28359f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e28359fa2f44ad1ea8cb9405450c20632feb8120), [53474c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/53474c15e6db83ecbe936a96f5c84eea4c025a2a), [671b1cc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/671b1ccf3edc68b2ce62ea396ece7c4ff62aa830), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [43ffe6f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43ffe6f1680658ff475ed51bc924557f282afbd8), [38bbefa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/38bbeface8c200142985951fe5d41bffa3b5aafc), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [304f261](https://github.com/complexdatacollective/network-canvas-monorepo/commit/304f2618e1ef3a78d3d539c35bb168d2e94c4a79), [9a7b577](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a7b577c665d20d9518fc954dfea6e50497dce6c), [e19212d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e19212d927ad92bf8866c1ea5a513628676419cf), [1432069](https://github.com/complexdatacollective/network-canvas-monorepo/commit/14320697db5c21da818bd474ab18737d7b22d36a), [552956e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/552956e8508851acab50a881777a11f66626c883), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [a5fc9b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a5fc9b5dd216468549cbf69c64d0a68ddb17c769), [5b94aea](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b94aea7e59be4bf72572f1fd4f652daebf21c09), [4f28244](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4f28244af32e7d1807d563bf7674988748526746), [3c67dc0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3c67dc0e7f9781c784dd21c077f210f3f2c51775), [b57de9e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b57de9ef270eeda2101bf9f76fe533d298192ac9), [cc9ad46](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cc9ad46b1ec101f66854fe54fe060de18f41320d), [6c74944](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6c74944f277f4f1931658c896c4353d9d8b9430c), [ca27268](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca27268ebb87784f9265423eec9cb1ad03645093), [6fc6e84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6fc6e8404074a303462a0ffae625f218f066681f), [9260830](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92608309d9a18d4444f7f9121137582abe5e84b8), [bbe09b4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bbe09b43aeec3ab10d7577d946e29a3e285666dc), [ca97000](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca97000fb02653324f07343037df9cef94a1e0dd), [7050d25](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7050d258394cefd7e854858d8eb90df2bedba4cd), [665ac9f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/665ac9f58b0ae3bc4a2aafabd84cf16f8fc47776), [bec9b59](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bec9b594e43ae07bd2c72ad476b6f243c0ec7f8f), [729c670](https://github.com/complexdatacollective/network-canvas-monorepo/commit/729c67096aa934d9fcdbf0405a864a978e39556c), [1769104](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1769104cce2773332238e4b941a6b6cae91750f9), [c113fcb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c113fcbf50134a5a75e9c33243a67d272099b2b1), [9584bc7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9584bc7253cc40be09316da3e850c083ee71fbcd), [6956edc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6956edcc582e652c765136a4909fc7244de82de3), [1c87419](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c8741952bd3ac3d554e7972be6690438fa6e91e), [66b2226](https://github.com/complexdatacollective/network-canvas-monorepo/commit/66b2226e4a8865cc003b501cced0cfbf55fb3e4b), [d7647d1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7647d1109ba986e8a5bd1cf8193b75973adff82), [3701fa2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3701fa2aa3c2d34f86e90c55351453af3f795d3e), [6d1307c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6d1307c702f02f8c0450fdd6282088de05b9cd73), [2997798](https://github.com/complexdatacollective/network-canvas-monorepo/commit/299779855973a627d26837272dc3f1872d71c534), [92c74df](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92c74df1a31e7f3745577643a65577837e5d10f8), [7225b5c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7225b5cce7ec60634b21a86342682c0622f0f714), [90ddb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/90ddb329959d48ba4da0813827a7717b91988459), [0cd3a3e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0cd3a3ebbcadfdfcb19ecd8b595f0bb5f13f4ed8), [0eaa8d8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0eaa8d8288299cf3636419a699ed7eada3ddf6d4), [aec00cc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/aec00ccf735cb394d948c4422224cf9a79e52ff0), [21ea84b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21ea84bb89452b462d15b588375813bf34badf37), [97a6ca1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/97a6ca1a842063bf199a54de00a7fd9c2c5b3eb9), [b42f631](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b42f631494112610a010af7ee328d04a351a3696), [c097a07](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c097a07bbd031069a84f0356ef0f40eee7a3bba4), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [9483e9e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9483e9eff45cf51bf9790c18240e5054ac619c66), [01cf835](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01cf835df722be28b3e5a0d3e680479b4381ef4f), [db8a2af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db8a2afe52bcd4eebf3240b0aab2fee13a33a77a), [0610593](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0610593a593581e75b88d9b1c0438dbec35a5188), [a44b7cb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a44b7cb0db2f3f0d60b4048f09ed108d2f121a6f), [dfc350b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfc350b80e0a953c8ddd26507d21a7209d86072f), [12ef71f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/12ef71fbb677cd7ae60160a1d4f232dcf65cc9ae), [a14e7a6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a14e7a699d9243616ddd7b57a598a20a649c3e98), [362070b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/362070b9ba2b90b22bee9fdf855c17fad46df202), [fdae501](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdae50134c248f8e43ffb035f77b14e694b5cb68), [b2fbf5b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2fbf5bab16f1ddb2cd633246ae47fd47d9302b9), [2408129](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2408129ceb43de2d91a0365e966cffa462afc6d0), [657a479](https://github.com/complexdatacollective/network-canvas-monorepo/commit/657a479f93c97f59be5adcc1466f5c6984656b49), [c1aa9d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c1aa9d500ccf695a9b47bcce41d6896ddb009157), [7fa80c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7fa80c26ae731b2919033c33299eea5f7785695a), [d070046](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d0700460b3141fbfaff22ecc8b8c6a9e06730d46), [bee5470](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bee5470aad3225c65e8fb50aede02f8452d3102b), [630410b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/630410bedccb59e3ea94d866a3234a98abd3a78c), [3af50e5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3af50e53208e22c8d31770e560705b41175959e9), [3342763](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3342763ffff7979cbb87282abaabdf7974ccf970), [1d2b623](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1d2b623e77327a01bd2e1462d288ecab5b82c23d), [4480267](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4480267e5e163e10aac72f656672dd48383dcf02), [8f55311](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f553114f1b1fc1e534020210f1d34ed7b7faf84), [380412a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/380412a04671dc3da3ec2d0c31f04d77454afdb6), [c5f2bc2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5f2bc25d6a733c42a044b34b202bd8e1402a833), [930660c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/930660c7fcbdd4976ac819a1186125fd51ba42fe), [9813a06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9813a06a2d0646b2189b624dc56c2bca846a7eda), [0912a1f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0912a1f880c05f1e2c031294423e600a433392c6), [34e9455](https://github.com/complexdatacollective/network-canvas-monorepo/commit/34e945546dc754328721bf36a1ba162b19b299a5), [3d1b535](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3d1b53515231bd295897cc82e576622146266c4a), [8eaeab2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8eaeab2ac0fb9c96d766384d3597535a55181757), [ba494e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ba494e679b3f0f39e61a8c040cee6c259a419b5d), [935d2c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/935d2c278d3c37fba34e55601ef8b6d0b2477cae), [fac582d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fac582d7449e8e0fce536884ea4cc552194eb892), [5dda5bb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5dda5bb0592cf4f304e3089335396e3d47380b11), [c34db26](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c34db2601b78441316b3d9c9ec8d1b839d92f3db), [3df528b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3df528b4162bbb3a4f47f8b6c8d2b5138c863d4a), [2d174b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2d174b50a59724c0c5b7d2ac8f742d4a28730afa), [c9d86ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c9d86eea6c7e60bc7859a7e67b0157eed5298d71), [faa4a73](https://github.com/complexdatacollective/network-canvas-monorepo/commit/faa4a73eb62a118dde63818fd6edf859db853f4e), [b864df6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b864df670b86c3a94214fa232a1b0ea09f2789b6), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [4ad6198](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ad6198bece60798d558af53cebeb52692606171), [4ce6d84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ce6d846b188e818256f985184f6ad10fc0cf4e0), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [51d36af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/51d36af4fb6f55ea14eb056b2c49b497bfe009fb), [26d832e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/26d832edb74e7701ae927a2e31c067db2c0bc588), [277c544](https://github.com/complexdatacollective/network-canvas-monorepo/commit/277c5443c2da871038c8588abb2d0537639702fb), [ef8d925](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ef8d925f2c3ba879daeae365a4b5d16b964b332a), [f0b90d1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f0b90d1c21facc14292b0dd241e9eaccc440f02c), [7d2293b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d2293b8fe01802c8ffe08bb934a4cf37e93bf38), [df1708b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/df1708b22c70d228605605198fccdd4cf2760445), [e31a3c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e31a3c97a48d8c10c6b788957c68a5d4073a7512), [ab9a884](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab9a884c73208b942a19c2e032b079e8b3f6ae98), [3c5d750](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3c5d750182d55e3aa5baa155f8e5364071adaa99), [6cc9d9d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6cc9d9de66924da47480cbf3405ac84cd16cc367), [f8bf0c3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f8bf0c3baec102c837f3a50e79ea7ad71e7c62ad), [0e9243e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0e9243e5bd375df66f625ae1c94b62c891def082), [0336cf4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0336cf4696df7e3c6f8bbd4a7416cf87f9a46676), [84bf796](https://github.com/complexdatacollective/network-canvas-monorepo/commit/84bf796ac81ff786744bf9159f5683c87c10b8bb), [624a6f8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/624a6f85d4003d4d84763e08bdbf8f3031cea45c), [a8c2a11](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a8c2a1172919791c2854bada51ab5f7c3d68b35f), [72b189a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/72b189ae35ec66ae2cafb99ff0fe47686c72ace8), [be92228](https://github.com/complexdatacollective/network-canvas-monorepo/commit/be92228a08d3cdbd5059774e187774daf11d2a51), [7d6ebb8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d6ebb8e761acaefc8c92555b2a7e9520a2a7509), [b7a7d08](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b7a7d0807192f2db652db16af880f7b1444d84c7), [d0118fe](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d0118fe562008020c876dfceec6f31bb6f7e1dde), [949dba2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/949dba2805690e1962dc5373e526e92ebcb4ca85), [b76e7d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b76e7d7182865841faa1d9d2a0ab343eb9a21555), [3301c05](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3301c057f3d2e59f2d378ef5bf96d2122c257803), [965a657](https://github.com/complexdatacollective/network-canvas-monorepo/commit/965a657ed8aca7d06419bbccf3b3923ab438217c), [649f178](https://github.com/complexdatacollective/network-canvas-monorepo/commit/649f178d9c6b7841b87655207618d1863109d43c), [606ab75](https://github.com/complexdatacollective/network-canvas-monorepo/commit/606ab7562b2b908d9a81a13982ecd32a7b9ef2bc), [a02f38c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a02f38cbbbef654c269f057eec3de695518b390b), [8a83835](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8a83835eee8864400b9470fd4235373b65d72bfb), [7ff3557](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7ff3557ff975dbb3fa07dfee69199a849bea1216), [7caef22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7caef2220d4237fc2c36aaa7920cc9bbf08ddcec), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [e405448](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e40544803d2aa9f26c4809bb7e1ab6a4d17269d3), [644061d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/644061d473675a2a8573917a9e54f3ac17f052ac), [92cf293](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92cf293eb8b7d10d3a0d601283e3996f56eab415), [43acfe0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43acfe075af1876a75051b288b72fc728a2ee0c4), [83711be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83711be1df32ae45de94e3d8c379bd26001c76da), [74b1259](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74b1259d8c6c805440313e6b09e1e0042effb7a9), [08d76d8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08d76d8da691c536eecbb252b7f1960a79321216), [7111c0e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7111c0e56f32573bc27027e8c9347534dd3c2846), [c13a53b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c13a53b99e63993891bcf30605602375f6504c29), [799a82a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/799a82a56991e8e25da84664b774f4151786b964), [f00c6fc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f00c6fcf566a9ff47def0490f76edd5a0edfb580), [18f0696](https://github.com/complexdatacollective/network-canvas-monorepo/commit/18f06960be51e4bd2b3395393a99d92196efdafc), [23f6e1c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/23f6e1c6336df7a19e84c615dee3f3d2b34e55d9), [abb9034](https://github.com/complexdatacollective/network-canvas-monorepo/commit/abb9034f0b9c19c95242e3596bea52968dd27945), [128756f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/128756f3d3fc38370f9d4a4f03cccda84d99b211), [9226062](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92260626e1d84a5db555c601bb391ca25960a930), [04391dd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/04391dd3eae354fe5a6446299f7559cbdd2c89da), [839c557](https://github.com/complexdatacollective/network-canvas-monorepo/commit/839c5577416e4cbf68290272534cc30e2f279c03), [7bc3d43](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7bc3d437143887b29bdafe5d880fa4a251416621), [e206c13](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e206c13f4b58b33807f220f5c913d95578152a2c), [c8862a4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c8862a40829f9443e2caeb9cd738996a7f20c71a), [13105e5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/13105e523160afa24a7d5a4f139f8fc5a0f5891d), [cab27f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cab27f7bc0465a760d980560ba8d03efd9eac315), [861c4ed](https://github.com/complexdatacollective/network-canvas-monorepo/commit/861c4ed30328e11fa3efbf8f93be6e82347b736f), [f1a4324](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f1a43241cd9a604a20727e6c6b1c1b808133a7a2), [58c0e84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/58c0e849a79a80a60147d11ba7726518a5e696a9), [84540f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/84540f7f456a677a905585b681fc63a2b2e60a4c), [c68530b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c68530b55e361f0276f08155f7fbef70c3422883), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [40ff4e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/40ff4e93fbd889bddf42d094e2c3a063c5955816), [83dc891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83dc891289d0ea3ea2fc0632216bf1fadb0efc8f), [01189fd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01189fdde1a68bb8d6e53bf1e855917c39a06b21), [21c0963](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21c09634e067532645eb813ffaa247cfb117c259), [069c9d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/069c9d0dad52cd17743bbb7e0ac748a9bc113c0b), [3819e04](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3819e0497221ebeeaa32f9f915ab6c229c620710), [d5d75b8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d5d75b8a421f1c661d0bdadb785b4af9bf74eca2), [3cb36bc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3cb36bc528301af11927af05367968a9fc14ec7d), [6b4bde2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6b4bde2002206a2ed4832d1c8b8e284429ec26fd), [2221946](https://github.com/complexdatacollective/network-canvas-monorepo/commit/222194676fd6ef48682e737e74baa70d2cb7b04f), [a441dc8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a441dc8d0631bad6e6e4896c585ae5fb5f4caaa4), [35cd87b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/35cd87bae1c43d1ae8eb5d91f5834a74b83725e3), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [20cd773](https://github.com/complexdatacollective/network-canvas-monorepo/commit/20cd773b0ef51a9a8bcf4896205216e9a6f68727), [5a706c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5a706c9ef0b8f38fa89b0d7e312bbc5fdf0d4a9a), [b1ba41f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b1ba41f43dfc8294f5783d2ed7a83e6160f031d7), [a3d63d1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a3d63d15d33fb591613d371258f7218b98898094), [92dece3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92dece3e675c3207fafb7b3141d14e61e56c4f02), [3f3397a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3f3397ae06c56dcc4eac6ab150e922fb6b3882d7), [74074b3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74074b34055f6aca946494d7d278d4f797329d0a), [dd7498b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dd7498b7e020335226ddf7096db44e97d1307ff9), [087f8fa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/087f8fa5a6fb7abe92e4808fe3959323e9e3cb11), [74763f9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74763f9d56744ce4eb74489832439f40fff2ae8f), [1a32a22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1a32a22236f44a828bfee81615310730a44e0a09), [614ea98](https://github.com/complexdatacollective/network-canvas-monorepo/commit/614ea98e6ef3426e57d6a7b75095d829c9cc3ad9), [3393bd4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3393bd421828148c783de28bd173578547951729), [5f835c7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5f835c7222e9c469b570ec35f7f73b5404b9dced), [ad201b2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ad201b20d586082ba4f20d06961177fa74149db6), [2b8b262](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2b8b262180844fd65bb55d1bb6fef7d6efba856c), [adeffb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/adeffb0b18f3d8bec9d520f539262fc55dd9f314), [276e1ef](https://github.com/complexdatacollective/network-canvas-monorepo/commit/276e1efcee5b0ce2f03198ba24289505a1fd7889), [7b38b84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7b38b84c6df8324e1798c2c305142d72cb289c6f), [7b5c54c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7b5c54cc7bbef574329e8c43b00fed84a1605932), [332df6a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/332df6ae2b31b24b4da8d109c8a221cab6c1e494), [b4bc4c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b4bc4c1e8e984545ab707101ace9cba9ab8e02d7), [a958ff6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a958ff6998a9546a94ba9eaa387e96289eb4e6cb), [4f8334a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4f8334a8c2d70a9fae7022abbeb21f8b246a8065), [d343ace](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d343ace793f67d81d9e888ec381ce1a639430fa9), [baf5ad7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/baf5ad7f0008986880bbdace7461b05dbfb40169), [fb5a9b1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fb5a9b143805085701026350697339bfa3c8fb2f), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [a7ca9c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a7ca9c137e5031acc3744a8024edb6f23898cfeb), [db2d4e0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db2d4e05b4089bff5aa728e7b18df9458060d644), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a), [6079888](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6079888937a32353bda1ccba451bc38f8755b19c))
  - @codaco/fresco-ui@9.0.0
  - @codaco/interview@12.0.0
  - @codaco/protocol-validation@16.0.0
  - @codaco/protocol-utilities@6.0.0
  - @codaco/shared-consts@7.0.0
  - @codaco/app-i18n@0.4.0
  - @codaco/tailwind-config@2.0.0
  - @codaco/art@0.2.0

## 8.5.3

### Bug fixes

- Architect no longer stops with an "insertBefore" error for people whose Chrome is set to always translate English. Architect is already shown in your own language, but while it loaded it told the browser the page was English, so Chrome translated it anyway. Architect now gives your language to the browser before the page finishes loading.
- When you preview a Name Generator or Name Generator Roster stage that has a maximum number of people, adding people quickly can no longer go past the maximum while the last additions are still being saved.

## 8.5.2

### Bug fixes

- Older protocols that would not open with an "Unrecognized key: parameters" error now open. This happened when an attribute's type or input control had been changed in Architect Classic, which left behind settings the new attribute type cannot use. Opening the protocol now removes those settings and lists the change in the upgrade notes.

## 8.5.1

### Bug fixes

- Option labels show their formatting again. The option rows of a variable's choices, the read-only options table, and the shape picked for each value showed a label's markdown and escape codes (`**Regularly**`, `&lt;3`, `Don&#39;t know`) instead of the formatted label, and a screen reader read the shape picker's name the same way.

### Interview changes (seen in Preview)

These fixes to the interview are shared with Interviewer and Fresco.

- Network Composer's group names, in the Groups list and on the group buttons for selected people, show their formatting instead of their markdown.
- A screen reader now reads a toggle button option, and the chosen point on a Likert scale, by its label as shown rather than by its markdown.

## 8.5.0

### New features

- **Ready for Architect 9.** Architect 8 can now run inside Architect 9, on the same site, so you can keep editing schema 8 protocols after Architect 9 ships. There it is the protocol editor alone: Architect 9 opens your schema 8 protocols in it, and closing the editor takes you back to Architect 9. Architect 8 on its own works exactly as before.
- **Open protocols sent from Sketch.** A study design you send from Sketch opens in Architect as a new protocol in your library, ready to edit.

### Interview changes (seen in Preview)

These improvements to the interview are shared with Interviewer and Fresco.

- **Dragging on touch screens.** Dragging people out of a scrolling area now goes the way you'd expect. In the Sociogram's bin you can drag a person straight up or diagonally onto the canvas, and swiping sideways scrolls the bin. In the roster and name generator panels, swiping up and down scrolls and dragging sideways moves a person. To drag along the direction an area scrolls, hold the person still for a moment first.

### Bug fixes

- The update check now offers the newest release, not whichever release GitHub lists first, so a fix for an older version is never offered as an update to a newer one.
- The released app no longer includes the developer test protocol and its media, among them a 24 MB video.

## 8.4.0

### New features

- **Seven new languages.** Architect is now available in Brazilian Portuguese, Dutch, French, German, Italian, Simplified Chinese and Traditional Chinese, as well as English and Spanish. Pick one from the language setting, which now has a search box, or let Architect follow your browser's language. The interview controls participants see in Preview are translated too; your protocol's own text stays in the language you wrote it in.
- **Faster start in any language.** Architect now downloads only the language you use rather than every translation. If a language can't be downloaded, Architect keeps working and offers to reload. The installed offline app still includes every language.
- **Browse a protocol that's open in another tab.** When a protocol is already being edited in one tab, a second tab can now open every page of it in read-only mode, with a banner explaining why. You can still search, preview, print and download it, and the tab becomes editable as soon as the other one closes the protocol.
- **New template: Help-Seeking After Intimate Partner Violence.** This built-in template shows encrypted attributes in use: the names and private notes a participant records about people are encrypted with their own passphrase, while relationship types, disclosure, reactions and the services they use stay readable for analysis.
- **Templates first for new users.** The home screen opens on the Templates tab when you have no recent protocols.
- **Paste to upload.** You can paste a file onto a selected file drop area.

### Interview changes (seen in Preview)

These improvements to the interview are shared with Interviewer and Fresco.

- **Passphrase-protected answers.** For studies that protect answers with a passphrase, protected answers are no longer lost or saved in a way that can't be read back, and participants are told when an answer wasn't saved so they can try again. Once some answers are protected, a passphrase that can't read them is turned away with a message, so a typo can't start protecting new answers with a different passphrase. The passphrase button is now available on phones and portrait screens.
- **Family pedigree.** Complex families now draw correctly, including half-siblings, step-parents, chains of partnerships and children whose parents aren't a couple. A participant's chosen terms are kept when the pedigree is reopened, and the "finalized" notice no longer hides the bottom of a tall pedigree.
- **Network Composer.** Changes in the side panel are saved when the panel closes instead of being lost, and undo and redo now update the panel.
- **Accessibility.** Screen readers name each person by the label on their node, and audio or video without a description is announced by its name rather than its filename.
- **Privacy.** Analytics no longer include protocol details such as codebook type names or validation messages, and analytics and error reporting run only from code shipped with the app.

### Bug fixes

- Text in angle brackets in introductions, prompts and labels now appears in the interview. Fields saved by an earlier version need to be edited once.
- Changing language with a stage editor open no longer loses files imported in it.
- Sociogram, Narrative and Network Composer stages with an image background can be saved after changing the node type.
- Cancelling an unchanged Sociogram prompt no longer asks to discard changes.
- Turning on roster search in a Name Generator for Roster Data stage now starts at High accuracy, so Finished Editing no longer refuses the stage until the slider is moved.
- The Skew circle sizes switch now shows on for backgrounds that don't set it, such as the sample protocol's Narrative stage, matching what interviews draw.
- The example names under a type's name field are now valid in every language.
- Deleting a codebook entity or variable waits until it's done and shows an error if it fails.
- The "Return to Start Screen" button is no longer cut off.
- Long ordinal bin labels are no longer cut off.
- Names that couldn't be added on a name generator are no longer cleared.
- Navigation buttons stay on screen on small phones and at larger text sizes.
- Dropping a file onto a busy or disabled drop area no longer opens it in a new tab.
- The hourly update check no longer reports false errors when offline or in Firefox.
- Updated third-party libraries.

## 8.3.0

### Minor Changes

- a749731: Every stage editor is now the shared protocol-builder editor, and Architect has
  one implementation of every stage-editing control rather than two. Each
  interface keeps the same sections, fields and saved protocol, and gains a
  section outline that says which parts of the stage still need attention. Undo
  and redo now cover saved changes to the protocol rather than unsaved typing
  inside an editor, and changes made to the codebook while a stage is open are
  kept when the stage edit is cancelled — an attribute belongs to the codebook
  every stage collecting it shares, not to the one stage being edited.

  Rules that contradict each other are now reported in the words that say what to
  do about them, rather than the technical diagnostic written for a validation
  report. A protocol that has recorded nothing about the participant yet can now
  gain its first list-of-answers or scale attribute from a form field, and a new
  node or edge type takes the next colour in its palette rather than always the
  first.

  The app's own copies of the field, rule, validation and parameter editors have
  been removed, along with the editing state they needed. The printable protocol
  summary now reads a rule back in the same words the rule list does. One sentence
  changes: a rule asking whether the participant has answered one of their own
  attributes at all printed as "Ego where Age", a clause with nothing after it,
  and now prints as "Ego has Age". Every other rule reads as it did, and nothing
  about a saved protocol changes.

- 86aecd1: Choose English, British English, or Spanish for Architect. Language settings are saved on this device and apply to editor controls, guidance, dialogs, reports, and built-in preview controls. Preview menus can select their own interface language, while protocol-authored questions, labels, options, and data stay unchanged.
- e322f90: Open a protocol whose resources are missing, and never write one that is

  A protocol whose archive was missing one of its files could not be opened at
  all, in any version of Architect. Architect now opens it, says which resources
  are missing, and offers to add the files from Resources — every stage, prompt
  and variable in it stays exactly as it was. Interviewer and Fresco still refuse
  such a protocol, because a resource that never loads would surface to a
  participant mid-interview.

  Downloading a protocol whose resources cannot all be read is now refused rather
  than quietly producing a file without them. That file could not be opened
  anywhere: dropping a resource left the stages that used it pointing at nothing.
  Nothing is lost by refusing — the protocol stays in your library exactly as it
  was, and the message names the files to restore.

  A protocol archive whose contents are damaged is now described as damaged,
  instead of falling back to "could not be opened". The message shown when a
  protocol refers to a file it does not contain names the resource as you named
  it, rather than its internal filename.

  Opening a protocol that turns out to be damaged, unreadable, or too old to
  upgrade is no longer recorded as an application error by Architect or Fresco.
  Those are answers about the file, and recording them buried the failures that
  are real faults; the kind of problem is recorded instead, which also keeps your
  own resource names out of analytics.

  Fresco now reads archives through the shared reader, so the limit that protects
  against a maliciously compressed protocol applies to its imports too, and its
  media is resolved against the manifest that shipped inside the archive.
  Interviewer reads a pending protocol's name under the same limit.

  **Breaking (`@codaco/protocol-validation`):** `extractProtocol` and
  `extractProtocolFromZip` no longer throw when the manifest names a file the
  archive does not contain. They return it in a new `missingAssets` array and
  leave the policy to the host; call `missingAssetsError` to raise the refusal
  runtimes share. Also adds `createNetcanvasReader`, for hosts that read
  `protocol.json` and the media separately under one shared inflation limit,
  exports `getProtocolFileErrorKind` for classifying a failure without formatting
  a message, and adds `unreadable-entry` to `MalformedNetcanvasReason`.

- 29b11be: Built-in interview controls, help, validation, dialogs and accessibility messages
  are available in English, British English and Spanish. The interview menu now
  includes an interface language chooser, with all messages available offline.

  Hosts can pass a preference or an already negotiated language through
  `Shell.requestedLocale`; the interview package finds the best match among its
  own supported languages. `onLocaleChange` lets hosts persist menu choices, and
  `InterviewI18nProvider` gives inline field previews the same negotiation and
  catalogs. Language changes preserve entered answers, open forms and the current
  interview position. Protocol-authored content and research values keep their
  existing language and meaning.

- aab7516: Architect and Interviewer share one interface-language switcher. In Architect
  it sits in the header navigation and names the language in use, written in
  that language; in Interviewer it is a globe button in the home status bar.
  Both open a list of every interface language, each written in itself. The
  first entry, Automatic, says which language the browser currently resolves to,
  and while it is chosen the switcher names that language rather than announcing
  itself as automatic.

  Choosing an entry applies at once and closes the list. A choice that could not
  be stored is reported in the list's footer, with a button to try again.

  Architect's language dialog behind the translate icon is retired in favour of
  the header switcher. Interviewer's settings dialog, welcome screen and setup
  wizard keep their language selects.

  For anyone building on `@codaco/fresco-ui`: `navigation/LocaleSwitcher` is the
  new component. It takes the app's locale registry, the stored preference, the
  locale automatic resolves to, the host's save state, and whether it persists
  to a device or an account; its own chrome is translated once under
  `frescoUi.localeSwitcher.*`. `display` chooses what the trigger shows beside
  the globe — `label` always names the language, `icon` never does, and
  `responsive` drops the name once its container is narrower than 36em.
  `searchable` adds a search box, for a host offering more languages than a list
  can carry comfortably; it is off by default and matches a language by its own
  name or its tag. A host whose bar dresses its own controls hands the trigger
  element in as `renderTrigger`; Architect's header does, so the switcher sits
  in its navigation list styled like the links beside it.

### Patch Changes

- 486ad48: Choosing an attribute is a searchable window again. Every control that asks
  which codebook attribute something records — a form field, a prompt, a rule, a
  pedigree slot, quick add — now opens a window with a search box and a keyboard
  navigable list, instead of a dropdown you had to scroll. Each attribute is
  shown with the kind of answer it holds, so a type carrying dozens of them can
  be read at a glance, and the arrow keys and Enter take a row without reaching
  for the mouse.

  Where a control lets you invent an attribute, you do it from the same window:
  type a name nothing matches and the first row offers to create it. A name the
  type already has, or one holding characters the export formats cannot carry,
  says so on the row before anything is written.

- 043c098: Error messages inside a list item in Architect, such as the one under a
  yes/no attribute's answer labels, can be read again. They were red on the
  slate blue row and almost invisible. They now appear as white text in a red
  box, the same treatment Fresco UI already uses for errors on coloured
  backgrounds. Other destructive text on these rows, such as the required-field
  marker, is drawn in a light tint that stays legible against the row.

  In Fresco UI, `FieldErrors` now draws its messages as that red box by default
  when it sits inside `<Surface series="accent">`; pass `variant="text"` to keep
  plain text there. In the default theme's dark mode the box uses dark text
  instead of white, which read at 3.85:1 on the brightened red there and now
  reads at 5.06:1; every other theme draws it as before. A new `useSurfaceSeries`
  hook, exported from `@codaco/fresco-ui/layout/Surface`, tells a component
  whether it is inside an accent or a default Surface.

  Destructive text across the library, such as required-field markers, inline
  error lines and the weak password label, now uses `text-destructive-ink` rather
  than `text-destructive`, so an accent Surface can give it a legible colour
  without changing destructive buttons and badges. `getPasswordStrength` returns
  `'text-destructive-ink'` as the `colorClass` of a weak password, and the
  `PasswordStrength['colorClass']` type changes to match.

- 55bf4da: Links inside a list item in Architect, such as a link in an Information stage's
  text block, can be read again. They were coral on the slate blue row and almost
  invisible. They are now white and underlined, so they stand out from the text
  around them.
- a75437b: The Sociogram, Narrative, Network Composer, Geospatial, Family Pedigree,
  Narrative Pedigree and Anonymisation stage editors say what Architect 8.2.5
  said again. 110 section titles, descriptions, field labels, hints and
  placeholders go back to the released wording in English and Spanish, and the
  hints, placeholders and empty states the rebuild invented — which Architect
  never showed — are gone. The Mapbox API key hint carries its documentation link
  again, a canvas tick list with nothing to offer says so inside the list
  itself, instead of rendering an empty box, every disease and map-highlight
  colour is announced by its name ("Neon Coral", "Sea Green") rather than by its
  position, and the at-risk explanation cites Bennett et al. (2022) as it did
  before.
- 91a25de: The stage editor's shared sections and its form-family editors say what
  Architect has always said. Section titles, descriptions, field labels, hints,
  placeholders and empty states across the subject picker, stage filter, skip
  logic, task introduction, page content, prompts, sort order, background, side
  panels, quick add, the form-fields section and the attribute editor now match
  the released wording word for word, in English and Spanish, and around sixty
  invented hints and placeholders that Architect never showed are gone.

  The stage filter's description now says what that section does: "Create rules
  that filter which nodes or edges are displayed on this stage."

  Three explanations come back with it. The background image picker and the
  input-control picker link to their documentation pages again; choosing an
  attribute that already exists explains why the list of input controls is short
  ("Attribute type is locked") and choosing a control for an attribute being
  invented says which type it will create; and a form field's collapsed row
  names its attribute type and input control in the reader's own language,
  filled in that type's colour, instead of showing a raw schema token.

  A validation rule is now called the same thing everywhere: the names come from
  `@codaco/protocol-validation`, which is what a protocol's own validation errors
  already use.

  Colour swatches announce the colour they are rather than their position in the
  palette — "Sea Serpent" rather than "Node color 2" — for everyone choosing one
  with a screen reader. Architect's own colour picker in the codebook reads its
  swatch names from the same list, so the two announce a swatch identically.

  For anyone building on `@codaco/fresco-ui`: a field's hint is now given to
  `Hint` as its `hint` prop, with a field's validation summary as a separate
  `validationSummary` prop, so a field carrying both keeps them as two
  paragraphs. Passing the hint as children still works and renders as before.
  A `Badge` given both a `color` and `variant="outline"` now reads in the surface's
  own text colour instead of the theme colour, which most of the palette does not
  reach 4.5:1 against a wash of itself; the colour is still the badge's border
  and background.
  A filled `Badge` now reads in whichever of black or white contrasts better with
  the colour it is filled with, worked out from that colour rather than assigned
  by hand, so every colour in the palette carries a readable label. The palette
  itself is exported as `BADGE_COLORS`.

- 39e178b: Editing a form field is a two-pane dialog again. The field's settings stay on
  the left; on the right is the question as the participant will meet it, in the
  interview's own theme, and it can be answered — "Check response" runs the rules
  the attribute carries, so a researcher can see what a participant would be
  told without leaving the dialog. The preview follows what is being typed or
  chosen, including the values, control settings and rules authored in the
  dialog itself, and answering it changes nothing about the protocol. Below the dialog's
  breakpoint the two panes stack into one column. It appears wherever a form
  field is authored: ego, alter and relationship forms, a name generator's form,
  a family pedigree's family-member form, and the network composer's node and
  connection forms.
- 50afa35: The name generator, census and bin stage editors say what they said before the
  protocol-builder rewrite. Every section heading and description, every field
  label, hint, placeholder and empty state across the three name generators, the
  Dyad, One-to-Many Dyad and Tie-Strength censuses and the Ordinal and
  Categorical bins is Architect 8.2.5's wording again, in English and in Spanish
  — so "Prompts" is "Prompt collection", "Card details" is "Card display",
  "Roster order" is "Roster sorting", "The bins" is "Categorical response", and
  the ~30 hints and empty states the rewrite invented are gone. A side panel's
  data source is once more labelled by the panel's number, and the censuses name
  their prompt group and their connection control the way each of them used to.
  A Tie-Strength Census prompt no longer raises a notice above its prompt box
  telling the researcher to write a question every point of the scale can
  answer, which disagreed with the hint under the box asking for one answered
  yes or no; Architect's hint is the only guidance there, as it was.
- ce5e872: The node type editor offers the icons themselves again, and the dialogs it opens
  close instead of vanishing.

  Choosing a node type's icon is a search through the icons again. The field had
  become a plain text box asking for an icon's name typed exactly — so the only
  way to find one was to know it already, or to guess and be refused. It is a
  searchable list again, each icon shown as itself: type a few letters and pick
  what you see. Both sets are offered, Network Canvas' own icons first and then
  Lucide's, and the search matches either way of writing a name, so "user plus",
  "user-plus" and "userplus" all reach the same icon. Where the list is longer
  than it shows at once, it says so rather than stopping silently.

  Every Network Canvas icon can now be chosen, not just the two that name the
  buttons an interview offers. A type whose icon was any of the others — set in an
  older version of Architect, or by hand — opened onto an empty field asking the
  researcher to choose an icon, with no way to choose the one it already had.

  The dialogs in the stage editor close instead of disappearing. Creating or
  editing a node type, inventing an attribute, editing the values or rules an
  attribute collects, and setting a map's starting view all vanished the instant
  they were dismissed, which read as the screen flickering rather than as the
  dialog going away. They now animate out the way every other dialog does. One
  exception remains and is deliberate: finishing an attribute you were inventing
  takes the row out of inventing anything in the same moment, so that dialog still
  goes at once.

- cbfd411: The rules an attribute's answers have to satisfy can be edited again where the
  attribute is chosen. Every picker that binds an attribute a participant types
  into — the quick-add name generator's, the Network Composer's quick add, the
  Family Pedigree's display label, and a categorical bin's follow-up "other" bin
  — now carries a "Validation" section that opens on the attribute's own rules.
  It starts open when the attribute already has rules, offers every rule the
  attribute's kind of answer can carry, and writes each change straight to the
  codebook: cancelling the stage edit does not undo one, and saving the stage
  does not commit one. Switching the section off clears the attribute's rules.

  Quick add previously said only that its attribute could be left empty, and
  offered a single button that made an answer required and could not be undone.
  An attribute created from a quick-add box is once again born requiring an
  answer — what the participant types there is the only thing they give — and
  that requirement can now be taken off again.

  Every rule that takes a number now has buttons to raise and lower it by one,
  named for the rule they move, and holds what is typed until the box is left,
  Enter is pressed, or a step settles it — so a maximum raised from 5 to 40 is no
  longer judged at every number it passes through on the way.

- fced7d0: Creating an attribute is now offered from inside the attribute window, in every
  editor that offered it. Where a stage editor used to carry a separate **Create
  a new … attribute** button beside the control, searching for an attribute and
  finding that it does not exist are one act: type the name into the window, and
  the first row offers to create it — on the name you just searched for, with a
  name the type already holds, or one the export formats cannot carry, refused on
  that row before anything is written. In a form field, including a network
  composer field, whatever else the new attribute needs — its list of values, a
  scale's end labels, a date's range — is filled in on the field itself. In the
  other editors, kinds of answer a name cannot finish — a list of values, a
  scale — open the codebook's own editor already holding the name. Network
  composer form fields can invent an attribute this way too, which they
  previously could not.

  The window itself says what it can do. Where a control only chooses from what
  already exists, its search box is called **Find an attribute** rather than
  **Find or create an attribute**, so a researcher using a screen reader is told
  the same thing its placeholder has always said. And a stage that stops taking
  changes while the window is open — because a colleague took the section, or the
  protocol was closed — stops offering to create as well as to choose, rather than
  offering a write that would only be refused.

  Rules for an attribute a form field is inventing can now be set before the field
  is saved. Making a new answer required, or bounded, used to take saving the
  field, reopening it, and finding the rules in a second dialog; they are now set
  alongside the attribute and written with it.

- 94c06e4: Node and edge types can now be made and changed from the control that picks
  them, in every stage editor. **Create new node type** and **Create new edge
  type** sit under the picker itself, and **Edit this node type** opens the type
  the stage already holds, so its name, colour, shape or icon can be changed
  without leaving the stage. A Family Pedigree on a brand-new protocol no longer
  stops at "No node types currently defined" with nothing on screen saying where
  node types come from, and the separate create buttons the network composer, the
  census family and the subject sections each carried are gone — there is one
  place to make a type, and it is where you were already looking for one.

  A network composer form field can now invent the attribute it records. Choosing
  the input control decides what kind of answer the new attribute holds, its rules
  are set in the same dialog, and both are written when the field is saved.

- 2eafe92: `Modal`'s `forceBackdrop` prop is gone: every nested surface now dims what is
  behind it, so there is nothing left for a caller to opt into.

  A dialog opened from inside another dialog dims what is behind it. Reaching for
  the attribute picker from an edit prompt dialog, or opening an attribute's
  values, left the dialog underneath at full strength, so the two surfaces read as
  one crowded screen rather than one on top of the other. Every nested surface now
  carries its own dimmed, blurred layer, so the deeper you go the further back the
  rest of the screen sits.

  Editing a node type no longer restates its own title. The dialog said "Edit this
  node type" and then immediately said "Edit node type" again above the first
  field. Its fields are now grouped under the four topics they belong to — the
  type's identity, its colour, how its nodes look, and the icon the interface
  shows — and its Cancel and save buttons sit in the dialog's footer with the rest
  of the dialogs', rather than partway down the form. The same restatement is gone
  from the disease, nomination, content item and dyad-census prompt dialogs, whose
  single group repeated the title it sat under; what that group explained now
  introduces the dialog itself.

  A node type can map its nodes' shapes to an attribute's answers again. The
  feature was missing from the node type editor altogether, so a protocol that
  already mapped shapes could be opened, saved and handed back with the mapping
  intact but invisible and uneditable. Choose an attribute and each of its answers
  takes the shape you give it; for a number or a scale, set one or two thresholds
  and the shape changes as the answer crosses them. It says which answers still
  have no shape of their own, refuses a save that has no threshold to act on, and
  tells you when an attribute it was pointing at is no longer one shapes can be
  mapped to.

  The colour picker shows which colour is chosen. Each colour is a circle of
  itself outlined in the ink around it, and the chosen one carries a thick ring in
  the selection colour the rest of the interface marks a chosen thing with —
  previously it was ringed in its own colour, which is the one outline it cannot
  be told apart from. Keyboard focus draws that same ring rather than a second one
  of its own, so a chosen swatch no longer changes shape merely by being focused.
  Pointing at a swatch grows it instead of drawing a faint copy of the chosen
  ring, so an offer can never be mistaken for an answer.

  The buttons that create and edit a node type are the size every other button is.
  They were drawn small, which read as a lesser action than the one they perform.

  Architect's section list stays clear of the menu bar. The list down the left of a
  stage editor is meant to hold still while the stage scrolls past it, but its top
  was measured from the top of the page rather than from the bottom of the menu
  bar, so its first entries slid underneath the bar and out of sight. It now
  measures the bar, follows it if it changes height, and jumping to a section
  leaves the section's own heading clear of the bar instead of tucked behind it.

  A categorical or ordinal attribute's answers are edited where the attribute is
  chosen. Choosing an attribute for a form field, a composer row, a bin prompt or
  a tie-strength prompt put its answers behind a "change this attribute's values"
  dialog; the list of answers, and a yes-or-no attribute's two words, now sit
  under the attribute you picked, and are saved by the same button that saves the
  rest of the row. An attribute whose answers an interface owns, or one you are
  only allowed to read, shows them without offering to change them and says why.
  A yes-or-no attribute you invent while filling in a row can be given its two
  words as you invent it, rather than becoming editable only the next time the
  row is opened.

  The rules an answer has to satisfy are set in the Validation section, not a
  dialog of their own. A button reading "set rules for this answer" opened a
  dialog Architect never had, and in the edit prompt dialog that button and the
  Validation section were both on screen at once, each offering to set the same
  rules. There is now one Validation section, in the place Architect put it, built
  from the same switches, boxes and menus as every other field — and the rule
  groups are drawn the way Architect drew them, each group titled on its own
  border with its rules reading as on or off at a glance, with the explanation of
  what each rule needs beside it and any complaint about a value under that value.

  The edit field dialog is arranged the way Architect arranged it. The input
  control was under "Attribute selection", which is where the attribute is
  chosen, not where the field is configured; it now sits at the end of "Field
  configuration" after the question text, the hint and the validation-hints
  switch, with the attribute's own answers and the Validation section below.

  An attribute can be renamed from its pill again, wherever the pill is shown. The
  only place an existing attribute's name could be changed was the attribute
  editor, behind the buttons for its answers, parameters and rules — so renaming a
  plain text attribute had become unreachable. Clicking the pill, or pressing
  Enter or Space on it, opens a box on the name it already holds; the new name has
  to be given, has to be one the entity type does not already use however it is
  spelled, and has to be one the protocol can store. A name a colleague's open
  section is holding says who is holding it and keeps the old name rather than
  failing. Cancelling, pressing Escape or clicking away puts the old name back and
  returns you to the pill, and each of editing, renaming and cancelling is
  announced once.

  An option's label is written as rich text everywhere it can be written. The
  label of a categorical or ordinal answer is shown to participants as markdown,
  so bold and italic have always reached them — but only the codebook's own
  editor offered them, and the same label reached from a bin's stage editor was a
  plain box. Every place a label can be edited now offers the same restricted
  editor, with bold and italic and nothing else. A label that is typed with a
  literal asterisk, underscore, hash or backtick keeps that character in the
  interview rather than turning into emphasis or a heading, which the plain boxes
  could not promise. The two answers of a yes-or-no attribute are written the
  same way, and the check that refuses two answers with the same label now asks
  one question from every surface instead of four slightly different ones.

  A node type's shape is chosen from the shapes themselves. The default shape, and
  the shape each answer or threshold of a shape mapping maps to, were dropdowns
  listing the words circle, square and diamond; they are swatches again, drawn in
  the type's own colour, as Architect drew them — so the choice is made by looking
  at what a participant will see. A threshold box left empty now goes back to the
  number that is actually stored rather than saving a number it is not showing,
  adding a threshold starts it on a number you could have typed rather than on a
  floating-point remainder, and no further threshold is offered once the
  attribute's range is used up.

  The warning that an attribute offers more answers than a screen can draw appears
  while you are adding them. It counted the answers the codebook had already
  stored, so adding a sixth value to a bin prompt or a tie-strength scale said
  nothing until the save — which closes the dialog, so it was never read at all.

  Saving a prompt no longer writes back answers you did not touch. The list of
  answers under an attribute is filled in from the codebook, so every save used to
  write it back; a colleague who added a value while you were rewording the prompt
  had it taken away again by your save, with nothing on either screen saying so.
  A list nobody edited is left alone.

  Renaming an attribute from its pill holds until the codebook answers. Pressing
  Escape or clicking away while the rename was still being written said the edit
  was cancelled while the new name landed anyway. Both ways out now wait, as the
  Cancel button already did, and what you are told is what actually happened.

- d3ee03f: The stage editor's sections are as wide as they used to be. Gutters were being
  spent out of the column's own maximum width rather than outside it, so every
  section on a stage editor was drawn 48 pixels narrower than intended.

  A pedigree remembers the terminology you saved. Choosing "gendered", saving,
  then switching the framing to a participant choice and back put "gamete" in
  the box again — the terminology the stage was opened with rather than the one
  you had chosen and stored. It now restores what you last saved, whether or not
  you changed it before the save.

  The map preview draws a real map again. Setting a geospatial stage's starting
  view said the map could not be drawn here and left you typing coordinates by
  hand; it now opens the map your chosen API key and basemap produce, which is
  the map the participant will see, so the view is framed against it. A protocol
  whose stored key has no value in it says that instead, and points you at a
  different key or the coordinate boxes.

  A rule reads back with the same attribute pill as everywhere else — filled and
  coloured for the kind of answer it holds, rather than a plain outlined chip. An
  attribute the codebook no longer has still appears, marked in the destructive
  colour and described as missing, so you can see what the rule is pointing at
  and repair it.

- c632e51: Architect's in-process protocol-builder router now reads the authoring contract
  from `@codaco/protocol-builder-core`, the host-neutral half of the
  protocol-builder package. Nothing a researcher sees or does changes.
- 88f4d4b: A long attribute name no longer pushes the rest of the codebook table off
  screen. The name is cut short with an ellipsis, and the full name is still in
  its tooltip.

  The printed protocol summary shows stored values exactly as they are saved,
  instead of breaking them across lines with hyphens. The summary page also has
  the same margin at the edges as the Codebook and Resource Library pages.

  On a phone, the list of interfaces for a new stage now fits the screen, and
  every title and description can be read.

  A video preview keeps its playback controls inside the window.

  While you edit a choice value, its confirm button is now the same size as the
  delete button beside it.

  When you create an attribute on the Codebook page and choose its type, the
  values it needs now scroll into view instead of appearing below the window's
  visible area.

  When a toolbar is too narrow for all its buttons, it now fades the edge where
  more buttons are hidden, so it is clear the toolbar can be scrolled. This
  includes the Background Creator toolbar. The toolbar at the bottom of
  Architect's screen also scrolls to show its last button, such as Download.

  `SegmentedToolbar` has a new `restAt` prop. Set it to `"end"` to show a
  toolbar's last button, rather than its first, when the toolbar does not fit.

  A field's error message now has space between it and the control above it,
  instead of sitting right against it.

  `ScrollArea` now fades the correct edges when it scrolls sideways in a
  right-to-left language.

- 2e4621d: Stop the rule builder marking its container with `aria-required`. The rule
  builders behind a stage's Skip Logic and Filter sections are regions of controls
  rather than a single input, so the form's identity lands on a `role="group"`
  element — and `group` is not a role that supports `aria-required`, so axe
  reported a critical `aria-allowed-attr` failure on every editor that mounted a
  required rule set. ARIA 1.2 made `aria-invalid` global, so the group keeps that.
  The requirement still reaches assistive technology the way it already did: the
  visible marker on the "Rules" label and the visually hidden "Required" element
  the group's `aria-describedby` names.
- 333bb75: The list of a stage's sections beside the stage editor is now drawn by
  Architect itself rather than by the shared editor inside it. It sits in the
  same place, at the same width, lists the same sections with the same states,
  and still moves you to a section when you choose it — nothing about editing a
  stage changes.

  A save the protocol refuses now says what it refused above the form as well,
  one sentence per problem, each naming the section that holds it, instead of
  the general "this stage is not finished" line on its own.

- 0968b01: Response options read in full in the categorical and ordinal bins. A researcher
  can write an option as a whole sentence — "Previously involved in the criminal
  legal system, but not currently" is an ordinary thing for a study to ask — and
  the bin now sizes that text to the room it actually has, a step at a time, in
  place of cutting it off mid-word. Where a bin is too small to hold every word
  even at the smallest readable size, the text fades at the edge rather than
  stopping without warning, and the whole option is still read out by a screen
  reader.

  Two ways an option could disappear entirely are fixed. In a tall window, an
  ordinal bin's heading could be pushed out through the top and bottom of its own
  panel, leaving a coloured band with nothing in it. In a narrow one, the labels
  were cut part-way through a line of text.

  A bin that holds people shows who is in it underneath the option, as before. It
  now steps aside when the option itself needs the room, instead of being cut in
  half, and comes back as soon as there is room again.

  Emphasis authored in an option — **bold** or _italic_ — now reads as emphasis
  against the label's own weight, and a screen reader is handed the words without
  the markdown around them.

- cd75518: Require an answer in the bundled protocols' quick-add and "other" fields

  Quick-add name generators and the follow-up question behind a categorical bin's
  "other" option used to require an answer on their own. They now follow the
  validation set on the attribute they write to, and upgrading a protocol to
  schema 8 adds `required` to those attributes so nothing changes for existing
  studies. The protocols bundled with Architect and Interviewer were never
  upgraded that way, so participants could leave these fields blank. The sample
  protocol, the development protocol and the Colored Eco-Genetic Relationship Map
  (CEGRM) template now require an answer in those fields again.

- e6dbaac: Canvas, pedigree and anonymisation fixes in the stage editors:

  - Narrative presets again offer attributes another interface records, such as
    the participant marker a Family Pedigree keeps. A preset positions, groups
    and highlights by an attribute without writing it, so these are exactly the
    attributes it exists to look at.
  - The Family Pedigree's family-building prompt takes full markdown again, so a
    link or a second paragraph in a stored prompt survives being opened and
    edited instead of being flattened to one line.
  - Choosing "let the participant choose" for a pedigree's framing and then going
    back to a fixed framing puts the terminology the stage was saved with back,
    rather than leaving the control empty and refusing the save.
  - A geospatial prompt is refused at save when its location attribute is one a
    form elsewhere collects, instead of saving a stage only protocol validation
    would object to. A prompt re-saved on the attribute it arrived with still
    saves.
  - The geospatial starting-view map is drawn on the basemap the stage is set to,
    so the view is framed on what the participant will see.
  - Each node type in the Anonymisation stage now has its own switch, and
    switching one off stops encrypting every attribute of that type at once,
    after confirming. A type's switch follows the protocol while the editor is
    open, so an attribute a collaborator starts or stops encrypting shows up on
    the switch and in its list rather than leaving the stage saying that type
    protects nothing. An editor that loses its lock while that confirmation is on
    screen no longer carries the change out, and says why.
  - The Anonymisation stage's remaining sentences are Architect's own again: the
    section says values for encrypted attributes are not stored in the database,
    a type's switch says it enables encryption for attributes belonging to that
    node type, and the confirmation before a whole type is cleared reads as it
    did in Architect, in English and in Spanish.

- e87f8f5: The last four dialogs that vanished instead of closing now animate out, and a
  CI guard keeps the next one from regressing.

  Dismissing a dialog used to remove it from the screen instantly, which read as
  the screen flickering rather than as the dialog going away. Four were left after
  the first pass: Interviewer's export dialog, its unlock and passphrase-recovery
  dialogs, and Architect's report that a protocol has become invalid. All four now
  close the way every other dialog does.

  Nothing of a passphrase now outlives the dialog it was typed into. The unlock
  dialogs hold their form outside the dialog itself, so keeping the dialog on
  screen long enough to animate away also kept what had been typed into it; the
  form is now emptied as the dialog closes.

  Internal only: the repository's build-time scripts and CI guards move from
  `scripts/build/` to `scripts/buildtime/`. Three separate ignore rules — git's,
  the linter's and the formatter's — all match `**/build`, which meant those
  fourteen files needed a forced `git add` to be committed at all and were never
  linted or formatted; eight of them had drifted. Nothing emits to a `build`
  directory in this repository, so the collision was the name alone.

- 90b08cd: A removed row of an `ArrayField` stays mounted while it animates away, and for
  that moment it was still a row: in the accessibility tree, in the tab ring, and
  answering to every query for one of its controls. It is `aria-hidden` and
  `inert` for the rest of its life now, so nothing that asks the list what it
  contains can reach a row that has gone.

  That window was long enough to send focus to a control that no longer exists.
  Architect's list field decides where focus goes after a removal by asking the
  list which Remove controls it holds — the row that took the removed one's place
  — and asked inside the window it counted the dying row and answered with its
  own Remove button. Focus landed on a node destroyed a fraction of a second
  later and fell back to the page header, which is the outcome naming a target
  exists to prevent.

- 64c7891: `Badge` is now the one label chip, replacing three overlapping components that
  rendered the same kind of object differently depending on which one a call site
  happened to pick.

  `Badge` gains semantic `tone`s (`neutral`, `primary`, `secondary`, `accent`,
  `info`, `success`, `warning`, `destructive`), each painted in a `filled` or
  `outline` `appearance` from the theme's colour pairs so it follows light and
  dark mode; three sizes (`sm`, `md`, `lg`); `mono` and `uppercase` typography
  options; a leading `icon` slot; the palette `color` prop for taxonomic
  colouring; and a Base UI `render` override for rendering as a button, toggle
  or animated element. Its default look is unchanged.

  `Tag` keeps its name, API and look but is now a `Badge` with a toggle state
  and palette dot, so the two can no longer drift.

  **Breaking:** `Pill` and the `@codaco/fresco-ui/Pill` subpath are removed —
  use `Badge` with `mono` (and `appearance="outline"` for the outlined look).
  `Badge`'s `variant` prop is replaced by `tone` and `appearance`:
  `variant="secondary"` → `tone="secondary"`, `variant="destructive"` →
  `tone="destructive"`, `variant="outline"` → `appearance="outline"`; the
  default needs no props.

  The interview runtime's offline map banner; Architect's codebook usage chips, library counts, asset cards and the
  requires-internet label on protocol cards; Interviewer's deck card label;
  Background Creator's zone pills; and Fresco's activity feed, interview,
  participant and passkey chips all render through it.

- a382c6b: Add `Tag`, a compact uppercase label with an optional palette-coloured dot that becomes an `aria-pressed` toggle button when given `onPressedChange` — the shape used for multi-select facet filters. Architect's New Stage capability filter now uses it.

  `GridLayout` accepts `maxColumns`, so a collection can cap its column count while wider containers grow the items instead. Internally, `Badge` and `Tag` now read the named palette from one shared map.

  New typographic levels for compact secondary text: `Eyebrow`, a bold uppercase monospace label with `muted`, `default`, `primary` and `subtle` tones, the last dropping the bold face for a classifier set beside its subject; `Paragraph` intents `caption` and `meta` (tight-leading small text, the latter monospace); and a `Heading` `subtitle` variant that keeps the level's size but sets a semibold face on snug leading for long titles. `Paragraph` also accepts a `render` prop, like `Heading`, to substitute the rendered element.

  `STAGE_TYPE_COLORS` and `STAGE_TYPE_ICONS` map every protocol stage type to a palette colour and a Lucide icon, both keyed by the schema's stage union so a new interface cannot ship without either. Each icon is chosen for what its interface does, and — where Network Canvas already drew that interface its own icon — for the closest silhouette to it, so the set still reads as Network Canvas. `isStageType` narrows a type read from protocol JSON; `stageTypeColorStyle` gives the colour as CSS variables and `stageTypeIcon` the icon component. `StageBar` draws a stage sequence as a colour strip from the colour map; the website's protocol gallery uses both.

- 1dac91b: The interview runtime's optional analytics no longer use the interview session id as the per-event `distinct_id`. In Fresco that id is the participant's unauthenticated access link, so it must not leave the deployment. Events are now grouped under a random per-session pseudonym generated in the browser, held in memory for the life of the session alongside the existing entity-id pseudonyms. Analytics still group one session's events together; a page reload starts a new pseudonym. Errors the Name Generator raises for a malformed encrypted attribute no longer embed the node's id in their message, since error reports can be captured by analytics and a node id is a participant-network identifier the runtime otherwise pseudonymises. The same is true of a duplicate-relationship error the Family Pedigree interface throws, which no longer names the two node ids it connects.
- 23dcf99: Analytics now reports a session-scoped pseudonym for every entity id, rather
  than the interview's own `_uid`.

  The event taxonomy admits `node_id` and `edge_id` on the premise that they are
  random values minted at creation time, derived from nothing a participant
  supplied. Roster nodes break that premise: an external-data row is keyed as
  `${subjectType}_${hash({ node, index })}`, a deterministic, unkeyed digest of
  the row's own content, and the node is added to the network under exactly that
  key. Anyone holding the roster could recompute the digest and so recognise
  which roster row an event was about, and because the digest does not vary the
  same person carried the same identifier in every interview — so events from
  separate sessions about one person could be joined together.

  Each session now mints a random pseudonym per entity, held in memory and never
  persisted or transmitted. Events within a session still join on the entity,
  which is all these properties are for; nothing joins across sessions or back to
  a roster row. The substitution happens at the tracker, the single boundary every
  event passes through, so no emitter can reintroduce a raw identifier. When
  events fire, and which events fire, is unchanged.

- a13f261: Every module that runs a React hook now declares `'use client'`, so a Next App
  Router application can import this runtime from a Server Component.

  Seventy-four modules were missing the directive: the navigation, node list, node
  drawer and panel components, the canvas layers and their layout hooks, the
  protocol form, and the Anonymisation, CategoricalBin, DyadCensus, EgoForm,
  FamilyPedigree, Geospatial, NameGenerator, NameGeneratorRoster, Narrative,
  NarrativePedigree, NetworkComposer, OneToManyDyadCensus, OrdinalBin, SlidesForm
  and Sociogram interfaces. An unmarked module is treated as server code, so
  reaching one from a Server Component's import graph failed the build rather than
  rendering.

  The published bundles now carry the directive too. Bundling had been erasing it,
  so even the modules that already declared it arrived at npm consumers unmarked.
  `dist/index.js` and the lazily loaded Geospatial chunks are now marked;
  `dist/contract.js` and `dist/protocol-schema-version.js` are unmarked, as their
  server safety intends, and stay that way only for as long as no module carrying
  the directive is reachable from them.

  Architect, Interviewer and Fresco are released alongside because each bundles
  this runtime. Nothing about how an interview looks or behaves changes.

- c5758a4: Fix text in the Information interface being unselectable. It carried an `allow-text-selection` marker class meant to override the host app's global `user-select: none`, but the shared-theme migration dropped the CSS utility that implemented it (as an apparent "zero consumers" cleanup) without noticing this interface still relied on it, so the override silently stopped doing anything. Participants and researchers previewing an Information stage could not select or copy its text. Now uses Tailwind's built-in `select-text`, which restores the original behaviour by inheritance since nothing inside the interface sets its own `user-select`.
- a78b7c2: A video on an interview screen now announces itself with the description the
  researcher wrote for it, and falls back to the asset's file name only when
  nobody has written one. An image has always read that description as its alt
  text and an audio player as its own name; the video player was the one place
  that ignored it, so a participant listening to the screen heard a filename
  where every other medium said what the thing was.

  A description a researcher left blank now counts as no description at all, for
  pictures and audio as well as video. A protocol written by hand or brought in
  from elsewhere can carry a description of nothing but spaces, and every medium
  used to pass it straight through — so a participant using a screen reader was
  told a run of whitespace instead of what the file was called.

- fe6af95: Stage editors: generator and composer fixes

  - The Quick Add name generator no longer offers an attribute one of the same stage's own prompts stamps on the people it names, which the protocol refuses.
  - A Tie-Strength Census prompt now shows the points of the scale it records into, and lets you change them without leaving for the codebook screen; points an interface owns are shown read-only.
  - Pointing a Network Composer connection at a different connection type now clears the questions it used to ask, instead of keeping questions about attributes the new type does not have, and says how many questions it removed. This includes a connection that arrived naming no type at all.
  - A Network Composer form field whose attribute has been deleted now names the missing attribute, instead of reading as an empty field.
  - A Network Composer refuses to save while the box that adds a node, or the attribute nodes are grouped by, names an attribute another stage claims the opposite way — including a conflict that arrived with the protocol.
  - The rules set on a Network Composer form field are now checked against the input controls and settings every field of that form will actually use — including for an attribute the field is creating — so a comparison the saved form makes impossible is no longer offered. A comparison is offered only when the attribute's own settings in the codebook can hold it as well, which is where the rule is saved; where only those refuse it, the rules editor says so rather than letting the save fail.

- 0030df8: Bumps the `cva` dependency behind `cva`/`cx`/`compose`/`VariantProps`
  (`@codaco/fresco-ui/utils/cva`) from `1.0.0-beta.4` to `1.0.0-beta.10`.
  Rendered class output is unchanged.

  One narrowing worth knowing if you import `compose` directly: `cva`'s
  `compose()` no longer type-checks a composed component passed into another
  `compose()` call (its declared return type doesn't carry the internal
  property the check needs), so composing an already-composed variant function
  now needs its own constituents listed directly rather than nesting the
  composed function itself.

- 9806169: Asset previews, the codebook variable list, the timeline and the issues panel now update in the same step as the change that caused them, rather than one frame later.

  Switching a stage's roster or network asset while its variables are still being read no longer leaves the attribute options stuck on an empty list, and a slow read that finishes after you have already moved on can no longer overwrite the current asset's answer.

- 98063fb: Attribute pills in the codebook no longer have an animated border. The moving
  border marks the attribute a picker is holding, and the codebook's list of
  attributes is a list rather than a choice, so its pills are now drawn in their
  type's colour without it.

  Rows of a list no longer scale into place when the editor or dialog holding
  them opens. The animation is for a row that has just been added, and a row that
  was simply there is now drawn at rest from the first frame. Adding, deleting,
  reordering and opening a row's editor animate exactly as before.

  Asking the attribute window to create an attribute whose kind of answer needs
  more than a name now brings the attribute editor to the front. The window that
  opened it was being drawn over it, so the editor looked like it had not opened
  at all. The codebook’s own attribute window, which could have been drawn over a
  dialog the same way, is stacked like every other window now too.

- f6565fe: Interview screens now settle in one step where they previously took two. Moving to the next pair in Dyad Census or Tie Strength Census, changing prompt in Categorical Bin, Sociogram or Geospatial, and opening a name generator's edit form no longer render a frame that still carries the previous item's state.

  Place search is more accurate about what it tells a screen reader: a status that has been superseded is no longer read back when a query starts matching again, and a search still in flight when the participant moves on can no longer repopulate the next person's suggestions.

  An encrypted name that could not be decrypted after the passphrase changed now shows the locked indicator instead of the name read earlier under the old passphrase.

- f39dd28: Stage editors are laid out the way the released Architect laid them out. The
  network composer's node settings divide into Quick add attribute, Node
  positions, Automatic layout and Group hulls, each saying what it is for; its
  edge types sit under Connection types. Geospatial prompts, family-pedigree
  nomination prompts and narrative-pedigree diseases group their fields under a
  heading, as do the family pedigree's family-member and relationship attribute
  mappings. A geospatial stage's starting view is one control, "Initial map
  view", holding the longitude, latitude, zoom and the map together. Automatic
  layout is a switch on the narrative and network-composer stages rather than a
  pair of cards. A sociogram prompt's node interaction is a section that can be
  switched off, instead of offering "Nothing" as a third thing tapping can do. A
  roster's search settings divide into Search matching and Match tolerance, each
  with its own guidance. A tie-strength prompt's connection, scale and decline
  option sit together under Tie-strength response. The two bin editors no longer
  show a notice above the prompt box.

  A form that asks nothing, and a form field pointed at an attribute a sibling
  field already collects, are refused in the released Architect's words again,
  in English and in Spanish.

- 01aaed2: Use `libro de códigos` for the codebook throughout the Spanish catalogs.
- e47d985: The printable protocol summary now lists a Family Pedigree stage's nomination prompts, with the attribute each one records. Previously the section was printed only for a legacy key no current protocol carries, so a pedigree's nomination prompts were missing from the summary.
- e4a0e7f: Stage editors now use Architect's own button styles and colours throughout: creating a node type, an edge type, an attribute or a variable is a filled primary button with a plus, cancelling a codebook editor is the plain button, and removing or discarding a resource is coloured as the destructive act it is. The hollow and dashed buttons that had appeared in the rebuilt editors are gone.

  The stage title gets its breathing room back — the same gap Architect has always had between the title and the first section of an editor — and the interface's own picture is shown beside the title again, so which of the nineteen interfaces is open is visible at a glance.

  A canvas background image is now previewed as the canvas a participant will see it on, in the interview's own colours and at its shape, rather than as a thumbnail of a file.

- Updated dependencies ([486ad48](https://github.com/complexdatacollective/network-canvas-monorepo/commit/486ad489e5d6387d418f621a168b0f941021353e), [026b518](https://github.com/complexdatacollective/network-canvas-monorepo/commit/026b5188636452e20570bb4c15e055c8d6d000e8), [043c098](https://github.com/complexdatacollective/network-canvas-monorepo/commit/043c098386556fdc0d28c9ef77f398a712e49bb2), [55bf4da](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55bf4daf8554976b31f8e1400b2c38216ef8a2f2), [91a25de](https://github.com/complexdatacollective/network-canvas-monorepo/commit/91a25ded87f6348e9fc14b5d5b84303f658a0792), [ce5e872](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ce5e87292186a22123dc21411411ffd13aa79992), [2eafe92](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2eafe92060cd4aa1dbcde5c2b79d00d87bba9159), [88f4d4b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/88f4d4bb1d6c0863b6d201f614fcd208efa642da), [0968b01](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0968b014c202284d3c40da0eb71a4f4f13a62d01), [fb1b7ed](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fb1b7ed0986d7b9db0eb7444c2f49c2061376d0d), [8a91585](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8a91585f808df2422377e3cb1ae154bc40ebec13), [e322f90](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e322f9040c9f5f4218ea8d7da1aa286ef4e719e9), [e87f8f5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e87f8f59a9c05eac7219631a4dc002dfed65efcb), [5a19894](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5a19894e03e1aa5bd176b012a342d20c50398c86), [ca83424](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca8342421dda342d1722ad838bbbe58837212022), [e4dad7e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e4dad7ef5a96a1f09257483c4f99fccffc0dcaa5), [90b08cd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/90b08cd133b8555408329acdfe1ea00e0a7fff37), [1376c6a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1376c6a817e093ce220c9397492290a0f7d6a57f), [b0fa87a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b0fa87ac6614959484cdb1e4d6457513e9898a56), [64c7891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/64c7891c377b734e8b5f9df2e360884bf4848f4e), [ab25ed6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab25ed6be06f2e4f983f2a5c5915e962caed5970), [15c8259](https://github.com/complexdatacollective/network-canvas-monorepo/commit/15c825972e5097cd8d8559d47e5ba4584398edee), [484c9e0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/484c9e0efeac6e55506d56504a79c37e00f9f687), [1abd707](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1abd707d0894dfad3eaf0eb5a79e76ffc3e7932c), [154d2ab](https://github.com/complexdatacollective/network-canvas-monorepo/commit/154d2ab5ad89ce4a5d370d1fb818135ab7fbb62d), [c100092](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c100092b303b1b02afe2876d8dbbc84af06865b2), [65d2583](https://github.com/complexdatacollective/network-canvas-monorepo/commit/65d2583c12a2af634080b466f95793f3cc8032d4), [4749625](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4749625620599802f85560ec1ba54fc7873a2ecc), [57c74ae](https://github.com/complexdatacollective/network-canvas-monorepo/commit/57c74ae5a36b8e5c1d8efd3863cbfeaf412ba1b4), [c358132](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c3581329466d44b3733a09bb459d07a1787486ef), [df21eec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/df21eece0b9a9e6393f694c07374e7d10d66dabc), [c563d9f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c563d9f0815df12f618c06548e1281fec95bb656), [4e808e1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4e808e1172f91fb6d78a3ebc6e0b65dbc2096ad3), [208fcea](https://github.com/complexdatacollective/network-canvas-monorepo/commit/208fceaf736d8354d16046b6e9953b1d598f65a1), [a382c6b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a382c6bfa34cbe04e6e79143526bf2f3215baa59), [3abf9e4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3abf9e4442b6086c5c5937d16212a9bdc8425cab), [45a30fa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/45a30fae119ebf52d31738fa98e61b707d1d4c54), [1dac91b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1dac91b131db3740117aaf7977c9ff9bd697241e), [23dcf99](https://github.com/complexdatacollective/network-canvas-monorepo/commit/23dcf99e80d3e95b9e71543afb2e40842d1527e1), [a13f261](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a13f2610b7834e2fe27ae4e1e8423612b990c304), [c5758a4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5758a447125e840b91d81e9b2e9ed6acdf1583e), [29b11be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/29b11be8da6cfb65b8c9cce5d6f1d8711889d4f1), [a78b7c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a78b7c20034648fffcee4202a143481178f8637b), [aa4693a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/aa4693a1e221515381058229d7fbf61d7807dfe3), [bb8e755](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bb8e7550160683d76d359b0d0c7093e6d128b9e2), [693655f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/693655f3d388e7ef91cb0e2324a10bb201a5f96c), [0030df8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0030df8ab94984e8ca6666da03ec0ae02d6bdbf4), [ed91f97](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ed91f9759c0d12bc6940d61800b816a2f482d4dc), [98063fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/98063fb115deb11852910ca7ef7583d278207f4b), [f6565fe](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f6565fe3f11ddfa004d1ea5d37a7b97401a53db4), [139de02](https://github.com/complexdatacollective/network-canvas-monorepo/commit/139de022e376c743c1944ffad36c4cc994e0716b), [4ea797d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea797d7159622173f7a605cf2ce6cac1884e854), [d7e93c5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7e93c571df1fea1a8fc71d8c9d4f6692e2dbe7c), [55f5549](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55f554975bc6731a7f5bc94dde0a7000b64ce2da), [2bea7ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2bea7eed99b1f0f5056144a1d6ac30855c36513e), [02ead76](https://github.com/complexdatacollective/network-canvas-monorepo/commit/02ead76454267cb9fcc8e2810eb6189e6d3aabc9), [f84eb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f84eb32e7c776a088c412511183baf7e3b635021), [eea0b5a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eea0b5acf7c4b852a57c6b57c5a504a34a7d11c0), [eee19fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eee19fb93d4cb57d3c4d256971da78df15730a88), [a5626f5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a5626f51040d092c56417694296bcde8d51faad9), [06ffe9f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/06ffe9f4e0154e34633c9981e94f3c5919acac87), [b2ca402](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2ca402a852b5527e0455c7ff2949da3be50dccd), [aab7516](https://github.com/complexdatacollective/network-canvas-monorepo/commit/aab75165be13439838568f8d393189f9ceacfe0b), [3ae3a94](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ae3a9438da400fc357a0c71721d45cd32f3a7ac), [01aaed2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01aaed2d0bcd7ce203f50952ddd3e4ddeaed143a), [d356513](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d3565138de36477aa2fffe7638105e67d18d2d29), [3f54d21](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3f54d2102e9489ae65cb164466fe71de05901ddd), [553d580](https://github.com/complexdatacollective/network-canvas-monorepo/commit/553d580c548e86730faecd95a18b6bf29868807f), [9d9f310](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9d9f310867e490c073374df20689def7be163f47))
  - @codaco/fresco-ui@7.0.0
  - @codaco/app-i18n@0.2.0
  - @codaco/shared-consts@6.1.0
  - @codaco/interview@9.1.0
  - @codaco/tailwind-config@1.5.0
  - @codaco/protocol-validation@14.0.0
  - @codaco/art@0.1.5
  - @codaco/protocol-utilities@4.1.0

## 8.2.5

### Patch Changes

- 83c17e7: Fix "Must be unique" accepting a duplicate value for a number variable in interview preview. A number typed into an interview form was compared as text against the numbers already stored on the other alters, so an Alter ID that another alter already held passed the check and the duplicate was added. The same mismatch let a "same as" or "different from" rule misjudge a number answered on an earlier stage. Number values are now compared as numbers wherever a rule reads what the network already holds.

## 8.2.4

### Patch Changes

- f217425: Rotate the shared Mapbox testing token embedded in the Transnational Networks template. The new token is URL-restricted to networkcanvas.com, networkcanvas.dev and localhost; it will not render maps on other domains or in Fresco, so researchers must add their own Mapbox token before fielding a study. Architect now shows an error banner when a protocol still carries the retired testing token, which was revoked on 2 September 2026, so researchers know to replace it.
- Updated dependencies ([b387946](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b387946d706f5779779e11956af04e0e4904d474), [b4b21ed](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b4b21ed955b96bc3c59aeefd18f6f7d5bc3ea19a), [05ea832](https://github.com/complexdatacollective/network-canvas-monorepo/commit/05ea8325b4a5c93e2f8081309db45e3ecba948b2), [0666674](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0666674c95a4865227bddc103b131720926ab7c8))
  - @codaco/protocol-validation@13.0.1
  - @codaco/fresco-ui@6.4.0
  - @codaco/tailwind-config@1.4.0

## 8.2.3

### Patch Changes

- 77c3736: Replace the interview text-size choices with an accessible percentage input that supports plus and minus controls, arrow keys, and direct entry.
- Updated dependencies ([080d355](https://github.com/complexdatacollective/network-canvas-monorepo/commit/080d355e7bb30b7d9cf7c8653582a81103b6b8b5), [cead6fc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cead6fca6412f9322403896d09606bfcb1be1e58), [77c3736](https://github.com/complexdatacollective/network-canvas-monorepo/commit/77c37364a043f12fa38d97ec0004514c77636b88), [0584c69](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0584c69b1b210e533c1a18d7456a7808934989e7))
  - @codaco/fresco-ui@6.3.0
  - @codaco/interview@9.0.1

## 8.2.2

### Patch Changes

- a5b028b: Show the full shadow around the Recent and Templates panel on Architect's start screen.
- a6f0723: Keep screen preview images available when the installed Architect or Interviewer app is used offline.

## 8.2.1

### Patch Changes

- 2f8fcdc: Make app updates reliable without reloading open work automatically. Fresh launches now activate an available update before the interface appears, updates found after rendering wait for an explicit install action, and the post-reload state reliably links to the release notes.
- Updated dependencies ([2f8fcdc](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2f8fcdc0c202678060501d2942645462c9cca77b), [301e8fe](https://github.com/complexdatacollective/network-canvas-monorepo/commit/301e8fefdf74b563545ef9c1ac3a0dd098a14bbc))
  - @codaco/fresco-ui@6.2.0

## 8.2.0

### Minor Changes

- Architect's editors now use the shared Fresco UI form system instead of redux-form.

  - Fields have consistent labels, descriptions, required states, and errors that are announced with the control and focused when saving is blocked.
  - Disabling a feature or changing a roster, entity type, or source stage clears settings that no longer apply. These multi-field changes are recorded as one Undo step rather than a sequence of invalid intermediate states.
  - Repeated sections and editor dialogs retain the correct options, identifiers, and values when items are added, removed, reordered, or reopened. Newly created variables and entity types start clean instead of inheriting the previous editor's state.
  - Unsaved edits are detected when navigating, refreshing, closing the browser, or applying an app update. Undo and Redo also cover collapsed sections, backgrounds, side panels, and automatic stage naming.
  - Half-finished sort, display, assignment, and option settings can no longer be saved as a misconfigured protocol.

  Existing protocols containing option values with spaces or blank display labels must be corrected before those variables can be saved. Changing an option value also changes its column name in exported data, so projects already collecting data should choose the replacement carefully.

- 4dcd18f: Architect's form field editor now uses a two-pane workspace. Field settings remain on the left while a live participant-facing preview on the right shows the current input control, interview theme, and validation behaviour. The panes begin at an even split and can be resized, while narrower windows switch cleanly to a stacked layout.
- c37a801: Applications now derive their protocol schema compatibility from the interview runtime they embed, instead of hard-coding a version number, and each application can upgrade stored protocols when a future schema version ships.

  - `@codaco/interview` exports its supported protocol schema version as `COMPATIBLE_PROTOCOL_SCHEMA_VERSION` (from `@codaco/interview/protocol-schema-version`). Fresco and Interviewer read it for import limits, stored-data migration, and interview payloads; Architect derives its own compatibility from `@codaco/protocol-validation` directly.
  - Interviewer checks stored protocols at launch. A protocol saved under an older schema version is migrated, re-identified under its new content hash, and its interview sessions and media follow it in a single transaction, with a notification when this happens. A protocol that cannot be migrated is left untouched, with a message directing you to repair it in Architect.
  - Architect upgrades a library protocol automatically when you open it, with a notification, leaving the protocol untouched if the upgrade cannot complete. Protocols made with a newer version of Architect are refused with an explanation instead of opening incorrectly.
  - Fresco's deployment migration targets the runtime's supported version rather than a fixed number, and an interview can no longer start from a protocol stored under a version the runtime does not support — it reports the mismatch instead.

  Nothing changes for existing data today — every stored protocol is already at the current schema version. This machinery exists so a future schema version change cannot orphan interview sessions or mislabel stored protocols.

### Patch Changes

- e9a6522: Undo and Redo now remain keyboard-focused when the control becomes unavailable at the end of the protocol history, so the next key press no longer starts again at the top of the page.
- 17aeca4: Architect and Interviewer now load analytics and automatic error-reporting modules through the Network Canvas relay without Content Security Policy errors.
- c599dac: This release improves the reliability, accessibility, and recovery of protocol editing in Architect.

  - Stage edits are now transactional: cancelling restores Codebook changes, incomplete settings remain open with actionable errors, and Information blocks retain their drafts while switching media types.
  - Forms, rule builders, the Codebook, timeline, dialogs, and resource library now provide accurate labels, keyboard operation, focus restoration, and layouts that work on smaller screens. Undo and Redo operate one change at a time without recording no-op edits.
  - A second tab now shows a read-only protocol instead of accepting changes it cannot save. Closing the editing tab restores editing from the saved copy, and deleting a protocol clears its history and releases associated resources.
  - Protocol names, resource cards, variable identifiers, and stage editors are bounded on narrow screens. Duplicate resource filenames are distinguishable without changing the names stored in the protocol.
  - Invalid imports, blocked edits, migration conflicts, preview completion, and deleted protocol routes now explain what happened and provide a safe recovery path.
  - Recent protocols in the library now show their description, and starter templates show their stage, node type, and edge type counts.
  - The CEGRM starter template now uses an available color for its Narrative Pedigree condition. Protocol colors are constrained to typed node, edge, ordinal, or categorical palette references; Narrative Pedigree and Geospatial resolve those references through the active theme. A protocol created from the previous release's CEGRM template will report a validation error on its condition color — open the stage editor and select one of the available colors to fix it. A downloaded protocol file with this problem must be corrected before it can be imported again. Neutral dialog actions remain distinct from white dialog surfaces.

- e5d4fd3: A stage name longer than the width of the stage editor's heading was cut off at the right-hand edge, with nothing to show that more of it existed. Long names now wrap onto as many lines as they need, and stay editable in place.
- 2d59b10: Standardize Architect editor settings into single-panel sections with concise headings, guidance, and field labels, including collapsible settings that discard their values when closed. Give repeated form items and their nested sections a consistent slate-blue accent surface hierarchy. Size attribute pills to their labels by default, with container and Tailwind maximum-width constraints for narrow and printable layouts.
- b51ef59: Prevent malicious form field paths from modifying object prototypes while preserving dotted protocol variable identifiers and nested field namespaces.
- 43c7746: Fresco UI now owns two answers its consumers were each working out for themselves.

  **`stripManagedProperties`.** `ArrayField` adds its own bookkeeping properties to every item it hands out, and a consumer that saves an item has to take them off first. Three consumers were doing that with their own inline copy of the list, each frozen on the properties that existed when it was written — so a property added to `ArrayField` would have started arriving in saved data. The strip is now exported from `@codaco/fresco-ui/form/fields/ArrayField/ArrayField` and derived from the property definitions themselves, and adding a managed property without listing it is a compile error.

  **`selectIsFormDirty`.** Exported from `@codaco/fresco-ui/form/store/formStoreProvider`, this answers whether a form currently holds values that differ from the ones its fields registered with. It is a live comparison, unlike the `isDirty` flag beside it in the same store, which is set by the first keystroke and cleared only by a reset — so anything guarding unsaved work on that flag keeps asking about a form the person has already put back by hand, and treats a form that normalised its own values at mount as edited before it was touched.

  No visible change for anyone using Architect: it consumed both from its own copies and now consumes them from here.

- 59f131c: Fixes interactions that were advertised to assistive technology but did nothing when activated.

  `ArrayField` now omits `onDelete`/`onEdit`/`onChange`/`onUpdate` (and the editor's `onSave`) entirely while disabled or read-only, instead of substituting no-op stand-ins. An `itemComponent`/`editorComponent` that renders its edit/delete/save affordance from handler presence — the normal pattern — now correctly hides that affordance rather than drawing a live-looking control wired to nothing.

  `SegmentedToolbar`'s toggle and group segments now forward `onPressedChange`/`onValueChange` straight through to Base UI, the same way button segments already forward `onClick`. This also fixes those callbacks silently losing Base UI's `eventDetails` argument, which a consumer needs to veto a change via `eventDetails.cancel()`. A controlled toggle or group segment supplied without its change callback — which can never change state once controlled — is now disabled outright instead of staying tappable for nothing.

  Architect's library panel gallery promo card no longer announces itself as a selectable option — clicking or activating it never did anything, since the collection it sits in doesn't support selection. It's now rendered as its own labelled group alongside the templates list rather than as one of the list's items, so its Dismiss button and gallery link stay independently operable without the collection's listbox/option structure being misapplied to a card that isn't a selectable option.

- 7be223c: Interface cards in the "Select an Interface Type" dialog are now announced by
  their interface name alone. Each card previously announced its title twice,
  followed by its whole description and every capability tag, as one unbroken
  button name — so moving through the dialog with a screen reader meant hearing a
  paragraph per card before reaching the next name. The description and tags are
  still announced, as the card's description, after its name.
- 06d26fb: Display complete attribute names in pickers whenever the available field width can accommodate them.
- 54650ab: Prevent null form field values from crashing Architect when changing the node type of configured ordinal or categorical bin stages.
- Updated dependencies ([c599dac](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c599dacf78b18efb7d0c5c5fad4d38644a57e775), [9a34469](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a3446969d5fcc7a3640d8eb5597f807a4fee810), [e3e7b2c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e3e7b2c9cfbc1758754afc0c3959c50ae6518363), [eec63f8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eec63f8c62bd6cfb030c88e396933c4aab384be9), [3e10128](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3e10128db1d1a1abc56f8293d66bf9f7dd75c722), [b51ef59](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b51ef598343c67c95edd4e165c0bac91a7a82571), [43c7746](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43c774665b781cb5cc71acf8ed8c8ca48838ca64), [eb73319](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eb7331942683e879328530e997e554fb12fef52a), [e08ebbf](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e08ebbf8547c2507f5f2a37f7cbab1169dd392cd), [88d7db0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/88d7db04ea3ba323be2fb18f55f6b11d6274740f), [ae3c616](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ae3c616ed4edc55c294be9097e4ae724b249601e), [e9a6522](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e9a652266ef9ddfa7fc42de1c8123bd7011c52a1), [23d0fab](https://github.com/complexdatacollective/network-canvas-monorepo/commit/23d0fab63d4de8da1ba3574cb151ac1c76580d9a), [59f131c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/59f131c2af206c8b1f668b90edf21fbcb3b0b7b7), [06bc1e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/06bc1e991df40ab3e115da361cfe0ebfe391bbd8), [bd06a52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bd06a5256b64b82b2718c15b6d3bc825b4ba95c5), [7ca985f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7ca985fe57ca03dda02a96a6013c5dac55dc0123), [c78135c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c78135cd461d1e482ce248b1eb6337359bafc189), [dcbc7aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dcbc7aad21ec995bf3a598eb5b208a681789eb4f), [4ea26a7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea26a74dfab5bc02495bc8fa03c31aa5f987dad), [c37a801](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c37a801a3a0a8e6cc82fce3cfe64d031003af207), [0f20ff5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0f20ff594e3fd9b38f393d3d71e9f7bdcc078955), [4a4a9f4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4a4a9f49d4c449e09e07558a0032d6a3b8015743), [fdb3b56](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdb3b56440f6cad89a44718d24ff725be3bb5e15), [71baa6c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/71baa6c3c376bc287958e5f06659daa1df617e08), [54650ab](https://github.com/complexdatacollective/network-canvas-monorepo/commit/54650ab4bb357d39db88a46f5c3ab8b82375f647), [469d404](https://github.com/complexdatacollective/network-canvas-monorepo/commit/469d4041bd1c86fbfc92eaf2a368f1689858bbd2), [a9825f4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a9825f4067cc6cddd08b64a76e8d88a4b96ae998), [1391fa8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1391fa879011e988a1e8c250a4c80a96797d5d47), [f03b1e4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f03b1e45f425cf3c97ba2137765073a462ee9c9f))
  - @codaco/interview@9.0.0
  - @codaco/protocol-utilities@4.0.0
  - @codaco/protocol-validation@13.0.0
  - @codaco/fresco-ui@6.1.0
  - @codaco/tailwind-config@1.3.0
  - @codaco/shared-consts@6.0.0

## 8.1.0

### Minor Changes

- fec9536: Add a Colored Eco-Genetic Relationship Map (CEGRM) template for families living with an inherited condition. It combines a family pedigree with the participant's wider social network, records relationship closeness and contact frequency alongside exchanges of information, practical help, emotional and spiritual support, and closes on a visual map and an inheritance view.

  Treat the Family Pedigree node label as a validated codebook field, apply its rules to every family-member name entry point, and expose those rules beside the label-variable selector in Architect. Keep the iconically rendered ego node outside label and additional family-member form collection, including in synthetic previews. Reduce the default synthetic Sociogram edge density so preview networks remain legible as their node count grows.

  Keep optional unique fields empty without false duplicate errors, scope comparison rules to the active field namespace, and prevent dormant or duplicate pedigree name controls from affecting validation.

### Patch Changes

- 52a3fbb: Honor reduced-motion preferences in Architect and expose a shared provider for disabling Motion and Base UI animations together in automated hosts.
- d5723ec: Prevent the Sociogram editor from showing Finished Editing until the stage has actually changed.
- e349137: Update runtime dependencies to resolve security vulnerabilities in analytics sanitization, uploads, and form state handling.
- 8920223: Add a default-off Respect skip logic preview setting so disabled previews show every stage and enabled previews retain routing after the initially force-shown stage.
- ea06b66: Validation rules now save what the editor shows.

  Nudging a rule's value with the plus or minus button changed the number on
  screen without saving it, and if the value was being edited at the time, the
  older number was saved instead. Switching on a rule that needs no value — such
  as Required — saved it even where it could never be satisfied, for instance
  alongside a maximum length of zero. A rule held back because it clashed with
  another one stayed unsaved even after the clash was resolved, so a rule could
  sit switched on with a sensible value that was never written. And undoing a
  change left the rule switched on with the old value still showing, ready to be
  written out again.

  A rule whose value was still being typed is no longer dropped when a different
  rule in the same list is saved: changing a minimum and then nudging the maximum
  now saves both, rather than putting the minimum back to its old number. And
  switching the whole Validation section off and then undoing reopens the section
  with the restored rules in view, instead of leaving rules that will be saved
  hidden behind a switched-off section.

  Each rule's plus and minus buttons are also now named after that rule, so a
  screen reader announces "Increase Minimum value" rather than "Increase value"
  on every numeric rule on the screen.

  `InputField` gains two optional props to support this: `onStep`, which reports
  a value settled by a stepper button or arrow key, and `stepperLabels`, which
  names the stepper buttons. Both default to the previous behaviour.

- Updated dependencies [52a3fbb]
- Updated dependencies [fec9536]
- Updated dependencies [90e0178]
- Updated dependencies [90e0178]
- Updated dependencies [e349137]
- Updated dependencies [13e5e99]
- Updated dependencies [673d5f3]
- Updated dependencies [ea06b66]
  - @codaco/fresco-ui@6.0.0
  - @codaco/interview@8.0.0
  - @codaco/protocol-utilities@3.2.1
  - @codaco/protocol-validation@12.1.1

## 8.0.2

### Patch Changes

- 3c8fe35: Generate realistic, source-backed family pedigrees with reproductive scenarios and multi-generational disease lineages, while respecting each stage's collected variables, keeping pedigree membership isolated from other interview stages, correctly rendering shared and multiple unions, widening partnership response columns, and warning participants before discarding onboarding progress.

  Improve pedigree editing and parentage capture by confirming destructive deletions, preserving biological-sex values, allowing current/ex-partner status changes, and recording reproductive roles independently from sex recorded at birth.

- Updated dependencies [3c8fe35]
- Updated dependencies [fa88ae4]
- Updated dependencies [2325d34]
  - @codaco/protocol-utilities@3.2.0
  - @codaco/fresco-ui@5.1.0
  - @codaco/interview@7.1.1
  - @codaco/shared-consts@5.6.1

## 8.0.1

### Patch Changes

- c5f30fd: Restore the full-size interview type scale on tablets.

  The interview's viewport ramp for `--theme-root-size` rendered below the full
  `1rem` base for every viewport narrower than 1280px — sitting at its `0.9rem`
  floor (14.4px) up to tablet-portrait width and only climbing to 15.7px by iPad
  Pro landscape width — so tablets rendered the participant interview at the
  smallest text sizes in the product, with spacing and touch targets
  (checkboxes, radios) shrinking in lockstep below recommended minimum sizes.
  The ramp is now piecewise: phones keep the dense `0.9rem`-floored curve in
  both orientations, tablets (768–1280px) get the full `1rem` base — matching
  the interview's pre-July size and returning default form controls to the 24px
  WCAG 2.5.8 minimum — and displays at 1280px and above are unchanged.

  The interview theme also gains a 16px font-size floor for text-entry elements
  (text inputs, textareas, selects, and rich-text editors), expressed as
  `max(16px, 1em)` so explicitly larger sizes pass through. iOS Safari zooms the
  page when a focused editable element renders below 16px; with the phone-width
  type scale this made every form field a zoom trigger in browser hosts. Editable
  text in the interview now never renders below 16px at any viewport size. To
  support this, `SegmentedCodeField` now carries its text-size class on the
  segment group wrapper (segment inputs inherit), so the floor preserves its
  `lg`/`xl` sizes; computed sizes are unchanged.

- Updated dependencies [ea589ec]
- Updated dependencies [48572ed]
- Updated dependencies [8ff0e2d]
- Updated dependencies [c5f30fd]
- Updated dependencies [8ff0e2d]
- Updated dependencies [b95af22]
- Updated dependencies [66da138]
- Updated dependencies [d985cd3]
- Updated dependencies [cd974f7]
  - @codaco/fresco-ui@5.0.3
  - @codaco/interview@7.1.0
  - @codaco/tailwind-config@1.2.2
  - @codaco/protocol-utilities@3.1.1

## 8.0.0

### Patch Changes

- cd88c3e: Architect 8 and Interviewer 8 are now stable releases. Future app versions follow standard semantic versioning and deploy to production when the Version Packages release PR is merged.
- Updated dependencies [fde9bb4]
  - @codaco/fresco-ui@5.0.2
  - @codaco/interview@7.0.2

## 8.0.0-beta.13

### Patch Changes

- Marking a boolean option as negative now takes effect during an interview — the option is shown in red once a participant selects it. The BooleanChoice help text has been corrected to describe what participants actually see.

## 8.0.0-beta.12

### Minor Changes

- Improve variable pills with clearer static and editable states, full-name details, and a focused variable rename workflow.

### Patch Changes

- Polish stage editing and preview workflows across Architect. Variable, subject,
  color, and shape pickers now share consistent field styling; variable pills
  offer a clearer accessible rename interaction; quick-add and categorical-bin
  variables expose their validation rules; and newly created quick-add variables
  are required by default. The stage editor now avoids false unsaved-state and
  preview-settings transitions, while preview-only notices and the obsolete
  relationship question in the Life Transitions template have been removed.
- Fix being able to save an option that has no label or no value. Confirming an
  option you had not filled in used to collapse it into the list with nothing to
  show it was incomplete, leaving a protocol that failed validation later. The
  option's editor now stays open and marks whichever field is still missing, and
  an options list containing an incomplete option says so.
- Fix the Input Control picker vanishing after you choose an input control for a
  newly created variable, which left the field impossible to complete.
- Previewing a protocol whose validation rules cannot all be satisfied now
  explains why. The preview lists each clash — naming the entity type and the
  variables involved, and describing the conflict — so you can go back, correct
  the rules, and preview again. Previously this showed the same generic
  "couldn't build the preview" screen as any other failure, with a "Try again"
  button that could only fail in exactly the same way.

  A preview that fails to rebuild also clears what was on screen, so an earlier
  successful preview is never left showing as though it were the protocol you
  just changed. Each attempt reports only its own reason for failing: a list of
  rule clashes from an earlier attempt is never left up next to a failure that
  had nothing to do with those rules, and a slow protocol that arrives after the
  preview has given up waiting now reports what actually happened to it — the
  rule clashes to correct, or the preview itself — instead of continuing to
  blame the connection to Architect.

- Fix a link that spans bold, italic, and plain text being saved as several
  separate links. Adding one link across mixed formatting used to write out one
  link per run of formatting, so a single citation became three links to the same
  place — three things to hover, three underlines, and three links announced by a
  screen reader. Such a link is now saved as one link, and the affected references
  in the Life Transitions template have been repaired.
- Prevent invalid protocol edits from being saved, and require authors to revert or return to the start screen before continuing.
- The variable validation editor now prevents contradictory rules at authoring
  time: contradictory drafts cannot be saved and explain why, reference pickers
  only offer targets that keep the rules satisfiable, the whole field dialog is
  checked on save (e.g. deleting an option out from under `minSelected`), and a
  hint appears when `unique` is applied to a variable with only a few possible
  values. Codebook edits are also checked against the current shared form and
  every NetworkComposer stage-effective control overlay, and integer validation
  bounds reject fractional values directly in the editor. Network Composer group
  variables are kept separate from validated form fields, including in the Life
  Transitions template.

  Relative date anchors in years 0001 through 0099 now remain selectable and
  valid in the editor, matching the protocol schema and interview runtime.

- Keep the confirm and cancel buttons reachable when renaming a variable with a long name.
- Variable pickers no longer offer variables that would end up written both with and without validation: form-field pickers exclude variables already written by a bin, sociogram highlight, census, or other direct writer, and those stages' pickers exclude form-collected variables (the current selection always stays available). Saving a stage that would create such a pairing is refused with an explanation of why, including conflicts between a Name Generator's still-unsaved form fields and prompt assignments. Protocols that already contain one show a warning on the protocol timeline listing each affected variable and the stages involved, with a badge on the Stages tab — nothing blocks opening, editing, or exporting. Newly created "other" and quick-add variables default to required.

## 8.0.0-beta.11

### Patch Changes

- Refine the Codebook screen layout: the search bar, entity tables, and the
  unused-variables alert now share a single width; the "Show unused only" toggle
  moves onto the search row with its label beside the checkbox; and there is more
  separation between entity types and between individual entities.
- Fix two variable dropdowns that could produce protocols failing validation. The
  sort-order rules for the sociogram bucket and bin (ordinal bin, categorical bin,
  and one-to-many dyad census) now offer Ascending/Descending in the direction
  dropdown instead of a list of variables. Scalar (visual analog scale) variables
  now offer only the validation rules that scale supports — Required alongside the
  comparison rules — and no longer offer "must be unique", "different from", or
  "same as", which the schema has never accepted for a scale.
- Reduce spacing around editable list item previews.
- Protocol previews now reflect the refined interview typography, which scales
  smoothly with the window size instead of stepping between fixed sizes.
- Use medium-sized edit and delete buttons throughout editable lists.
- The installed app's icon now fills its tile on the dock, home screen, and task
  switcher, instead of sitting inside a white border, and renders at a consistent
  size whether the app was installed from Safari or Chrome.
- Protocol validation failures during import and stage preview now show a readable list of problems (one `path: message` line per issue) instead of raw JSON.
- Add the Life Transitions & Turning Points protocol to Architect's built-in templates.

## 8.0.0-beta.10

### Minor Changes

- Open protocol previews in a dedicated window instead of a browser tab. When Architect is installed as an app, the preview opens in its own app window.
- Synthetic preview sessions now draw roster-stage people from the protocol's
  actual roster assets instead of inventing them, so a preview lines up with the
  roster file the way a real interview would. A roster that is missing or
  unreadable — including a half-built draft stage — falls back to generated
  people, so a roster problem never blocks a preview.
- Allow Narrative stages to use custom image backgrounds, accept SVG image resources, preview canvas backgrounds at their full interview size and color, render resource cards responsively with contextual surface shading, and link every canvas background selector to responsive SVG guidance.

### Patch Changes

- Stop the stage editors from silently discarding variable settings they don't manage. Adding an editable attribute to a Network Composer stage no longer clears the input control from the variable in your codebook, which previously broke every other stage that used the same variable. Interface-owned option sets, such as the Family Pedigree biological sex values, also keep their locked state when you edit a form field that uses them.

  Day offsets on a relative date picker can no longer be set to a negative number, and edge rules are no longer offered on side panels that draw their data from an external file, where they can never match. Switching an existing panel to an external file now offers to remove any edge rules its filter already contains.

- Renaming an ego variable to a name already in use now shows an inline "already in use" message on the field, matching how node and edge variables behave. Previously it slipped past the inline check and surfaced a confusing "Misconfigured Protocol" dialog instead.
- Closed several ways a protocol could be left in a state the validator rejects, where saving previously appeared to work but the stage silently reverted:

  - Mapping a variable to a node shape now requires a variable to be chosen, and a breakpoint mapping requires at least one threshold with strictly increasing values. New thresholds start above the previous one, and an incomplete mapping blocks saving with an explanation instead of reverting without warning.
  - Changing the node type of a Family Pedigree stage is now blocked, with an explanation, while a Narrative Pedigree stage depends on it — preventing a broken reference to a variable that no longer exists on the new type.
  - The map stage now reads feature properties from every feature in a GeoJSON file rather than only the first, so the property selector appears whenever any feature has properties. When no feature has any, saving is blocked with a clear message rather than failing validation later.
  - The codebook's "used in" display now names shape settings as a place a variable is used.

- Make Architect's large startup spinner match the motion and colours of the loading indicator used throughout the app.
- Fix the loading spinner covering the protocol upgrade dialog, which made the "Create upgraded copy" button unclickable when opening an older protocol.
- Fix the update dialog so Install and reload opens the new version immediately and shows progress while the update is applied.
- Clarify that protocols and settings are saved locally on this device, whether Architect is open in a browser tab or installed as an app.

## 8.0.0-beta.9

### Patch Changes

- Prevent the browser Back button from opening an empty, invalid protocol after returning to the start screen.
- Bundled template protocols now set an explicit dialog title on their name
  generators ("Add Person") and an explicit scale color and canvas background
  where these were previously implicit defaults, so they satisfy the tightened
  protocol schema.
- Ensure automatically generated stage names start with a capital letter when they begin with user-defined text.
- Add a “Return and download now” option when leaving the protocol editor, so researchers can download the active protocol and return to the start screen in one step.
- Remove the redundant skip-destination note from timeline stages while retaining the skip-logic icon.
- Show browser-specific protocol storage risk in the install banner, request
  persistent storage after the first user interaction, and keep the Install action
  matched to the warning level.

## 8.0.0-beta.8

### Minor Changes

- Let researchers choose where an interview continues when a stage is skipped:
  the next available stage, a specific later stage, or the interview finish
  screen.
  Architect now shows these routes in the timeline and protocol summary and
  protects referenced destinations from invalid deletion or reordering.
  Preview only applies its one-stage skip override when routing could actually
  make the selected stage unavailable.
  The bundled Mental Health Networks and Transnational Networks templates now
  collect explicit consent and route declined consent to the finish screen.

  Interviewer follows the live route as answers change, keeps unavailable screens
  from flashing during recovery, and allows a skipped or bypassed screen to be
  opened once after confirmation.

### Patch Changes

- Show the install prompt with a warning palette, restore the Home screen action hierarchy with medium sea-green Create and slate-blue Open buttons, and keep filled Download and Finished Editing toolbar actions sea green when hovered.
- Update Architect action toolbars to use the shared SegmentedToolbar default theme, medium sizing, restrained floating shadow treatment, and explicit colors for primary preview/download actions. Apply the same restrained shadow to the top navigation bar, remove redundant shared theme overrides, set Architect primary actions to sea-green while keeping neutral buttons visually neutral, align timeline row interaction states with the selected token, let shared dialogs keep their default white popover surface, and refactor stage editor sections onto the shared Surface nesting system.
- Migrate Architect's dynamic list editors to fresco-ui ArrayField, preserving Redux Form state, validation, animated rounded dialogs, reordering, limits, dependent controls, and semantic Fresco fields throughout array rows.
- Color and resize Codebook edge type icons to match the selected edge type.
- Fix three protocol-editor bugs surfaced while building end-to-end coverage: selecting a node or edge type no longer clears when the field loses focus; creating an edge type inline within a Tie-Strength Census prompt no longer writes an invalid value that corrupts the codebook; and choosing a roster data source no longer force-expands the optional Search Options section and blocks saving.
- Fix the Family Pedigree stage delete guard. It previously read a pruned stage list that never contained the reference field, so deleting a Family Pedigree stage that a Narrative Pedigree depends on silently did nothing; it now correctly shows a blocking dialog instead.
- Audited and hardened Architect's migration to the fresco-ui field system, and reworked the "map variable to shape" editor.

  Form fixes: clearing a numeric field (e.g. a maximum-alters limit) no longer stores an empty string over the intended empty value; integer fields reject exponent/decimal input that previously stored a silently wrong number; categorical rule operands in filters and skip logic keep their selected values instead of being dropped on save; and dialog editors no longer let a native browser validation bubble pre-empt the styled, scrollable error display. Rule editors, protocol notes and stage previews now render markdown through the shared renderer, and the query-rule editors use a lighter controlled field wrapper.

  Styling and accessibility: field error states use a border cue rather than repainting whole rows, several date and relative-date inputs gained accessible names, and dead legacy styling was removed.

  Map variable to shape: the threshold editor is now a fresco editable list — add, remove, and inline-edit thresholds, capped by the number of available shapes. Threshold inputs are configured per variable type (scalar variables step across their normalised 0–1 range; number variables use their own range). The default-shape row, threshold rows, and shape choosers were restyled to match, with a node-coloured selection ring on the shape and colour pickers.

  Field labels: across the stage and codebook editors, a field label that merely restated its section heading (e.g. a "Prompts" list under a "Prompts" heading, or "Node type" under "Node Type") is now visually hidden while remaining the control's accessible name, so each field is named once instead of twice. Where a section holds several fields, duplicated labels were renamed to add information rather than hidden, and a couple of fields that had an empty or missing label gained a proper accessible name.

- Complete the fresco form-field migration with consistent custom chooser styling and accessibility, reliable validation, and correct add, edit, remove, and reorder behavior.
- Replace additional Architect form controls with fresco-ui field components while preserving redux-form state.
- Move Architect heading and lead text styling onto shared fresco-ui typography components and variants, retire the local heading utility classes from the Architect theme, switch codebook variable tables to the shared DataTable, tune variable pills to match shared button sizing with surface-token colors and an animated accent border, and color the finished editing action sea-green.
- Align the start screen library metadata with the Recent and Templates tabs, restore the panel to the base white surface, and publish that surface color so collection scroll fades match the panel background.
- Fix creating a new layout variable from a Narrative stage preset. The handler destructured a `dispatch` prop that react-redux's object-shorthand `mapDispatchToProps` never provides, so the action threw; it now calls the already-dispatch-bound action creator directly.
- Remove the unintended green tint from tables in printable protocol codebooks while preserving the intended row and column striping.
- Render Resource Library media previews on the interview background so transparent image and video assets keep their interview-time contrast.
- Fixed a range of protocol-editor UI issues:

  - The install banner and the "this protocol is already open in another tab"
    banner now both appear as strips at the top of the screen, with white,
    intent-coloured action buttons.
  - The "Create/Edit Field" dialog is split into distinct sections (Variable,
    Question, Input Control, Categorical/Ordinal Options, Validation), and the
    Validation list now uses inline editing with a collapsed summary per rule.
  - Categorical/ordinal option rows and the protocol description field use cleaner,
    consistent styling with no clashing background or border layers.
  - Empty toggleable sections centre their "enable this feature" message correctly.
  - Selecting a node type for a stage no longer clears itself when you edit another
    field or save, so stages can no longer be saved in an invalid state.

- Use the fresco-ui RichSelectGroup for choosing sociogram background types.
- Show linked text as plain text in item previews to keep it readable against colored backgrounds.
- Use the fresco-ui Likert scale for roster search accuracy settings.
- Load the newest app shell on fresh online launches while preserving the precached offline startup path and keeping in-progress interviews on the active offline-safe shell.
- Improve printed protocol summaries with neutral table colors.
- Replace Architect alert-like panels and editor tips with the shared fresco-ui Alert component.
- Use responsive shared dialogs throughout Architect while preserving Interviewer's purpose-built home modal sizing.

## 8.0.0-beta.7

### Minor Changes

- Add a developer authoring mode for source-linked template protocols, including a toolbar action that saves edited template, sample, and development protocols back to the canonical protocol source package.
- Use the shared rich text editor for protocol text fields and add support for inserting hyperlinks.

## 8.0.0-beta.6

### Minor Changes

- Architect now uses the shared Network Canvas design system — the same theme foundation as Interviewer. Interface elements shared between the apps, including the app update dialog, confirmation dialogs, and form fields, now display correctly. Architect's appearance is otherwise unchanged, with a few small refinements: fonts are bundled with the app rather than loaded from Google Fonts (better offline support and privacy), timeline stage cards show a subtle highlight when hovered, and badge text on dark backgrounds is easier to read.

### Patch Changes

- The Narrative Pedigree stage editor's at-risk help text no longer references the removed "may be affected" (homozygous) marker. At-risk relatives are now described only as "may develop" or "may carry" a condition, and the copy clarifies that a solid, filled symbol indicates a clinically affected individual (per Bennett et al., 2022 nomenclature), so at-risk relatives always appear as unfilled symbols marked with a "?".

## 8.0.0-beta.5

### Minor Changes

- Replace the update toast with a version indicator that shows when an update is available or has just been applied, and displays the release changelog. Updates now apply automatically on a fresh load when no work is in progress.

### Patch Changes

- Fix minor styling from invalid Tailwind classes: button colour transitions, the
  search field's clear-icon colour, and the ordered-list error text colour.
- Close a batch of data-durability, privacy and safety gaps surfaced by the pre-release audit follow-up:
  - **Encrypted variables:** editing a field in the Network Composer or Family Pedigree editors no longer strips the variable's `encrypted` flag.
  - **Analytics privacy:** import-validation failure analytics no longer embed protocol-derived strings (codebook keys, variable names, entered values) — only structural error codes/paths are sent.
  - **Asset export:** distinct assets whose names sanitise to the same archive entry no longer silently overwrite each other, and the primary Download button now warns when a `.netcanvas` is exported with unresolved assets.
  - **Validation timing:** an edit that lands while a validation is in flight is no longer dropped, and auto-undo no longer reverts a valid newer edit or stacks dialogs.
  - **Undo/persistence:** inline-created variables with an invalid name show a friendly error instead of throwing; a mismatched rehydrated protocol id/content pair can't autosave the wrong content into a library row; a `sessionStorage` quota failure now surfaces the storage-unavailable banner instead of silently going in-memory.
  - **Preview:** assets held in the Safari-private in-memory fallback are now transferred to the preview tab, so media/roster protocols preview correctly.
  - **PWA updates:** the update auto-apply now also defers during the autosave-debounce window after a stage edit and during bundled-template imports, so a fresh-load auto-update can't reload mid-write.
  - **Storage GC:** orphaned asset blobs are now removed within a transaction that includes the assets table, so the delete no longer throws and leaves the blob behind.
  - **Stage editor:** a multi-step browser Back from a dirty stage editor now prompts before discarding the draft, and the unsaved-variable dialog confirms before a backdrop dismiss.

## 8.0.0-beta.4

### Patch Changes

- Fixed a memory leak in the protocol summary where an asset preview's object URL was never released if the asset finished loading after the preview had already closed or switched to a different asset.

## 8.0.0-beta.3

### Minor Changes

- Renamed the app from "Architect Web" to "Architect". The browser tab now reads **Architect** and the package is `@codaco/architect`. Your protocols, saved work, and workflow are unchanged.

## 8.0.0-beta.2

### Minor Changes

- You can now work on more than one protocol at a time in separate browser tabs.
  Each tab keeps its own open protocol and edits, so opening a second protocol in a
  new tab no longer disturbs the first, and reloading a tab keeps the protocol you
  were editing. Opening a fresh tab starts at the start screen. If you open the
  same protocol in two tabs, the second becomes a read-only view that tells you the
  protocol is already open elsewhere, so the two tabs can't overwrite each other's
  changes.

### Patch Changes

- Pre-release audit fixes across the protocol designer. Your work is protected in
  more places: the undo history no longer quietly fills up browser storage, an
  interrupted export now tells you which resources were skipped instead of failing
  silently, exported protocols keep same-named resources distinct, and reloading
  for an update warns you before discarding an in-progress edit. Deleting and
  editing entries in the codebook is safer — encrypted variables stay encrypted,
  in-use resources can no longer be removed by mistake, and clearer prompts appear
  when a change would affect another part of your protocol. The Family Pedigree,
  Narrative Pedigree, and Network Composer editors handle diseases, edge types,
  labels, and source-stage changes correctly; Family Pedigree's fixed value sets
  (such as biological sex) stay read-only after they're created; and previewing is
  more robust (clearer errors instead of a preview that never loads). Option labels no longer
  pick up stray blank lines. Privacy is tightened: analytics no longer transmits
  your protocol's text, and a Content-Security-Policy is applied to the deployed
  app.

  Starting up is nicer too: a loading animation now appears while the app opens
  instead of a blank screen, and the "install Architect" banner disappears on its
  own as soon as you install the app, without needing to refresh.

## 8.0.0-beta.1

### Patch Changes

- Fix the Information stage editor producing invalid protocols. Text blocks could previously be resized, which set a display size that is no longer valid for text. Content blocks are now managed as a reorderable list with no limit on how many you can add, and a display size (Small, Medium, Large, or full size) can be set on image and video blocks only.

## 8.0.0-beta.0

- Start of the changeset-driven beta release line.

## 7.0.0-beta.1

### Patch Changes

- Updated dependencies [02c4314]
  - @codaco/fresco-ui@2.12.2
  - @codaco/art@0.1.0

## 7.6.0

### Minor Changes

- 7775d5f: Replace FamilyTreeCensus stage editor with FamilyPedigree, matching restructured protocol schema. The new editor organizes configuration into Node Configuration and Edge Configuration sections, simplifies the census prompt, and generalizes disease nomination prompts into generic nomination prompts.

### Patch Changes

- Updated dependencies [f1dbd8d]
  - @codaco/protocol-validation@11.4.0

## 7.5.2

### Patch Changes

- Updated dependencies [b8b9fb0]
  - @codaco/protocol-validation@11.2.0

## 7.5.1

### Patch Changes

- Updated dependencies [4f2d778]
  - @codaco/protocol-validation@11.1.1

## 7.5.0

### Minor Changes

- 273bcbe: Add optional showTransit and allowSearch configuration options to geospatial interface mapOptions:

  - showTransit: When enabled, Fresco displays transit layers on the map
  - allowSearch: When enabled, participants can search the map for locations

  Both options default to false (disabled).

- Updated dependencies [273bcbe]
  - @codaco/protocol-validation@11.1.0

## 7.4.0

### Minor Changes

- 8f91391: Remove `introductionPanel` from Geospatial interface schema.

  This is a breaking change for existing protocols that include an `introductionPanel` on Geospatial stages. Protocols with Geospatial interfaces no longer support or require an introduction panel.

### Patch Changes

- Updated dependencies [8f91391]
  - @codaco/protocol-validation@11.0.0

## 7.3.0

### Minor Changes

- b713317: Add greaterThanOrEqualToVariable and lessThanOrEqualToVariable validations for number, datetime, and scalar variable types

### Patch Changes

- Updated dependencies [b713317]
  - @codaco/protocol-validation@10.1.0

## 7.2.0

### Minor Changes

- 23b675c: Migrate from direct PostHog usage to @codaco/analytics package for consistent analytics across all Network Canvas apps

## 7.1.0

### Minor Changes

- 01448c8: Split Family Tree sexVariable into egoSexVariable and nodeSexVariable.

  This is a breaking change for existing protocols that reference the old sexVariable field. Protocols with Farmily Tree interfaces require that the egoSexVariable and nodeSexVariable be defined separately.

### Patch Changes

- Updated dependencies [01448c8]
  - @codaco/protocol-validation@10.0.0

## 7.0.3

### Patch Changes

- Updated dependencies [cc2adc3]
  - @codaco/protocol-validation@9.0.0

## 7.0.2

### Patch Changes

- Updated dependencies [9958b67]
  - @codaco/protocol-validation@8.0.2

## 7.0.1

### Patch Changes

- Updated dependencies [84d09e3]
  - @codaco/protocol-validation@8.0.1
