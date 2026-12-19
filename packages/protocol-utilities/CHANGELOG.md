# @codaco/protocol-utilities

## 6.0.0

### Major Changes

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

- dfcee00: Node types, edge types and attributes have only a name again. Architect no
  longer asks for a separate label when you create or edit one, because
  participants never see either. Where a stage does show an edge type to
  participants, the stage gives it its own translatable label: in a Narrative
  preset's legend, and in a Network Composer stage's toolbar. A node with no
  name is shown as "Unnamed".
- 2729855: The Family Pedigree is redesigned, and schema 9 carries the new stage. Schema 8
  keeps the Family Pedigree stage that has already been released, unchanged.

  **In the interview**, participants build their family on a pan-and-zoom canvas.
  Selecting a person opens a side panel for their details. Hovering a person, or
  focusing them from the keyboard, offers to add a parent, partner, sibling or
  child. The participant is shown as "You" and is never asked their name. People
  the participant leaves unnamed are shown by a kinship word in the stage's
  wording: gendered (mother, brother), gamete-based (egg parent, sperm parent),
  or the participant's own choice. When gender identity is asked, those words
  follow each person's gender identity; otherwise they follow sex assigned at
  birth. Gender identity may be left unanswered, because a participant may not
  know a relative's gender identity; an unanswered biological parent is then
  named from their sex assigned at birth.

  - Names the participant types follow the name attribute's validation in the
    codebook. Encrypted name attributes work, using the usual passphrase prompt.
  - When the participant leaves the stage, each unnamed person is given a
    distinct label as their name, so later stages can tell people apart, for
    example "Sister (partner of Tom)". The stage records who holds a generated
    label in its stage metadata as a fingerprint, not as text. On a return visit
    the labels follow the family as it changes, and a name typed on a later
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

