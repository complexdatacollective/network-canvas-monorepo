# @codaco/sample-protocol

## 2.0.0

### Major Changes

- 151e511: The development protocol and the sample protocol are now schema 9 protocols.
  Their text is declared as US English (`en-US`). The development protocol is also translated into
  Spanish (`es`) and opens with a language chooser stage. Their `experiments`
  setting is now empty, because schema 9 needs no experiment to encrypt an
  attribute marked as encrypted: the development protocol's encrypted attribute
  is still encrypted. Its stage filters and skip logic no longer have rules
  comparing that attribute's answers, which schema 9 refuses: they only ever
  compared its encrypted text, so its stages behave as they did. Reading them
  needs a version of `@codaco/protocol-validation` that knows schema 9, because
  earlier versions can't read a schema 9 protocol.

### Patch Changes

- c97571a: The prompt tips of the Dyad Census, One-to-Many Dyad Census and Tie-Strength
  Census editors no longer ask researchers to refer to "these two people". Each
  tip now says which nodes the participant sees, and how to show their labels in
  the question with the syringe button's "First node: label", "Second node:
  label" or "Node label" entries. The Tie-Strength Census tip also asks for a
  prompt that every point of the scale, and the decline response, answers
  sensibly, in place of a yes-or-no question. The tips are translated into every
  Architect language.

  The sample protocol now uses piped text: its University Per Alter Form names
  the university in both questions, and its Classmates Dyad Census names the two
  classmates in its prompt.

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
  messages over a catalog in a chosen locale; `@codaco/fresco-ui`'s rich text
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

- f4cad80: An Information stage's page is now a single translatable string. Its page heading, text, images,
  audio and video, which were a title and a list of separate items, are written
  together in a single editor in Architect, in the order participants read them.
  The page heading is a heading at the top of the page. An image, audio recording
  or video is added from the editor's toolbar (Insert image, Insert audio, Insert
  video) and appears in the text as a block, which can be dragged to another place.
  Selecting a block opens its settings beside it: a description for participants
  who cannot see or hear it, a display size for images and videos, where it sits
  across the page, and, for audio and video, whether it starts playing
  automatically and whether it repeats when it ends. Both are on unless you turn
  them off. An image or video can also be resized by dragging the handle at its
  corner, which takes it to the nearest of the display sizes. The editor grows
  with the page, so all of it stays in view.

  Each language of a protocol has its own localized string for the page, so a
  page can show a different file in each language. The translation table shows each file as a line naming
  it and keeps it in place while you edit the words around it, and the printable
  summary lists each file where it sits in the page, with its settings.

  The rich text editor's toolbar is regrouped: undo and redo, the style of the
  line (one list offering Paragraph and each heading, in place of a button for
  each heading), bold and italic, lists, then what inserts something into the
  text (a link, a thematic break, an emoji), what inserts a file, and what
  inserts a placeholder. Where the editor is too narrow for it, it wraps onto
  another line a button at a time, instead of hiding its last buttons.

  Upgrading a protocol from schema 8 joins each Information stage's page heading
  and items into a single translatable string, in the order in which they were
  shown, so participants see the
  same page. Where items joined as they are would read differently (two numbered
  lists one after the other, which would number straight through as one list, or
  links in two items that share a label), the page's text is written again in a
  form that reads the same and keeps them apart. An audio recording keeps playing once, at the start of its line, as
  it did before. A page heading that contained only spaces is left out, as is an item
  whose file is no longer among the protocol's resources; a page that would then
  be empty shows the name of its stage as its heading. A note written on a block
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
  `![description](asset:<assetId>?size=small|medium|large&align=start|end&autoplay=false&loop=false)`.
  `@codaco/shared-consts` exports what a block can be (`ASSET_BLOCK_KINDS`,
  `ASSET_BLOCK_SIZES`, `ASSET_BLOCK_ALIGNMENTS`, `ASSET_BLOCK_DEFAULTS`, their
  guards and the `AssetBlockAttributes` type).
  `@codaco/protocol-validation` exports the grammar (`assetBlockMarkdown`,
  `readAssetBlockUrl`, `assetBlocksInMessage` and others) and how a block is
  shown (`assetBlockFile`, `assetBlockSettings`, `assetBlockAlignmentShows`), reports a block whose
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

- 43acfe0: Per Alter Form, Per Alter Edge Form, Dyad Census and Tie-Strength Census
  stages no longer have an introduction panel. Instructions for participants
  before these stages now live in Information stages, so they are written,
  translated and skipped in one place. An Ego Form keeps its introduction, a
  title and optional text shown above its questions.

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
  jumped to the original stage now jumps to the new one. An Ego Form keeps its
  panel. The migration notes describe this in every supported language.

  For developers: only the schema 9 Ego Form has an `introductionPanel`, and
  `SyntheticInterview` takes introduction panel options for Ego Forms only.

- 7bc3d43: A Name Generator for Roster Data stage now has a required panel title, the
  heading above the people a participant can add, which the interview used to
  show as built-in "Available to add" text. Researchers can change and translate
  it like any other protocol text, in a new **Roster panel** section of the stage
  editor, and Architect's protocol summary lists it. A new roster stage starts
  with "Available to add" in each of the protocol's languages that Network Canvas
  has wording for, and in English in a default language it has none for.
  Architect fills it into a language added later, even where the researcher has
  changed it in another language, and into a language the protocol's text is
  corrected to where it is still Network Canvas's title. Upgrading a protocol from schema 8 gives each roster stage the
  heading that participants have always seen, and the bundled sample and development
  protocols carry it.