- 1769104: `SyntheticInterview` builds localized schema 9 protocols.

  - A built protocol declares `localization: { defaultLocale: 'en-US', locales:
    ['en-US'] }`. Call `setLocalization({ defaultLocale, locales })` to declare
    other languages.
  - Every builder option that holds participant-facing text (stage labels,
    prompts, form prompts and hints, option labels, Information items, panel
    titles and so on, including a family pedigree stage's `nodeConfig.form`) takes
    a `TextInput`: a plain string, which is escaped into an ICU literal message
    in the default language, or a `LocalizedString` locale map, which is used as
    written.
  - A Narrative preset's `edges.display` takes edge type IDs and writes each one
    as `{ type, label }`, with the edge type's name as the label in the default
    language. A Network Composer edge entry takes a `label` `TextInput`, which
    defaults to the edge type's name.
  - A Narrative preset still takes `highlight` as a list of variable IDs, and
    writes each one as `{ variable, label }`, with the variable's name as the
    label in the default language.
  - A Network Composer form field always has a caption: the `label` you pass,
    or else its variable's name in the default language, escaped so that
    markdown shows it as written.
  - `addStage('LanguageChooser')` adds a language chooser stage.

  **Breaking:** the text in a built protocol is a `LocalizedString`, not a
  `string`, so code that reads a built stage's `label`, a prompt's `text` or an
  option's `label` must read the locale it wants, for example
  `label['en-US']`.

- c8dfb28: `SyntheticInterview.setExperiments()` now takes schema 9's experiments, which
  no longer include `encryptedVariables`: an attribute added with
  `encrypted: true` is always encrypted by the interview. The interview payloads
  it generates include `experiments` only once they have been set, instead of
  `null`.

### Minor Changes

- c512d27: Add Arabic (`ar`), the first right-to-left language, to the shared language
  list and translate every shared catalog into it: the common controls, the
  components, the export and protocol messages, and the protocol upgrade notes.
  An app that lists `ar` among its languages now gets these in Arabic, laid out
  right to left. No app lists it yet.

  The Arabic is Modern Standard Arabic, checked by reverse translation and not
  yet reviewed by a native speaker. Its terminology is recorded in
  `packages/app-i18n/glossary/ar.md`.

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

- 8d6c0af: Piped text can contain logic, and a node type can label its own nodes with it.

  **Logic in piped text.** Every text field that pipes values (prompts, form questions, introductions and the rest) has a second toolbar button beside the syringe, Insert logic. The syringe menu, and typing `{`, now insert values only. The logic menu inserts:

  - **If … else** and **If not … else**: text shown when rules are met, and text shown otherwise. Choosing one opens the rule builder that filters and skip logic use. An If can take further **else if** rows, each with rules of its own, and rows can be removed.
  - **Different wording for each answer** to a categorical, ordinal or yes/no attribute, wording that fits a number, and wording for the participant or someone else.

  The rules of an If are asked where the text is shown. They can compare the participant's attributes; in text shown with a node or an edge (a form about it, a pair in a census, a node being placed) they can also compare that entity's attributes, and for a node ask about its edges: whether it has an edge of a type, an attribute of one, or how many it has. A count can be compared with a number, or be the highest or the lowest among the nodes of the type (nodes that tie all match, and none does while every node has the same count). Text shown with two nodes asks which of them the rules are about.

  Logic is drawn in a colour and with an icon of its own, so it can be told from a value. It opens in place when selected, as before; folded, its pill now also shows what its versions say (`group: 👪 · 🎉 · 💼 · +1`), so the choices are visible without opening it. A case can contain further logic.

  **Dynamic node labels.** The node type editor in Architect has a new Dynamic label section, switched on with a toggle, where a researcher writes the label shown on every node of the type, in place of the label the interview chooses on its own. It is written in the same editor: text and emoji, the node's attributes, the label the interview would otherwise have chosen ("Default label"), and logic about the node, including its edges. Encrypted attributes are not offered; a label can still show an encrypted name through the default label.

  Interviewer and Fresco show the label wherever they draw a node, and wherever a prompt or form pipes a node's label. Labels and stage text follow the answers and edges they test as they change, in the participant's language. A label that comes out empty leaves the node with the label the interview would have chosen. Each node is redrawn only when its own label changes: an edge added elsewhere in the network redraws nothing else.

  - `@codaco/protocol-validation`: schema 9 stages take an optional `conditions`, and node types an optional `dynamicLabel` (`text`, `conditions`). `conditions` are keyed by UUID (`createConditionId`). A condition is `{ about?, join?, rules }`, whose rules are filter rules or the new edge-count rule (`{ type: 'edge', options: { type?, count, value? } }`). A message chooses its wording by one as `{condition_<id>, select, true {…} false {…} other {…}}`, with each `-` of the id written as `_`. `DynamicValueSite` gains `nodeLabel`. New exports include `ConditionSchema`, `ConditionsSchema`, `EdgeCountComparisons`, `isEdgeCountRule`, `conditionsContextOf`, `NodeLabelSchema`, `nodeLabelValueContext`, `findNodeLabelProblems`, `createConditionId`, `TRUE_CASE` and `FALSE_CASE`.
  - `@codaco/fresco-ui`: `RichTextEditor` takes a `logicMenu` and an `onVersionsAction` handler; an insert menu item can `request` its content before it is inserted; a set of versions can be drawn as logic (`variant`), carry actions of its own and on each version, and shows a preview of its versions while folded. `TokenPill` takes a `variant`.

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
  - Finish stages stay together at the end of the timeline: they can be
    reordered among themselves, but dragging one above the first finish stage,
    or another stage below it, stops at that point. A protocol's only finish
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

- ba494e6: Each preset of a Narrative stage can now have its own filter, so one stage can
  show a different part of the network in each preset: everyone in one view, and
  only family members in the next.

  **Protocols (`@codaco/protocol-validation`)**

  - In schema 9 a Narrative stage has no `filter` of its own. Each entry of
    `presets` takes an optional `filter` instead, with the same rules as a stage
    filter.
  - Migrating a protocol to schema 9 copies a Narrative stage's filter to every
    preset of that stage and removes it from the stage, so each preset shows the
    same people as before.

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

- f0b90d1: The Family Pedigree and Narrative Pedigree now draw custom node shapes. A person whose type gives them a custom shape, as its default shape or through a mapping, is drawn with that shape on the pedigree, where they used to be drawn as a circle. The lines joining them to their relatives end at the edge of the box their drawing fills, and stay hidden behind a drawing that is partly see-through. In the Narrative Pedigree, a person with a custom shape is drawn with it until a condition is chosen. Once one is chosen they are drawn as a circle, as before, because standard notation is drawn only on a circle, a square or a diamond. A saved snapshot shows custom shapes in the person type's color.

  For developers: `SyntheticInterview`'s node type handle gains `setCustomShapes`, which records custom shapes on the generated codebook's node type.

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

### Patch Changes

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

- 7050d25: When a network generator's constraints cannot be met, the message now prints a
  fixed layout or categorical value as JSON instead of `[object Object]`.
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

- Updated dependencies ([0aee4be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0aee4be0be8a8efe379ea249b47b6ca754702d21), [f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [2c391db](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2c391db98702a99edecba552d5d4d74015ba06a5), [9fdb4ff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9fdb4ff704487d4178d6ad5470e5440c056ebd55), [dbe200d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dbe200d929c68fa361a292ef043b3511c290c1e2), [15155f3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/15155f30295aadbf41691556a7251685b392ee52), [9f851e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f851e634613886b43064e63d8ef8298658e6ea1), [c512d27](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c512d27443dcb5ce025d2bfa4d5f7364ee8c8483), [a2c78b7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a2c78b76dd606d7c57bcf827776a4594fdcff521), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [22a05bd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/22a05bd3791fb5bf42355ae59959c650b2e63da0), [3d7bcc6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3d7bcc6e0f461d0c8526b5528cd1b32f59277f4c), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [7d8e136](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d8e13644eaf7da31b7c2192c4faad0b7104bc10), [8b35658](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8b35658a427674b37ae8fada8c4f38f6b0689b16), [8884dec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8884dec06e921f61be7ea36b5c1c81384c302d82), [716e3d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/716e3d75854022d1becf9d207eb2b159ead8185a), [dfcee00](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfcee00beb5a93d6e8ef0bea602d266091c6c5d7), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [80decb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/80decb060a59d10ce7fa4f500bfd48cdf9da97f4), [8d6c0af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8d6c0af4148f117a4884ec841e931341c3b310f7), [9c1aeff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9c1aeff40eca424c3ed29d3f98ff6b6b4e1a4c74), [e749c06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e749c06db7d8ee60d34a06d232ebbe33b4a38ba0), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [d37caeb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d37caeb88177c822197e0088d21d1a2270976cbb), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [43ffe6f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43ffe6f1680658ff475ed51bc924557f282afbd8), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [e19212d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e19212d927ad92bf8866c1ea5a513628676419cf), [1432069](https://github.com/complexdatacollective/network-canvas-monorepo/commit/14320697db5c21da818bd474ab18737d7b22d36a), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [db8a2af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db8a2afe52bcd4eebf3240b0aab2fee13a33a77a), [dfc350b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfc350b80e0a953c8ddd26507d21a7209d86072f), [2408129](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2408129ceb43de2d91a0365e966cffa462afc6d0), [7fa80c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7fa80c26ae731b2919033c33299eea5f7785695a), [630410b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/630410bedccb59e3ea94d866a3234a98abd3a78c), [1d2b623](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1d2b623e77327a01bd2e1462d288ecab5b82c23d), [ba494e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ba494e679b3f0f39e61a8c040cee6c259a419b5d), [b864df6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b864df670b86c3a94214fa232a1b0ea09f2789b6), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [e31a3c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e31a3c97a48d8c10c6b788957c68a5d4073a7512), [ab9a884](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab9a884c73208b942a19c2e032b079e8b3f6ae98), [f8bf0c3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f8bf0c3baec102c837f3a50e79ea7ad71e7c62ad), [0e9243e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0e9243e5bd375df66f625ae1c94b62c891def082), [0336cf4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0336cf4696df7e3c6f8bbd4a7416cf87f9a46676), [6cc9d9d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6cc9d9de66924da47480cbf3405ac84cd16cc367), [72b189a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/72b189ae35ec66ae2cafb99ff0fe47686c72ace8), [965a657](https://github.com/complexdatacollective/network-canvas-monorepo/commit/965a657ed8aca7d06419bbccf3b3923ab438217c), [649f178](https://github.com/complexdatacollective/network-canvas-monorepo/commit/649f178d9c6b7841b87655207618d1863109d43c), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [43acfe0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43acfe075af1876a75051b288b72fc728a2ee0c4), [08d76d8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08d76d8da691c536eecbb252b7f1960a79321216), [7bc3d43](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7bc3d437143887b29bdafe5d880fa4a251416621), [f1a4324](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f1a43241cd9a604a20727e6c6b1c1b808133a7a2), [c68530b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c68530b55e361f0276f08155f7fbef70c3422883), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [40ff4e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/40ff4e93fbd889bddf42d094e2c3a063c5955816), [83dc891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83dc891289d0ea3ea2fc0632216bf1fadb0efc8f), [01189fd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01189fdde1a68bb8d6e53bf1e855917c39a06b21), [21c0963](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21c09634e067532645eb813ffaa247cfb117c259), [069c9d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/069c9d0dad52cd17743bbb7e0ac748a9bc113c0b), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [20cd773](https://github.com/complexdatacollective/network-canvas-monorepo/commit/20cd773b0ef51a9a8bcf4896205216e9a6f68727), [74763f9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74763f9d56744ce4eb74489832439f40fff2ae8f), [5f835c7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5f835c7222e9c469b570ec35f7f73b5404b9dced), [adeffb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/adeffb0b18f3d8bec9d520f539262fc55dd9f314), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a), [6079888](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6079888937a32353bda1ccba451bc38f8755b19c))
  - @codaco/protocol-validation@16.0.0
  - @codaco/shared-consts@7.0.0
  - @codaco/app-i18n@0.4.0
  - @codaco/network-query@1.3.0

## 5.0.0

### Major Changes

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
- f32135f: Simplified Chinese (简体中文, `zh-Hans`) is now available as an interface
  language in Architect, Interviewer and Fresco, alongside English and Spanish.
  Choose it from the language setting, or let it be selected automatically when
  your browser prefers Chinese. The built-in interview controls participants see
  are translated too; protocol content keeps the language it was written in.
- 6dc47ba: `SyntheticInterview.addManualNode` accepts an optional `{ promptIndices }`
  argument naming the prompts of its stage that nominated the node. Name
  generators list only the people nominated on their current prompt, so a
  manually seeded node without prompt indices exists in the network but does not
  appear on the name generator that created it.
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

- d0c3ada: `SyntheticInterview` now requires `@faker-js/faker` 10.6, so a given seed draws
  different personal names than before.

  Faker 10.6 reorganised its English first names by gender, which changes the
  names its seeded stream produces. Fixtures or snapshots that pinned generated
  names need updating: seed 42's first node, for example, is now "Nikita Crist"
  rather than "Mohammad Crist".

- 56e16d0: Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, React Aria Components 1.21, Tiptap 3.31.4, Mapbox GL 3.32, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3, PostHog, Prisma 7.10 and Electron 43.7.
- 0554def: The package now declares itself free of import-time side effects
  (`"sideEffects": false`). A bundle that imports only `SyntheticDataConstraintError`
  or the message helpers no longer carries the synthetic network generator and its
  `@faker-js/faker` dependency.
- Updated dependencies ([c5dc35b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5dc35b889d75c4f21657ce473ef6ec030660e24), [08fd0f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08fd0f7dc2c1a7b757b2caf64ae68aacaaf31572), [ee4ad52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ee4ad52b14e081d25f883d9d170454932749d5ab), [489bf51](https://github.com/complexdatacollective/network-canvas-monorepo/commit/489bf5173aad4d29e79c6a2a29d018223e369031), [bff61d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bff61d58f17fbb7b021e6591da9575ed4c12cc16), [62617a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/62617a9c21d7e6e200adc162417090a522fac1e6), [5b12f3b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b12f3b977d4244c398301541d978d825f53ea13), [216e8c4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/216e8c4e1cc63357f121d65150851536996ef3af), [f32135f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f32135fd036f07157198728377dfdbeb30dff747), [56e16d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/56e16d0de03049200559dbf6bf07671689e4d99b), [3093df5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3093df504bae4a945b77a7441aefd04c6abb4a7f), [e5f6a9a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e5f6a9ac0760f4a67ba353996b43327a5d1b0855))
  - @codaco/protocol-validation@15.0.0
  - @codaco/app-i18n@0.3.0
  - @codaco/shared-consts@6.2.0
  - @codaco/network-query@1.2.6

## 4.1.0

### Minor Changes

- 3ae3a94: Provide optional localized researcher guidance with complete Spanish catalogs:
  protocol import failures, migration approval notes and validation conflicts, synthetic generation
  refusals, and export progress. Applications can present this guidance in the
  active language while keeping existing technical diagnostics, event identifiers,
  and generated interview data unchanged.

  Synthetic generation guidance covers both `generateNetwork` and the public
  `SyntheticInterview` builder, including fixed-value conflicts and unsupported
  participant uniqueness rules.

  Protocol validation also exports `parseAcceptLanguage` for HTTP hosts to parse
  canonical, quality-ordered browser preferences through the shared locale
  negotiation flow.

### Patch Changes

- Updated dependencies ([026b518](https://github.com/complexdatacollective/network-canvas-monorepo/commit/026b5188636452e20570bb4c15e055c8d6d000e8), [2eafe92](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2eafe92060cd4aa1dbcde5c2b79d00d87bba9159), [e322f90](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e322f9040c9f5f4218ea8d7da1aa286ef4e719e9), [4ea797d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea797d7159622173f7a605cf2ce6cac1884e854), [d7e93c5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7e93c571df1fea1a8fc71d8c9d4f6692e2dbe7c), [55f5549](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55f554975bc6731a7f5bc94dde0a7000b64ce2da), [2bea7ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2bea7eed99b1f0f5056144a1d6ac30855c36513e), [02ead76](https://github.com/complexdatacollective/network-canvas-monorepo/commit/02ead76454267cb9fcc8e2810eb6189e6d3aabc9), [f84eb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f84eb32e7c776a088c412511183baf7e3b635021), [eea0b5a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eea0b5acf7c4b852a57c6b57c5a504a34a7d11c0), [eee19fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eee19fb93d4cb57d3c4d256971da78df15730a88), [b2ca402](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2ca402a852b5527e0455c7ff2949da3be50dccd), [3ae3a94](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ae3a9438da400fc357a0c71721d45cd32f3a7ac), [01aaed2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01aaed2d0bcd7ce203f50952ddd3e4ddeaed143a), [9d9f310](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9d9f310867e490c073374df20689def7be163f47))
  - @codaco/app-i18n@0.2.0
  - @codaco/shared-consts@6.1.0
  - @codaco/protocol-validation@14.0.0
  - @codaco/network-query@1.2.5

## 4.0.0

### Major Changes

- c599dac: This release improves the reliability, accessibility, and recovery of protocol editing in Architect.

  - Stage edits are now transactional: cancelling restores Codebook changes, incomplete settings remain open with actionable errors, and Information blocks retain their drafts while switching media types.
  - Forms, rule builders, the Codebook, timeline, dialogs, and resource library now provide accurate labels, keyboard operation, focus restoration, and layouts that work on smaller screens. Undo and Redo operate one change at a time without recording no-op edits.
  - A second tab now shows a read-only protocol instead of accepting changes it cannot save. Closing the editing tab restores editing from the saved copy, and deleting a protocol clears its history and releases associated resources.
  - Protocol names, resource cards, variable identifiers, and stage editors are bounded on narrow screens. Duplicate resource filenames are distinguishable without changing the names stored in the protocol.
  - Invalid imports, blocked edits, migration conflicts, preview completion, and deleted protocol routes now explain what happened and provide a safe recovery path.
  - Recent protocols in the library now show their description, and starter templates show their stage, node type, and edge type counts.
  - The CEGRM starter template now uses an available color for its Narrative Pedigree condition. Protocol colors are constrained to typed node, edge, ordinal, or categorical palette references; Narrative Pedigree and Geospatial resolve those references through the active theme. A protocol created from the previous release's CEGRM template will report a validation error on its condition color — open the stage editor and select one of the available colors to fix it. A downloaded protocol file with this problem must be corrected before it can be imported again. Neutral dialog actions remain distinct from white dialog surfaces.

- e9a6522: Synthetic interview attribute setters now accept only defined `VariableValue` values, and generated networks no longer fill unanswered attributes with null placeholders.

  This is a breaking API change. Use `unsetNodeAttribute` or `unsetEdgeAttribute` when a generated entity should keep an attribute absent.

### Minor Changes

- 23d0fab: Generated networks now draw realistic full names ("First Last") for name variables, falling back to a first name only when a declared maximum length has no room for one, and adding a middle name only when a minimum demands it. The set of variables treated as names now mirrors the interview runtime's label resolution — anything whose name contains "name" — so every value a node would actually display exercises label fitting. Seeded output changes as a result: the same seed draws different values than previous releases.

### Patch Changes

- e9a6522: Synthetic protocol and interview utilities now respect interface-owned variables, duplicate form-variable rules, and the stricter Family and Narrative Pedigree reference constraints enforced by protocol validation.
- c37a801: Applications now derive their protocol schema compatibility from the interview runtime they embed, instead of hard-coding a version number, and each application can upgrade stored protocols when a future schema version ships.

  - `@codaco/interview` exports its supported protocol schema version as `COMPATIBLE_PROTOCOL_SCHEMA_VERSION` (from `@codaco/interview/protocol-schema-version`). Fresco and Interviewer read it for import limits, stored-data migration, and interview payloads; Architect derives its own compatibility from `@codaco/protocol-validation` directly.
  - Interviewer checks stored protocols at launch. A protocol saved under an older schema version is migrated, re-identified under its new content hash, and its interview sessions and media follow it in a single transaction, with a notification when this happens. A protocol that cannot be migrated is left untouched, with a message directing you to repair it in Architect.
  - Architect upgrades a library protocol automatically when you open it, with a notification, leaving the protocol untouched if the upgrade cannot complete. Protocols made with a newer version of Architect are refused with an explanation instead of opening incorrectly.
  - Fresco's deployment migration targets the runtime's supported version rather than a fixed number, and an interview can no longer start from a protocol stored under a version the runtime does not support — it reports the mismatch instead.

  Nothing changes for existing data today — every stored protocol is already at the current schema version. This machinery exists so a future schema version change cannot orphan interview sessions or mislabel stored protocols.

- Updated dependencies ([c599dac](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c599dacf78b18efb7d0c5c5fad4d38644a57e775), [e9a6522](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e9a652266ef9ddfa7fc42de1c8123bd7011c52a1), [fdb3b56](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdb3b56440f6cad89a44718d24ff725be3bb5e15))
  - @codaco/protocol-validation@13.0.0
  - @codaco/shared-consts@6.0.0
  - @codaco/network-query@1.2.4

## 3.2.1

### Patch Changes

- fec9536: Add a Colored Eco-Genetic Relationship Map (CEGRM) template for families living with an inherited condition. It combines a family pedigree with the participant's wider social network, records relationship closeness and contact frequency alongside exchanges of information, practical help, emotional and spiritual support, and closes on a visual map and an inheritance view.

  Treat the Family Pedigree node label as a validated codebook field, apply its rules to every family-member name entry point, and expose those rules beside the label-variable selector in Architect. Keep the iconically rendered ego node outside label and additional family-member form collection, including in synthetic previews. Reduce the default synthetic Sociogram edge density so preview networks remain legible as their node count grows.

  Keep optional unique fields empty without false duplicate errors, scope comparison rules to the active field namespace, and prevent dormant or duplicate pedigree name controls from affecting validation.

- Updated dependencies [fec9536]
  - @codaco/protocol-validation@12.1.1

## 3.2.0

### Minor Changes

- 3c8fe35: Generate realistic, source-backed family pedigrees with reproductive scenarios and multi-generational disease lineages, while respecting each stage's collected variables, keeping pedigree membership isolated from other interview stages, correctly rendering shared and multiple unions, widening partnership response columns, and warning participants before discarding onboarding progress.

  Improve pedigree editing and parentage capture by confirming destructive deletions, preserving biological-sex values, allowing current/ex-partner status changes, and recording reproductive roles independently from sex recorded at birth.

### Patch Changes

- Updated dependencies [3c8fe35]
  - @codaco/shared-consts@5.6.1

## 3.1.1

### Patch Changes

- d985cd3: Expose the shared default seed used by `SyntheticInterview` so deterministic fixtures can use the same value explicitly.

## 3.1.0

### Minor Changes

- 59625a8: The defaults a date field falls back on, when a protocol declares no bounds of its own, now live in one place.

  `@codaco/shared-consts` exports `DATE_PICKER_DEFAULT_MIN`,
  `DATE_PICKER_EARLIEST_DATE`, `DATE_PICKER_LATEST_DATE`,
  `RELATIVE_DATE_PICKER_DEFAULT_BEFORE`, and
  `RELATIVE_DATE_PICKER_DEFAULT_AFTER`. `@codaco/fresco-ui` renders its date
  fields from them, `@codaco/interview` derives the bounds a submitted date is
  validated against from them, `@codaco/protocol-validation` models those bounds
  when detecting contradictions, and `@codaco/protocol-utilities` generates
  synthetic dates to fit them. Each package previously kept some local copies and
  tested only those copies, so widening or narrowing a bound in one place could
  leave another package predicting a window that no longer existed. No default
  or limit has changed value, and generated data is unchanged.

  `@codaco/protocol-utilities` additionally exports `todayYmd`, the clock read behind `GenerationConfig.today`'s default.

- 7cffcc9: Synthetic interview data now respects the validation rules configured on your variables.

  Previously, generated networks ignored the rules a protocol author sets in Architect, so previewing a protocol or bulk-generating interviews could produce data a participant could never have entered — names shorter than a required minimum length, numbers outside their permitted range, dates outside a date picker's window, duplicate values on a variable marked unique, or a "start date" later than the "end date" it is required to precede. Generated values now satisfy required, minimum/maximum length, minimum/maximum value, minimum/maximum selected, unique, same as, different from, and the greater/less than (or equal to) cross-variable comparisons, as well as the bounds a date picker or relative date picker imposes.

  Where rules refer to one another, generation follows that order, so a variable compared against another is filled in after the variable it depends on.

  If a protocol's rules cannot all be satisfied at once — for example a minimum length greater than its maximum length, a permitted range with no values in it, or a variable required to be both unique and drawn from fewer options than there are entities to fill — generation is now refused with a `SyntheticDataConstraintError` that names the variable and describes the conflict, instead of silently producing data that could never be collected. `SyntheticDataConstraintError` and the `ConstraintConflict` type it carries are exported from `@codaco/protocol-utilities`.

  When skip logic and filtering are respected, controls on stages proven unreachable no longer create synthetic-data rendering conflicts with reachable Network Composer stages.

  Read-only stage references no longer make validation rules apply to values written only by binning stages. Writers on stages proven unreachable by skip logic are likewise ignored consistently by both the feasibility check and the synthetic draw.

  Manually seeded nodes and edges keep omitted Boolean attributes at the neutral
  `false` value regardless of how the control's options are ordered.

  When multiple reachable Network Composer stages render one date variable at the
  same resolution, generation now uses the intersection of their accepted
  windows. It refuses only controls at incompatible resolutions or controls whose
  windows do not overlap. When an ordinary form also renders that variable,
  generation includes its codebook control in the same intersection.

  Categorical Bin "other" inputs must now target a text variable, matching the
  text field the interview renders. Importing a version 7 protocol removes an
  incompatible non-text "other" configuration instead of preserving a control
  that cannot record the target variable's value.

  `@codaco/fresco-ui` adds a `./form/validation/helpers` export subpath so consumers can build the same validator stack the interview uses. `@codaco/interview` now fails loudly, naming the variable, when a protocol carries a validation rule of the wrong type, rather than passing it to a validator that would report a generic error.

- 3548c35: `SyntheticInterview.getNetwork()` now answers the ego's variables instead of leaving them blank.

  The ego previously came back with no attributes at all, whatever its codebook declared. An ego form built from synthetic data therefore rendered empty every time, a required ego variable arrived unanswered, and rules written between ego variables — same as, different from, and the greater/less than (or equal to) comparisons — were ignored entirely.

  Ego attributes are now drawn through the same solver the nodes and edges already used, so they satisfy the rules its codebook declares and a protocol whose ego rules cannot all be met at once is refused with the same `SyntheticDataConstraintError`. Ego is drawn after the nodes and edges, so adding an ego variable to an existing fixture does not disturb the values its nodes and edges were already given.

### Patch Changes

- 1a3fe60: Improve node entry and display across interview interfaces. Synthetic `name`
  variables now use realistic personal names whenever their validation rules
  allow it, long labels wrap and truncate without distorting node shapes, and
  Network Composer quick add retains focus after submitting a node. Shared modal,
  form-field, and theme refinements support the updated Architect editing
  experience.
- efc3a92: A relative date question anchored near either end of the calendar no longer refuses every date it offers.

  A relative date question works out the dates it accepts by counting days forward and back from an anchor. With an anchor late in the calendar that count could pass the year 9999 — an anchor of 9999-12-31 accepting one day after it worked out a latest date of 10000-01-01 — and with an early anchor it could pass year zero, working out 0000-07-05 or, further back, something that was not a date at all. Neither is a date the software recognises, so the check on what a participant entered stopped comparing dates and compared plain text instead, where a five-digit year sorts before every four-digit one. Every date the question could offer was then rejected as too late, including the one the participant had just chosen. Both ends of the window now stop at the first and last dates a date field can hold.

  `@codaco/shared-consts` exports `dateWithinPickerRange`, `DATE_PICKER_EARLIEST_DATE` and `DATE_PICKER_LATEST_DATE`. The field in `@codaco/fresco-ui`, the submission checks in `@codaco/interview` and the synthetic dates drawn by `@codaco/protocol-utilities` all work the window out from that one function, so the three cannot disagree about it. Questions anchored anywhere else are unaffected, and generated data for them is unchanged.

- 5d91508: Synthetic networks no longer contain duplicate edges of one type between one
  pair. `generateNetwork` now looks a pair up before drawing an edge for it and
  reuses the one already there, the way the interview does — so two prompts, two
  censuses, or a census and a sociogram all asking about the same people leave a
  single edge behind rather than one apiece. A reused pair is recorded as an
  answered "yes" rather than as a negative response, and a tie strength census
  writes its ordinal value onto the existing edge instead of adding another.
  Family pedigree edges keep their own rule: several edges of one type between one
  pair are meaningful there, so a pedigree still draws each parent-child link
  without looking for an existing one.

  Because fewer edges are drawn, the feasibility check for `unique` edge variables
  now counts one set of pairs per subject node type instead of one per prompt, so
  protocols it previously refused for needing more distinct values than the draw
  actually spends are accepted. Seeded output for any protocol whose stages share
  an edge type changes.

- 63cd3ca: Synthetic family pedigree edges now record a relationship. Every parent-child
  edge `generateNetwork` builds carries the relationship type and active flag its
  stage's `edgeConfig` names — `biological` and `true`, which is what the
  interview writes on every parent-child edge it commits and what every reader
  already assumes when the values are missing. Previously those edges were created
  with no attributes at all, so anything reading synthetic pedigree data saw a
  relationship the protocol had no value for.

  The two gamete-side variables (`isGestationalCarrier`, `gameteRole`) stay
  unwritten: they record which parent supplied which gamete and who carried the
  pregnancy, and a pedigree without those features carries no such value in a real
  interview either.

  The values are written rather than drawn, so a seeded run produces the same
  people, the same parentage and the same values as before — the new attributes
  are all that is added. Feasibility counts them like any other written value, so
  a `unique` rule on one of those two variables is now measured against the edges
  that really hold it.

- Updated dependencies [b777dc1]
- Updated dependencies [59625a8]
- Updated dependencies [b777dc1]
- Updated dependencies [8b660f5]
- Updated dependencies [efc3a92]
- Updated dependencies [7cffcc9]
  - @codaco/protocol-validation@12.1.0
  - @codaco/shared-consts@5.6.0

## 3.0.1

### Patch Changes

- Updated dependencies [9c25292]
- Updated dependencies [c8c4614]
  - @codaco/protocol-validation@12.0.0
  - @codaco/network-query@1.2.3

## 3.0.0

### Major Changes

- c2a8700: `generateNetwork` now takes a single parameter object — call
  `generateNetwork({ codebook, stages, ...options })` instead of passing the
  codebook and stages as positional arguments. This is a breaking change.

  It can also build name generator stages from real roster data. Pass parsed
  roster nodes via the new `externalData` option, keyed by stage id, and roster
  and roster-panel stages draw their people from those rows — preserving each
  row's primary key and attributes — instead of inventing people from the
  codebook. Draws are without replacement across prompts and stages, mirroring the
  runtime's global exclusion of rows already in the network. A stage with no entry
  still falls back to codebook-generated people. A roster that loads but contains
  no rows — or whose panel filters out every row — now generates an empty roster
  stage instead of inventing people, matching a live interview that would offer
  nobody to add; only a missing or unreadable roster falls back to fabrication. A new `config` option exposes the
  generation-tuning defaults (the roster-versus-fabricate ratio, node counts, edge
  probabilities, and so on) so callers can override them. FamilyPedigree stages
  now mark exactly one generated node as ego, matching the runtime convention,
  instead of randomising the ego flag across every node.

  `@codaco/interview` now exposes its roster-parsing pipeline from the `./contract`
  entry: `collectRosterExternalData` gathers a protocol's roster nodes keyed by
  stage, and `parseExternalNetworkAsset` and `filterExternalPanelNodes` parse and
  filter individual roster assets. This is the exact code the interview runtime
  uses, so a host reads roster assets identically to a live interview.

  `@codaco/protocol-validation` now exports a `StructuralCodebook` type for
  consumers that assemble or receive a codebook before schema validation.

  Roster rows parsed by `@codaco/interview` are now identified as
  `subjectType_contentHash` instead of a bare content hash. A roster file that
  backs more than one node type (say, a shared address book used by both a
  person stage and a place stage) previously produced the same primary key for
  matching rows under each type, an invariant violation once both ended up in
  the same network. This is a breaking change: sessions saved by earlier
  versions will not re-associate their roster people after upgrading.

### Patch Changes

- Updated dependencies [47dda6b]
- Updated dependencies [c2a8700]
  - @codaco/protocol-validation@11.12.0

## 2.2.2

### Patch Changes

- 98a31e7: Widen the internal `@codaco/*` dependency ranges from exact pins to caret ranges. When you install several Network Canvas packages together, npm and pnpm can now resolve a single shared version of each common dependency instead of being forced to keep multiple exact-pinned copies side by side.
- Updated dependencies [c7e767c]
- Updated dependencies [98a31e7]
  - @codaco/protocol-validation@11.11.0
  - @codaco/network-query@1.2.2

## 2.2.1

### Patch Changes

- 34d2bfd: Align schema 8 with the fields Architect has always required, so a protocol
  that validates is a protocol that renders correctly:

  - Information stages require a `title` (the page heading).
  - Name Generator forms require a `title` (the add-a-person dialog heading).
  - Sociogram and NetworkComposer stages require a `background`, which must be
    exactly one of an image or a concentric-circles count (zero or more; 0
    renders no rings). Narrative stages require a concentric-circles `background`
    (it has no image variant).
  - OrdinalBin prompts require a palette `color`.
  - CategoricalBin prompts with an "other" option require both the bin label and
    the follow-up prompt; a lone empty-string `otherVariable`, or an "other"
    label/prompt set to an empty string without one, is now rejected too.
  - A Sociogram prompt with highlighting enabled must name the variable to
    toggle, and an `edges` object must set `create` and/or `display`.
  - A codebook variable referenced by a form field must define a `component`
    (input control) — previously a missing one crashed the interview when the
    form rendered.
  - Free-text fields the editor already requires are now required (non-empty) in
    the schema too: a prompt's `text`, a form field's `prompt`, an introduction
    panel's `title`/`text`, an Information item's `content`, a Narrative preset's
    `label`, a side panel's `title`, a FamilyPedigree `censusPrompt`, an
    Anonymisation `explanationText`, a NarrativePedigree disease's `label`/`color`,
    and a NameGeneratorRoster `dataSource` and `searchOptions.matchProperties`.

  The conditional rules are also encoded in the inferred TypeScript types: the
  background is a two-variant union (image or circles), and checking a Sociogram
  prompt's `highlight.allowHighlighting` or a CategoricalBin prompt's
  `otherVariable` narrows the dependent fields to present, so consumers need no
  runtime fallbacks or non-null assertions.

  Protocols migrating from schema 7 are backfilled with the value the interview
  already displayed (stage label or "Information", "Add {node type}", 4 rings,
  the first palette color, "Other"/"Please specify"); empty required text is
  backfilled from a natural source where one exists (a form field's prompt from
  its variable name, a panel title from the stage label) or a plain default
  otherwise, so migrated interviews look identical. Synthetic interviews seed the
  default background for canvas stages.

- Updated dependencies [34d2bfd]
  - @codaco/protocol-validation@11.10.0
  - @codaco/network-query@1.2.1

## 2.2.0

### Minor Changes

- b467615: Add forward skip destinations to schema 8, shared skip evaluation, synthetic
  network generation, and the interview runtime. Hidden stages can now continue
  at a later stage or route to the interview finish screen, with live route
  recalculation, safe Back navigation, and confirmed one-screen overrides for
  unavailable stages.

  Also keep shared Select fields correctly labelled and contained when option
  labels are long. The bundled sample protocol now ends the interview when a
  participant declines consent.

### Patch Changes

- 486f928: Extend the `SyntheticInterview` builder for the interview e2e configuration
  matrix: stage inputs now accept `interviewScript`, `skipLogic`, `filter`, and
  `validation`; prompt inputs accept `additionalAttributes` and `sortOrder`; and
  variable inputs accept `encrypted` and `parameters`. Consolidate stage
  assembly so the builder emits schema-valid output directly — form fields no
  longer carry a stray `component` (the codebook variable supplies it), EgoForm
  joins AlterForm/AlterEdgeForm in stripping the form `title`, and FamilyPedigree
  no longer emits a top-level `subject`. `quickAdd` defaults now resolve to the
  seeded name variable's id rather than its display name.
- c36f3a5: Support the skipLogic `destination` field (targeted skip-to-stage / skip-to-finish) on `SkipLogicInput`, so synthetic protocols built with `SyntheticInterview` can exercise targeted skip routing.
- Updated dependencies [367e702]
- Updated dependencies [e6c58c2]
- Updated dependencies [c16a1d9]
- Updated dependencies [803e4e7]
- Updated dependencies [179952e]
- Updated dependencies [b467615]
  - @codaco/protocol-validation@11.9.0
  - @codaco/shared-consts@5.5.0
  - @codaco/network-query@1.2.0

## 2.1.1

### Patch Changes

- 272c1b2: Harden protocol validation and synthetic-network generation.

  `@codaco/protocol-validation`: asset `source` is now constrained to a safe
  filename (no path separators or `..`), so a malformed protocol can no longer
  carry a path-traversal entry name into an exported archive. `NameGeneratorRoster`
  now reuses the shared name-generator node-count bounds (`minNodes`/`maxNodes`
  lower bounds and the `maxNodes >= minNodes` check) instead of accepting
  unbounded values. Codebook variables gain an optional `readOnly` flag for
  system-managed variables, and a protocol-level check validates that Family
  Pedigree's locked value sets keep their canonical options. A new
  `extractProtocolFromZip` export lets a caller that has already parsed a
  `.netcanvas` archive extract from it without re-parsing.

  `@codaco/protocol-utilities`: `generateNetwork` clamps the requested node range
  so an inflated `minNodes` with no `maxNodes` can no longer produce an inverted
  range (previously this threw and left synthetic preview loading forever).

- Updated dependencies [272c1b2]
  - @codaco/protocol-validation@11.8.1
  - @codaco/network-query@1.1.2

## 2.1.0

### Minor Changes

- 37006d0: Refine the Architect stage editors for the Family Pedigree and Narrative Pedigree interfaces.

  **Family Pedigree editor**

  - The fixed-framing selector is now a styled select, and the framing section explains what the gamete-based and gendered framings mean in neutral, non-normative terms.
  - Boundary options no longer use "family tree" (always "family pedigree"), explain what off/recommended/required do, and rename "Require Children Contributors" to "Require Co-Parents' Families". Both boundary fields are now required in the editor so a missing value surfaces as a named issue rather than a raw schema error.
  - Fixed a bug where changing the node type cleared the stage-level `framing`, `boundaries`, and `introScreen`, producing a schema error on finish. A seam test now guards the preserve-list against the schema's required fields.
  - The intro screen is now built on the Information content-item model — reorderable text and asset sections instead of a single title/text/video block. The `introScreen` schema field changes from `{ title?, text, videoAssetId? }` to `{ items }`, and the Information item renderer is extracted to a shared `ContentItem` component reused by the pedigree intro step. The intro-screen title field is removed.
  - Node and edge configuration panels split their columns evenly (50% variable column), give variable pills a white background, and edge-type items render on a darker surface to stand out from the panel. Edge configuration explains why the interface needs an edge type, and the gamete-role variable now uses predefined read-only egg/sperm options (shared via `GAMETE_ROLE_OPTIONS` in `@codaco/shared-consts`) in the same way as relationship type.
  - Nomination prompts show an empty-state message when no prompts exist yet.

  **Narrative Pedigree editor**

  - Corrected the new-stage dialog tags: Narrative Pedigree (read-only) is tagged Display Data only; Family Pedigree gains Capture Edge Attributes.
  - The At-Risk Statuses explanation moves from the section side column into the main column and is formatted with subheadings and lists.

- fd2a7e2: Family Pedigree redesign (three features):
  - **Configurable FamilyPedigree framing** — swappable parent terminology (gamete-based "Egg/Sperm Parent" vs gendered "Mother/Father"), either researcher-fixed or participant-chosen; an optional video+text intro step; and two author-set boundary rules (require grandparents; require children's genetic contributors). Persists `gameteRole` as a network edge variable and captures biological sex for non-parent people.
  - **Interface fixes** — "Add sibling" is now always discoverable (rendered disabled with an inline hint when it cannot apply, keeping the shared-parent rule), plus first-cousin representation/creation demonstration stories.
  - **Narrative Pedigree** — a new read-only interface that renders a captured pedigree, computes faithful Mendelian carrier/at-risk status per disease (autosomal dominant/recessive, X-linked recessive/dominant, Y-linked, mitochondrial, multifactorial), highlights a focal node's affected genetic lineage under participant-switchable presets, renders status as edge stickers or classic pedigree notation, and exports a PNG snapshot.

### Patch Changes

- a171f96: Unify the Sociogram and Narrative stage behaviours into a single shared schema, and flatten the `automaticLayout` behaviour to a plain boolean (was `{ enabled }`). The Narrative interface gains a configurable `automaticLayout` behaviour (a force-directed layout that positions nodes). It is only active when explicitly enabled, so existing protocols keep their hand-authored static layouts; new Narrative stages created in Architect enable it by default. The v7→v8 migration flattens any existing Sociogram `automaticLayout` value.
- 0f577dd: Add the **Network Composer** stage type — a free-form, single-screen, promptless
  canvas for building a whole personal network in one place (create nodes, draw
  multiple edge types, capture node and edge attributes, group nodes into convex
  hulls, reposition, and delete, with undo/redo and lasso selection).

  - `@codaco/protocol-validation`: a new additive schema-8 `NetworkComposer` stage
    (no version bump, no migration) with cross-reference validation of its
    `quickAdd` / `layoutVariable` / `nodeForm` / per-edge-type form references, and
    a `superRefine` check rejecting duplicate edge subject types (edge types and
    node attributes are both optional). Automatic layout uses the shared flat
    `behaviours.automaticLayout` boolean (as the Sociogram and Narrative do); for
    NetworkComposer it is only the starting default. An optional
    `convexHullVariable` names a single categorical node variable whose values are
    drawn as convex-hull groups.
  - `@codaco/interview`: the `NetworkComposer` runtime interface, reusing the shared
    canvas, edge layer, and force-directed auto-layout engine. Nodes are added by
    name from a field in the tool palette and laid out on a grid; in edge mode the
    first node tapped enters a linking state and the edge tool adopts that edge
    type's colour. Selecting a node or edge opens a resizable, backdrop-less
    right-hand drawer that leaves the canvas interactive; it edits the entity's
    attribute form (saving valid edits automatically, with no Save button) or shows
    an empty state when there is nothing to edit. When a `convexHullVariable` is
    configured its hulls are always drawn (reusing the Narrative hull layer), and
    group membership feeds the layout's group-cohesion force so same-group nodes
    cluster under automatic layout. Nodes are grouped with the Groups tool (pick a
    group in its popover, tap nodes to toggle membership) or by lasso-selecting in
    select mode and choosing which group to add the selection to. Automatic layout
    is an interview-time toggle whose live value is persisted in stage metadata, so
    the participant's choice sticks across navigation; Architect only sets its
    default.
  - `@codaco/shared-consts`: a `NetworkComposer` stage-metadata shape storing the
    participant's automatic-layout choice.
  - `@codaco/fresco-ui`: the `SegmentedToolbar` gains a `menu` segment (a button
    that opens a single-select menu) and a `popover` segment (a pressed-able button
    that anchors arbitrary popover content), and a vertical toolbar now opens its
    tooltips, menus, and popovers to the right (into the canvas); `Popover` accepts
    a `side` prop.
  - `@codaco/interview`: the NetworkComposer tool palette is built from the shared
    `SegmentedToolbar` — a Select tool, an Add-node button whose popover holds the
    name field, an edge tool that opens a menu of edge types, an automatic-layout
    toggle, and undo/redo.

- 9e603c5: Source `StageType` from `@codaco/protocol-validation` (the schema's canonical,
  `z.infer`-derived union) instead of a hand-maintained copy, which had already
  drifted from the schema. The duplicated union — previously re-exported
  incidentally via the package barrel — is removed; import `StageType` from
  `@codaco/protocol-validation` instead.
- Updated dependencies [38aff29]
- Updated dependencies [37006d0]
- Updated dependencies [fd2a7e2]
- Updated dependencies [a171f96]
- Updated dependencies [3218905]
- Updated dependencies [0f577dd]
- Updated dependencies [7970d1f]
- Updated dependencies [c56b75a]
  - @codaco/protocol-validation@11.8.0
  - @codaco/shared-consts@5.4.0
  - @codaco/network-query@1.1.1

## 2.0.0

### Major Changes

- 6420d8b: **Breaking:** `generateNetwork` no longer takes `seed` as a positional argument. It is now part of the options object, so callers no longer need to pass `undefined` to reach the other options:

  ```ts
  // Before
  generateNetwork(codebook, stages, 42, { simulateDropOut: true });
  generateNetwork(codebook, stages, undefined, { simulateDropOut: true });

  // After
  generateNetwork(codebook, stages, { seed: 42, simulateDropOut: true });
  generateNetwork(codebook, stages, { simulateDropOut: true });
  ```

### Minor Changes

- c8978ce: Add an `inProgressStageIndex` option to `generateNetwork` that treats one stage as in progress rather than complete. For interaction-driven stages (OrdinalBin, CategoricalBin, Sociogram) a subset of subject nodes is left without a value for the stage's prompt variables, so previews of those stages still have unplaced nodes to interact with. Architect's preview passes the previewed stage index, leaving all other stages fully populated.

### Patch Changes

- d0ca1be: Fix two NameGeneratorRoster bugs and remove a dead schema field.

  - **Roster cards no longer show a raw UID.** When the name heuristic could not
    resolve a label for an external-roster node (e.g. the asset came from a
    preview interview export whose attribute keys are variable UUIDs absent from
    the running codebook, or the subject has no populated text variable), the
    card title fell back to the node's content-hash `_uid` — an opaque "random
    ID". The new `resolveRosterNodeLabel` falls back to the first usable
    attribute value, then to a stable `Unnamed {subject} {n}` placeholder.
  - **DataCards shrink to fit narrow panels.** `GridLayout`'s
    `repeat(auto-fill, minmax(Npx, 1fr))` forced columns to at least `minItemWidth`
    even in a narrower container, so a single roster card overflowed its panel at
    the default resizable width (observed on iPad), breaking drag-and-drop. The
    column floor is now `min(Npx, 100%)` so a lone column shrinks to fit.
  - **The roster panel can't be resized narrower than a card.** `ResizableFlexPanel`
    gains an optional `minSizePx` (a hard pixel floor for the first panel, enforced
    by the resize hook and a CSS backstop). NameGeneratorRoster sets it to the card
    width plus chrome, so the resize handle stops before a card would overflow.
  - **Removed the unused `cardOptions.displayLabel`.** It was introduced in the v8
    schema but was never read by any application (legacy or current) and cannot be
    set in Architect. Dropped from the schema, the `protocol-utilities` types, and
    the `SyntheticInterview` builder.

- Updated dependencies [dd13556]
- Updated dependencies [dd13556]
- Updated dependencies [8be592d]
- Updated dependencies [545edda]
- Updated dependencies [d0ca1be]
  - @codaco/network-query@1.1.0
  - @codaco/protocol-validation@11.7.0
  - @codaco/shared-consts@5.3.0

## 1.0.0

### Minor Changes

- Extract the synthetic network generator and `SyntheticInterview` builder into a new workspace package, `@codaco/protocol-utilities`.

  **Breaking for `@codaco/interview`:** `generateNetwork`, `GenerateNetworkOptions`, `GenerateNetworkResult`, and `StageMetadataSchema` are no longer exported from `@codaco/interview`. Import `generateNetwork` and friends from `@codaco/protocol-utilities`; import `StageMetadataSchema` (and the related `DyadCensusMetadataItem` / `StageMetadata` types) from `@codaco/shared-consts`.

  ```diff
  - import { generateNetwork, StageMetadataSchema } from '@codaco/interview';
  + import { generateNetwork } from '@codaco/protocol-utilities';
  + import { StageMetadataSchema } from '@codaco/shared-consts';
  ```

  The new `@codaco/protocol-utilities` also publicly exports `SyntheticInterview` (previously internal to `@codaco/interview`), along with the `ComponentType` and `VariableOption` types used by its public methods.

  `@codaco/shared-consts` gains the session-stage-metadata schemas (`StageMetadataSchema`, `DyadCensusMetadataItem`, `StageMetadata`) as the cross-package contract between synthetic-generation output and the interview engine's session state.

  `@codaco/interview`'s runtime entry point and other public exports are untouched. The interview engine no longer carries the synthetic-data code in its published bundle.

## 1.0.0-alpha.0

### Minor Changes

- Initial alpha release. Provides two exports extracted from `@codaco/interview`:
  - `generateNetwork(codebook, stages, seed?, options?)` — pure function that produces an `NcNetwork` (plus per-stage metadata and step state) from a protocol codebook and stages array. Used by `@codaco/architect-web`'s preview host to populate previews and by tests that need a deterministic network shape.
  - `SyntheticInterview` — fluent builder for codebooks, stages, prompts, forms, and full interview payloads. Previously internal to `@codaco/interview`; now public so consumers can construct synthetic interview payloads outside the engine package (e.g., Storybook stories).
- Both share a `@faker-js/faker`-backed value generator for deterministic, seedable value synthesis.
- Peer/runtime dependencies: `@codaco/network-query`, `@codaco/protocol-validation`, `@codaco/shared-consts`, `@faker-js/faker`, `es-toolkit`, `uuid`, `zod`.