- 1c6f90a: Schema 9 adds directed edge types, allowed connections between node types,
  layouts, and stages that show several node types.

  - An edge type can set `directed: true`. Two edges of a directed type can join
    the same two nodes in opposite directions. An edge type can also list
    `endpointRules`, the pairs of node types that its edges can connect; for an
    undirected type the order of each pair does not matter.
  - Node positions are stored in `codebook.layouts` instead of in variables of
    type `layout`, which schema 9 no longer allows. A Sociogram names one
    `layout` for all of its prompts, each Narrative preset names the layout that
    it shows, and a Network Composer names the layout that it sets.
  - A stage's node subject is now `{ entity: 'node', types: [...] }`. The
    Sociogram and Narrative accept several node types; other stages accept one.
    A Network Composer has no subject, and lists the node types that
    participants can add in `nodes` entries.
  - A Dyad Census, Tie-Strength Census or One-to-Many Dyad Census stage has no
    subject. Each Dyad Census and Tie-Strength Census prompt lists the node
    types that it asks about in `nodeTypes`, so the prompts of one stage can
    ask about different node types. In `@codaco/protocol-utilities`,
    `SyntheticInterview.addStage` no longer accepts `subject` for these stages.
    When a prompt given to it names no node types, it uses the first node type
    in the codebook.
  - Every Sociogram prompt lets participants position nodes, and can also let
    them highlight nodes (`highlight`) or connect them (`edges.create`), but
    not both. Highlight attributes name their node type. A Sociogram or
    One-to-Many Dyad Census prompt has one list of sort rules, applied in
    order: a rule about an attribute names its node type, a rule by nomination
    order names no node type, and a rule with `property: '@type'` and an
    `order` of node types sorts nodes by their node type. On these stages and
    on the bin stages, a rule about a categorical or ordinal attribute can give
    an `order` of the attribute's values instead of a direction.
  - A One-to-Many Dyad Census prompt names its connection explicitly.
    `focalTypes` lists the node types whose nodes take turns as the focal node,
    and `listedTypes` lists the node types that the participant selects from;
    each list has at least one node type. On a directed type,
    `focalRole: 'target'` makes every focal node the target of the edges that
    the prompt asks about, and without it every focal node is the source. An
    undirected type has no ends, so the setting changes nothing there.
    `getFocalNodeTypes` and `oneToManyRepeatsPairs` in
    `@codaco/protocol-validation/edge-type-rules` answer which node types can be
    focal and whether the prompt can ask about the same pair twice, which is
    the only case where `removeAfterConsideration` matters. Validation reports
    a focal or listed type that the edge type does not connect to any type on
    the other list. `findUnworkableOneToManyTypes` finds the stages that a
    change to an edge type would leave with such a prompt.
  - The setting that removes a node from the list after its turn as the focal
    node moves from the One-to-Many Dyad Census stage's
    `behaviours.removeAfterConsideration` to each prompt's
    `removeAfterConsideration`, which is absent when nodes stay in the list.
    Migration from schema 8 copies the stage's setting into each prompt.
  - Migration from schema 8 turns subjects into one-element lists (on a census
    stage, into each prompt's node types), layout
    variables into layouts, a Sociogram prompt's edge creation or highlighting
    into `edges.create` or `highlight` (splitting a Sociogram whose prompts used
    different layout variables into consecutive stages), and
    a Network Composer's node type into its first node entry. Edge types stay
    undirected with no allowed connections. A layout whose name, or whose
    `_x`/`_y` export columns, would clash with another layout or a node
    variable is renamed to `<name>_<node type name>`, followed by a number if
    needed, so its export columns are renamed too.
  - `@codaco/protocol-validation/edge-type-rules` exports the helpers that
    answer every question about direction and allowed connections, including
    `validateNetworkAgainstEndpointRules` for a network asset.
  - `@codaco/shared-consts` adds the `@codaco/shared-consts/edge-identity`
    subpath, and `findLayoutExportColumnConflicts` for the export columns of
    layouts.
  - Exports: in GraphML, each edge of a directed type carries
    `directed="true"` in a graph that stays declared undirected. Each layout is
    exported as `<name>_x` and `<name>_y` columns in CSV, and as `<name>_X` and
    `<name>_Y` in GraphML. Allowed connections are not exported.
  - Synthetic interviews generate directed edges, edges that follow allowed
    connections, and positions in layouts.
  - The bundled sample and development protocols use directed edge types,
    allowed connections, layouts and stages with several node types.

- 83dc891: Every object in a schema 9 protocol that is edited, reordered or pointed at on
  its own now has an `id` that is a UUID, and no two objects in one protocol may
  share an id. That covers stages, prompts, panels, form fields (including a
  Network Composer's node and connection forms), filter rules, sort rules, a
  prompt's additional attributes, a Name Generator Roster's card and sortable
  properties, Narrative presets with their edge and highlight rows, Narrative
  Pedigree diseases and Network Composer edge configurations.

  Each option of a categorical or ordinal variable has an `id` too, which text
  uses to give a version of its wording for that answer. Answers are still
  stored and exported by the option's `value`. The options of a yes/no variable
  have no `id`.

  Upgrading a protocol from schema 8 gives every one of these objects a new,
  random UUID, including any that already had one. Skip logic destinations and
  Narrative Pedigree source stages follow the stages they point at; where two
  stages shared an id, they follow the first. The stage and prompt ids stored in
  an interview's nodes are not changed. Upgrading the same protocol twice gives
  different ids. The stages an upgrade adds no longer have readable ids such as
  `finish`, so find a Finish Screen stage by its type. Options are the
  exception: an upgrade gives each option of a categorical or ordinal variable
  an id worked out from its variable and its value, so upgrading the same
  protocol twice gives each option the same id both times.

  The ids that node types, edge types and variables are stored under in a
  schema 9 codebook must be UUIDs too. Readable ids such as `person`, `knows` or
  `age` are refused. No two variables in the codebook may share an id, and no
  two node types or two edge types may share one. Upgrading a protocol from
  schema 8 keeps every node type, edge type and variable id that is already a
  UUID, as they are in protocols made in Architect. It gives each other id a new,
  random UUID and updates everything in the protocol that refers to it: stage
  subjects, edges that stages create or show, filter, skip logic and sort rules,
  form fields, prompt and layout variables, and Narrative Pedigree attributes.
  Text in a schema 8 protocol cannot show values, so braces that it contains
  become ordinary characters, and there is no reference in it to update. Names
  do not change, so exported data keeps the same column
  names. During the interview, a roster column is matched to the variable whose
  id or name is the same as its heading, so a heading that is an id that the
  upgrade replaced no longer matches, unless it is also the variable's name.
  Interviews already collected are not changed.

  For developers:

  - `ProtocolObjectIdSchema`, `ProtocolObjectId`, `ProtocolObjectKind`,
    `isProtocolObjectId` and `createProtocolObjectId` describe and make ids, and
    `createOptionId` makes an option's.
  - `collectProtocolObjectIds` lists every id in a protocol with its path and
    kind, `findDuplicateProtocolObjectIds` lists the ids used more than once, and
    `freshenProtocolFragmentIds` gives a stage or list of stages new ids wherever
    they would collide with ids already in a destination protocol, updating stage
    references, and the condition and option ids that the fragment's text names,
    and returning the old-to-new id map.
  - A repeated id is reported once at each place it is used, as a `custom` issue
    with `params.rule === 'duplicateObjectId'`. Each issue from `validateProtocol`
    has an optional `objectId`, the id of the nearest object it is about, and
    `enclosingProtocolObjects` finds that object for paths into any part of a
    protocol, such as a single stage. `withEnclosingObjectIds` adds the id to a
    list of issues, `collectProtocolObjectIdsFromSchema` lists the ids in one part
    of a protocol, and `deterministicProtocolObjectId` makes repeatable ids for
    generated protocols.
  - `VariableIdSchema`, `isVariableId` and `createVariableId` describe and make
    variable ids, and `EntityTypeIdSchema`, `isEntityTypeId` and
    `createEntityTypeId` do the same for node and edge type ids.
    `deterministicVariableId(namespace)(label)` and
    `deterministicEntityTypeId(namespace)(label)` make repeatable ids for
    generated protocols and fixtures. `renameCodebookIds(document, renames)`
    gives a schema 9 document's types and variables new ids and updates every
    reference to them, with the types `CodebookIdRenames` and `VariableOwner`.
  - `findDuplicateId`, `duplicateIdRefinement`, `uniqueFormFieldIds`,
    `uniqueFormFields` and `MAX_STAGE_ID_LENGTH` are removed, and
    `createDefaultFinishSessionStage` requires a `ProtocolObjectId`.
  - `SyntheticInterview` gives every object it builds a UUID id that is the same
    for the same seed and build order. Its stage handles carry that id, and a
    readable row id passed to it is used as a label for the id it makes. The
    node types, edge types and variables it adds get UUID ids in the same way: a
    readable id passed to it is used as a label, a UUID passed to it is kept,
    and callers read the id from what the add call returns. Each option of a
    categorical or ordinal variable gets an id named by its variable and its
    value, unless the caller gives one.
  - The schema 9 sample and development protocols carry UUID ids, in their
    codebooks and option lists as well.

- 9fdb4ff: When an interview task cannot be displayed, the error screen's copy button now reads "Copy" and changes to "Copied" for a moment once the debug information has been copied, which screen readers also announce. The message above it is now set out as a heading and short paragraphs instead of one block of text, in every language the interview ships. New protocols get the new wording; a protocol that already holds its own wording for this message keeps it.

  In Architect, the Languages page now offers the translation table even when a protocol has only one language, since that is where the protocol's own words for the interview, such as this error message, are edited.

## 1.0.4

### Patch Changes

- cd75518: Require an answer in the bundled protocols' quick-add and "other" fields

  Quick-add name generators and the follow-up question behind a categorical bin's
  "other" option used to require an answer on their own. They now follow the
  validation set on the attribute they write to, and upgrading a protocol to
  schema 8 adds `required` to those attributes so nothing changes for existing
  studies. The protocols bundled with Architect and Interviewer were never
  upgraded that way, so participants could leave these fields blank. The sample
  protocol, the development protocol and the Colored Eco-Genetic Relationship Map
  (CEGRM) template now require an answer in those fields again.

## 1.0.3

### Patch Changes

- b467615: Add forward skip destinations to schema 8, shared skip evaluation, synthetic
  network generation, and the interview runtime. Hidden stages can now continue
  at a later stage or route to the interview finish screen, with live route
  recalculation, safe Back navigation, and confirmed one-screen overrides for
  unavailable stages.

  Also keep shared Select fields correctly labelled and contained when option
  labels are long. The bundled sample protocol now ends the interview when a
  participant declines consent.

## 1.0.2

### Patch Changes

- 4c994ec: Re-encode the bundled video stimulus assets (H.264, CRF 24) to cut their size by
  ~88% (~16.5 MB -> ~2 MB) with no visible quality change (SSIM ~0.998). Same
  filenames, container, and codec, so consumers need no changes.

## 1.0.1

### Patch Changes

- d96450e: Bring the bundled protocols into conformance with the current schema 8 so they open in Architect without a "Protocol Validation Failed" dialog. These protocols are tagged schema version 8, so the open path skips migration and stale legacy keys are never stripped.
  - Sample Protocol: removed `size` from Information **text** items (schema 8 only allows `size` on asset items).
  - Development Protocol: removed `size` from text items, dropped the no-longer-supported `form.title` on the ego/alter/alter-edge forms, removed the unused `loop` flag on the `withSound` asset, dropped the `highlight` block from the Sociogram prompt that also created edges (the two are mutually exclusive), and renamed the venue node type's `name_variable` to `venue_name_variable` so variable record keys are unique across entity types.
