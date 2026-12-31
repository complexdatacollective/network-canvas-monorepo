# @codaco/network-exporters

## 5.0.0

### Major Changes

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

- 839c557: **Breaking:** `begin` in the `Output` service is now an Effect, not a function that returns an Effect. Its type is `Effect.Effect<OutputHandle, OutputError>`.

  - If you implement `Output`, remove the function around the Effect. For example, change `begin: () => Effect.sync(makeHandle)` to `begin: Effect.sync(makeHandle)`. Create the handle inside the Effect, because the pipeline runs `begin` once for each export and each export needs its own handle. `Effect.succeed(makeHandle())` would give every export the same handle.
  - If you call `begin`, write `yield* output.begin`, not `yield* output.begin()`.

  `makeZipOutput` takes the same arguments as before, so a host that uses only `makeZipOutput` to provide `Output` does not need to change.

- 53474c1: An export can record the version of the protocol that each interview used.

  In Fresco, the last column of each ego CSV file is `networkCanvasProtocolVersion`, and the `<graph>` element of each GraphML file has an `nc:protocolVersion` attribute. The files of an interview that uses a schema 8 protocol have neither, and do not change. Every export also contains `protocols.csv`, which lists the protocol, its version, its name and its schema version for each interview. The files that Interviewer exports do not change.

  **Breaking, `@codaco/network-exporters`:**

  - `InterviewExportInput.protocolHash` is replaced by `protocolKey`, a string that the host chooses. `ProtocolRepository.getProtocols` is given these keys, and returns the protocols by key. A host that stores each protocol once can use the hash as the key.
  - `ProtocolNotFoundError.hash` is replaced by `key`.

  `InterviewExportInput` also has an optional `protocolVersion`. An export that is given no version is the same as before.

  `@codaco/shared-consts` exports `protocolVersionProperty` and `ncProtocolVersionProperty`. The name `networkCanvasProtocolVersion` is reserved for ego variables, so `findExportColumnConflicts` refuses it.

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

### Minor Changes

- c512d27: Add Arabic (`ar`), the first right-to-left language, to the shared language
  list and translate every shared catalog into it: the common controls, the
  components, the export and protocol messages, and the protocol upgrade notes.
  An app that lists `ar` among its languages now gets these in Arabic, laid out
  right to left. No app lists it yet.

  The Arabic is Modern Standard Arabic, checked by reverse translation and not
  yet reviewed by a native speaker. Its terminology is recorded in
  `packages/app-i18n/glossary/ar.md`.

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

- 151e511: Exports handle names in any script without losing data, and report what they
  had to change to do so.

  `ExportReturn` has a new `warnings: ExportWarning[]` field. `ExportWarning`,
  from `@codaco/network-exporters/output`, is a union on `kind`:

  - `'xml-illegal-characters'`: a session's answers held characters XML 1.0 can't
    carry, and they were removed from its GraphML files only. Carries
    `sessionId`, `caseId`, `variables` and `caseIdChanged`.
  - `'column-renamed'`: two columns in one file would have shared a name, so the
    later one was written as `renamedTo`. Carries `protocolName`, `format`,
    `entity`, `entityTypeName`, `variable` and `column`.

  `exportWarningKey` and `uniqueExportWarnings` identify and de-duplicate
  warnings. `formatExportWarnings(intl, warnings)`, from
  `@codaco/network-exporters/messages`, groups them into localized
  `ExportWarningGroup`s (`kind`, `title`, `description`, `items`) ready to show.

  What the exports now do:

  - Export file names keep the entity type's name in any script. Only
    `/ \ : * ? " < > |`, control characters and trailing dots and spaces are
    removed, a name Windows reserves (`CON`, `NUL`, ...) is prefixed with `_`,
    and a name is cut to fit 255 bytes. Names that would be equal ignoring case
    and Unicode normalization, or that lost their type name when cut, get the
    type's codebook ID as a `_<typeId>` suffix (an ID longer than 64 bytes is
    replaced by a digest of it, so the name still fits). Before, every character other
    than `[A-Za-z0-9_]` was stripped, so a type named `Close-Friend` now exports
    to `..._Close-Friend.csv` rather than `..._CloseFriend.csv`, and types whose
    names collided wrote over each other.
  - The zip output (`@codaco/network-exporters/layers/ZipOutput`) refuses an
    entry whose name matches an earlier one ignoring case and Unicode
    normalization, and fails the export instead of writing the duplicate.
  - Columns that would share a name in one file, as a CSV header or a GraphML
    `attr.name`, are renamed `_2`, `_3`, ... in codebook order, with a
    `'column-renamed'` warning. Built-in columns keep their names. Before, CSV
    merged them and one variable's values were lost. The protocol editors refuse
    such names in new protocols, so this mostly applies to older ones.
  - GraphML `attr.name` is an XML name token, so a character it can't hold (a
    space, `(`, `/`, ...) is replaced with `_`, and the name as written is kept
    in the key's `<desc>`. This replacement and the CSV apostrophe below are
    `toGraphMLAttrName` and `neutralizeCsvFormula` from `@codaco/shared-consts`,
    which the editors' clash check uses too.
  - Characters XML 1.0 forbids (C0 controls other than tab, line feed and
    carriage return, unpaired surrogates, U+FFFE and U+FFFF) are stripped from
    the finished GraphML document. Removing them from an answer or a case ID
    gives an `'xml-illegal-characters'` warning. Removing them from the
    protocol's own names gives none: schema 9 refuses them there, so only an
    older protocol can still contain them. CSV output keeps the data unchanged.
  - CSV header cells keep the formula-guard apostrophe, since a name can now
    begin with `=`, `+`, `-` or `@`. Headers are compared as written, apostrophe
    included, so a variable named `=total` and one named `'=total` are renamed
    apart rather than sharing a column.
  - Variables, attributes and entity types whose IDs are `Object.prototype` keys
    (`constructor`, `toString`, ...) are looked up as own properties, so their
    values are exported instead of being dropped or read from the prototype.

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
    order: a rule about an attribute names its node type, a rule by a function
    names no node type, and a rule with `contextual: 'nodeType'` and an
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

- 01189fd: Clearer German, Spanish, French, Italian, Dutch, Brazilian Portuguese and
  Chinese wording for the schema 9 text. Every translation added since the last
  release was checked by blind back-translation and adversarial review, and
  fixed where it read differently from the English: participant messages now
  use the polite form throughout in Chinese, the pedigree uses the same words
  for relatives in the editor as in the interview, and several labels no longer
  read two ways.
- Updated dependencies ([0aee4be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0aee4be0be8a8efe379ea249b47b6ca754702d21), [f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [4f17d2b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4f17d2bb8e4210ca03ef07e31114ccbf9684336a), [2c391db](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2c391db98702a99edecba552d5d4d74015ba06a5), [6157b55](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6157b55921001a37d90ed63a6123e7c3085d2ed8), [9fdb4ff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9fdb4ff704487d4178d6ad5470e5440c056ebd55), [dbe200d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dbe200d929c68fa361a292ef043b3511c290c1e2), [15155f3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/15155f30295aadbf41691556a7251685b392ee52), [9f851e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f851e634613886b43064e63d8ef8298658e6ea1), [c512d27](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c512d27443dcb5ce025d2bfa4d5f7364ee8c8483), [a2c78b7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a2c78b76dd606d7c57bcf827776a4594fdcff521), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [22a05bd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/22a05bd3791fb5bf42355ae59959c650b2e63da0), [3d7bcc6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3d7bcc6e0f461d0c8526b5528cd1b32f59277f4c), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [7d8e136](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d8e13644eaf7da31b7c2192c4faad0b7104bc10), [8b35658](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8b35658a427674b37ae8fada8c4f38f6b0689b16), [8884dec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8884dec06e921f61be7ea36b5c1c81384c302d82), [716e3d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/716e3d75854022d1becf9d207eb2b159ead8185a), [dfcee00](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfcee00beb5a93d6e8ef0bea602d266091c6c5d7), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [19be67e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19be67e377272df56f5eac9b4d735b567820bf03), [80decb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/80decb060a59d10ce7fa4f500bfd48cdf9da97f4), [8d6c0af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8d6c0af4148f117a4884ec841e931341c3b310f7), [9c1aeff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9c1aeff40eca424c3ed29d3f98ff6b6b4e1a4c74), [e749c06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e749c06db7d8ee60d34a06d232ebbe33b4a38ba0), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [d37caeb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d37caeb88177c822197e0088d21d1a2270976cbb), [a9b0214](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a9b0214cf383b7e30535bd9d6dfbd3cd4d501d24), [53474c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/53474c15e6db83ecbe936a96f5c84eea4c025a2a), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [43ffe6f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43ffe6f1680658ff475ed51bc924557f282afbd8), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [9a7b577](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a7b577c665d20d9518fc954dfea6e50497dce6c), [e19212d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e19212d927ad92bf8866c1ea5a513628676419cf), [1432069](https://github.com/complexdatacollective/network-canvas-monorepo/commit/14320697db5c21da818bd474ab18737d7b22d36a), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [db8a2af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db8a2afe52bcd4eebf3240b0aab2fee13a33a77a), [dfc350b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfc350b80e0a953c8ddd26507d21a7209d86072f), [b2fbf5b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2fbf5bab16f1ddb2cd633246ae47fd47d9302b9), [2408129](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2408129ceb43de2d91a0365e966cffa462afc6d0), [7fa80c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7fa80c26ae731b2919033c33299eea5f7785695a), [630410b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/630410bedccb59e3ea94d866a3234a98abd3a78c), [1d2b623](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1d2b623e77327a01bd2e1462d288ecab5b82c23d), [ba494e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ba494e679b3f0f39e61a8c040cee6c259a419b5d), [fac582d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fac582d7449e8e0fce536884ea4cc552194eb892), [2d174b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2d174b50a59724c0c5b7d2ac8f742d4a28730afa), [b864df6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b864df670b86c3a94214fa232a1b0ea09f2789b6), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [51d36af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/51d36af4fb6f55ea14eb056b2c49b497bfe009fb), [e31a3c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e31a3c97a48d8c10c6b788957c68a5d4073a7512), [ab9a884](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab9a884c73208b942a19c2e032b079e8b3f6ae98), [f8bf0c3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f8bf0c3baec102c837f3a50e79ea7ad71e7c62ad), [0336cf4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0336cf4696df7e3c6f8bbd4a7416cf87f9a46676), [6cc9d9d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6cc9d9de66924da47480cbf3405ac84cd16cc367), [72b189a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/72b189ae35ec66ae2cafb99ff0fe47686c72ace8), [965a657](https://github.com/complexdatacollective/network-canvas-monorepo/commit/965a657ed8aca7d06419bbccf3b3923ab438217c), [649f178](https://github.com/complexdatacollective/network-canvas-monorepo/commit/649f178d9c6b7841b87655207618d1863109d43c), [606ab75](https://github.com/complexdatacollective/network-canvas-monorepo/commit/606ab7562b2b908d9a81a13982ecd32a7b9ef2bc), [a5fc9b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a5fc9b5dd216468549cbf69c64d0a68ddb17c769), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [43acfe0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43acfe075af1876a75051b288b72fc728a2ee0c4), [08d76d8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08d76d8da691c536eecbb252b7f1960a79321216), [7bc3d43](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7bc3d437143887b29bdafe5d880fa4a251416621), [e206c13](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e206c13f4b58b33807f220f5c913d95578152a2c), [f1a4324](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f1a43241cd9a604a20727e6c6b1c1b808133a7a2), [84540f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/84540f7f456a677a905585b681fc63a2b2e60a4c), [c68530b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c68530b55e361f0276f08155f7fbef70c3422883), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [40ff4e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/40ff4e93fbd889bddf42d094e2c3a063c5955816), [83dc891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83dc891289d0ea3ea2fc0632216bf1fadb0efc8f), [01189fd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01189fdde1a68bb8d6e53bf1e855917c39a06b21), [21c0963](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21c09634e067532645eb813ffaa247cfb117c259), [069c9d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/069c9d0dad52cd17743bbb7e0ac748a9bc113c0b), [ca27268](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca27268ebb87784f9265423eec9cb1ad03645093), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [949dba2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/949dba2805690e1962dc5373e526e92ebcb4ca85), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [20cd773](https://github.com/complexdatacollective/network-canvas-monorepo/commit/20cd773b0ef51a9a8bcf4896205216e9a6f68727), [087f8fa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/087f8fa5a6fb7abe92e4808fe3959323e9e3cb11), [74763f9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74763f9d56744ce4eb74489832439f40fff2ae8f), [1a32a22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1a32a22236f44a828bfee81615310730a44e0a09), [614ea98](https://github.com/complexdatacollective/network-canvas-monorepo/commit/614ea98e6ef3426e57d6a7b75095d829c9cc3ad9), [5f835c7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5f835c7222e9c469b570ec35f7f73b5404b9dced), [adeffb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/adeffb0b18f3d8bec9d520f539262fc55dd9f314), [7b5c54c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7b5c54cc7bbef574329e8c43b00fed84a1605932), [d343ace](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d343ace793f67d81d9e888ec381ce1a639430fa9), [baf5ad7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/baf5ad7f0008986880bbdace7461b05dbfb40169), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a), [6079888](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6079888937a32353bda1ccba451bc38f8755b19c))
  - @codaco/protocol-validation@16.0.0
  - @codaco/shared-consts@7.0.0
  - @codaco/app-i18n@0.4.0
  - @codaco/network-query@2.0.0

## 4.0.0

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

- 34965ed: CSV and GraphML exports now mark an answer `ENCRYPTED` only when it was
  saved encrypted. Before, the exporters followed the protocol's current
  setting, so an answer saved as plain text could be exported as `ENCRYPTED`.
  An answer saved encrypted could also be exported as unreadable data, if the
  protocol no longer asked for encryption. GraphML node labels follow the same
  rule. A plain-text answer that replaced an encrypted one is exported as
  itself, even where an earlier version left the encrypted answer's details
  saved alongside it.
- 56e16d0: Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, React Aria Components 1.21, Tiptap 3.31.4, Mapbox GL 3.32, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3, PostHog, Prisma 7.10 and Electron 43.7.
- 2659fb1: Support Effect 4.0.0. Effect 4.0.0 reversed the order of the tuple `Effect.partition` returns, so with it installed, export runs reported every formatted session as an error and every failed session as a result. The `effect` peer dependency is now `^4.0.0`.
- Updated dependencies ([c5dc35b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5dc35b889d75c4f21657ce473ef6ec030660e24), [08fd0f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08fd0f7dc2c1a7b757b2caf64ae68aacaaf31572), [ee4ad52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ee4ad52b14e081d25f883d9d170454932749d5ab), [489bf51](https://github.com/complexdatacollective/network-canvas-monorepo/commit/489bf5173aad4d29e79c6a2a29d018223e369031), [bff61d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bff61d58f17fbb7b021e6591da9575ed4c12cc16), [62617a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/62617a9c21d7e6e200adc162417090a522fac1e6), [5b12f3b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b12f3b977d4244c398301541d978d825f53ea13), [216e8c4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/216e8c4e1cc63357f121d65150851536996ef3af), [f32135f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f32135fd036f07157198728377dfdbeb30dff747), [56e16d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/56e16d0de03049200559dbf6bf07671689e4d99b), [3093df5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3093df504bae4a945b77a7441aefd04c6abb4a7f), [e5f6a9a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e5f6a9ac0760f4a67ba353996b43327a5d1b0855))
  - @codaco/protocol-validation@15.0.0
  - @codaco/app-i18n@0.3.0
  - @codaco/shared-consts@6.2.0

## 3.0.0

### Major Changes

- 8d4585b: Effect 4.

  `@codaco/network-exporters` is built against Effect 4 and no longer bundles or
  depends on Effect itself: `effect` is now a **peer dependency**
  (`^4.0.0-rc.115`). Install it alongside the package, or the package will not
  resolve at runtime. Effect 4 has no stable release yet, so ask for the release
  candidate by tag — `npm install effect@rc`. A plain `effect@^4` matches
  nothing, because a caret range with no prerelease component does not match a
  prerelease. The peer is what guarantees one Effect copy, and so one fiber
  runtime, in an application that also uses Effect directly.

  Two pieces of the package's public surface change shape with the major:

  - The three service tags — `InterviewRepository`, `ProtocolRepository` and
    `Output` — are `Context.Service` classes rather than `Context.Tag` classes.
    Providing them is unchanged (`Layer.succeed(Output, impl)` still works); only
    the declaration form differs, which matters if you were extending or
    re-declaring one.
  - `Fiber.RuntimeFiber` collapsed into `Fiber.Fiber` in Effect 4, so the sink
    handle that `makeZipOutput` carries is typed `Fiber.Fiber<OutputResult,
    OutputError>`.

  Error classes are unchanged: they remain `Data.TaggedError`, so nothing in the
  package's public types pulls in Effect Schema.

  Fresco and Interviewer move to Effect 4 with it, and each picks up a fix to a
  drain that Effect 4 made visible:

  - Fresco's batch export flushes its remaining progress events by ending the
    queue and taking what is buffered. Effect 4's `Queue.takeAll` suspends on an
    open empty queue instead of returning nothing, and an empty queue at that
    point is the ordinary case, so the old line would have hung the export's
    response open indefinitely.
  - Interviewer's export runner now ends its event queue and joins the drain
    fiber before finishing, so every progress event has reached the UI callback
    before the export resolves. Previously the last events were delivered only
    because the pipeline happened to yield to the scheduler between them, and
    were dropped when it did not.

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

- 5de44c1: Bump `@xmldom/xmldom` from 0.9.10 to 0.9.12, fixing several denial-of-service
  vulnerabilities in XML parsing and serialization: quadratic-memory namespace
  handling, quadratic-time duplicate-attribute de-duplication, and RAWTEXT
  closing-tag output amplification, among others. `@codaco/network-exporters`
  builds and serializes GraphML exports through this dependency, so npm
  consumers pinned to the previous floor need this patch to pick up the fix.
- Updated dependencies ([026b518](https://github.com/complexdatacollective/network-canvas-monorepo/commit/026b5188636452e20570bb4c15e055c8d6d000e8), [2eafe92](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2eafe92060cd4aa1dbcde5c2b79d00d87bba9159), [e322f90](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e322f9040c9f5f4218ea8d7da1aa286ef4e719e9), [4ea797d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea797d7159622173f7a605cf2ce6cac1884e854), [d7e93c5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7e93c571df1fea1a8fc71d8c9d4f6692e2dbe7c), [55f5549](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55f554975bc6731a7f5bc94dde0a7000b64ce2da), [2bea7ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2bea7eed99b1f0f5056144a1d6ac30855c36513e), [02ead76](https://github.com/complexdatacollective/network-canvas-monorepo/commit/02ead76454267cb9fcc8e2810eb6189e6d3aabc9), [f84eb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f84eb32e7c776a088c412511183baf7e3b635021), [eea0b5a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eea0b5acf7c4b852a57c6b57c5a504a34a7d11c0), [eee19fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eee19fb93d4cb57d3c4d256971da78df15730a88), [b2ca402](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2ca402a852b5527e0455c7ff2949da3be50dccd), [3ae3a94](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ae3a9438da400fc357a0c71721d45cd32f3a7ac), [01aaed2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01aaed2d0bcd7ce203f50952ddd3e4ddeaed143a), [9d9f310](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9d9f310867e490c073374df20689def7be163f47))
  - @codaco/app-i18n@0.2.0
  - @codaco/shared-consts@6.1.0
  - @codaco/protocol-validation@14.0.0

## 2.0.1

### Patch Changes

- Republish the intended 2.0.0 release under an available npm version. The
  `@codaco/network-exporters@2.0.0` version was already occupied by an unrelated
  legacy artifact, so Changesets skipped publishing the current package.

## 2.0.0

### Major Changes

- e9a6522: CSV and GraphML exports continue to declare Codebook variables when every response is unanswered under the new sparse-attribute contract. GraphML keys are now scoped correctly across ego, node, and edge data, including external attributes and colliding identifiers.

### Patch Changes

- Updated dependencies ([c599dac](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c599dacf78b18efb7d0c5c5fad4d38644a57e775), [e9a6522](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e9a652266ef9ddfa7fc42de1c8123bd7011c52a1), [fdb3b56](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdb3b56440f6cad89a44718d24ff725be3bb5e15))
  - @codaco/protocol-validation@13.0.0
  - @codaco/shared-consts@6.0.0

## 1.1.7

### Patch Changes

- 0bf9a05: The export pipeline now tears down the ZIP output sink when it is interrupted
  (releasing any buffered archive data), and yields to the host's event loop
  between stages and every 25 generated or written files so browser hosts can
  render the progress events they are sent.

## 1.1.6

### Patch Changes

- Updated dependencies [9c25292]
- Updated dependencies [c8c4614]
  - @codaco/protocol-validation@12.0.0

## 1.1.5

### Patch Changes

- 98a31e7: Widen the internal `@codaco/*` dependency ranges from exact pins to caret ranges. When you install several Network Canvas packages together, npm and pnpm can now resolve a single shared version of each common dependency instead of being forced to keep multiple exact-pinned copies side by side.
- Updated dependencies [c7e767c]
  - @codaco/protocol-validation@11.11.0

## 1.1.4

### Patch Changes

- Updated dependencies [34d2bfd]
  - @codaco/protocol-validation@11.10.0

## 1.1.3

### Patch Changes

- Updated dependencies [367e702]
- Updated dependencies [e6c58c2]
- Updated dependencies [c16a1d9]
- Updated dependencies [803e4e7]
- Updated dependencies [179952e]
- Updated dependencies [b467615]
  - @codaco/protocol-validation@11.9.0
  - @codaco/shared-consts@5.5.0

## 1.1.2

### Patch Changes

- Updated dependencies [272c1b2]
  - @codaco/protocol-validation@11.8.1

## 1.1.1

### Patch Changes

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

## 1.1.0

### Minor Changes

- 8be592d: Store categorical attribute values consistently as arrays of selected option values.

  Previously the CategoricalBin interface wrote a bare scalar while CheckboxGroup / ToggleButtonGroup wrote arrays, and consumers carried bridging helpers to tolerate both shapes. Categorical attributes are now always arrays (a single selection is a one-element array), and the bridges have been removed:

  - `interview`: `CategoricalBin` writes a single-element array; the node-shape resolver, categorical sorter, and bin matcher read the array contract directly.
  - `network-query`: `EXACTLY` / `NOT` use deep equality and `OPTIONS_*` use array length — the scalar-categorical fallbacks (`categoricalEqual`, scalar `optionsLength`) are gone.
  - `network-exporters`: `isCategoricalOptionSelected` checks array membership only.
  - `shared-consts`: `VariableValue` types categorical as an array of option values.
  - `protocol-validation`: the v7→v8 migration wraps existing scalar categorical filter / skip-logic rule operands (`EXACTLY` / `NOT` / `INCLUDES` / `EXCLUDES`) in a single-element array.
  - `interview` (FamilyPedigree): the `relationshipType` edge variable (a categorical) is now written and read as a single-element array, conforming to the contract so its values export and query correctly.
  - `shared-consts`: adds the canonical `RelationshipType` type and `RELATIONSHIP_TYPE_OPTIONS`, shared between Architect (which locks the categorical edge variable's options) and the FamilyPedigree interface so they cannot drift.

  Collected interview networks holding scalar categorical values must be migrated by the host application (tracked for Fresco).

### Patch Changes

- 24078da: Fix a CSV/formula-injection vulnerability (OWASP) in the CSV exporter. Exported
  cell values include untrusted, participant-entered interview data; a value
  beginning with a spreadsheet formula trigger (`=`, `+`, `-`, `@`, tab, or CR)
  could be evaluated as a formula when the CSV is opened in Excel / Google Sheets /
  LibreOffice (data exfiltration via `HYPERLINK`/`WEBSERVICE`, or command
  execution via DDE). `sanitizeCellValue` now prefixes such string values with a
  single quote so spreadsheets treat them as literal text. This covers all CSV
  output (attributeList, edgeList, egoList, adjacencyMatrix). Existing
  quote-wrapping/escaping and non-string passthrough behavior are preserved.
- Updated dependencies [dd13556]
- Updated dependencies [8be592d]
- Updated dependencies [545edda]
- Updated dependencies [d0ca1be]
  - @codaco/protocol-validation@11.7.0
  - @codaco/shared-consts@5.3.0

## 1.0.3

### Patch Changes

- Dependency bump: `fflate` (→ ^0.8.3).

## 1.0.2

### Patch Changes

- ae81956: Fix `.d.ts` output paths for the multi-entry build. Types were being emitted at `dist/src/<name>.d.ts` while `package.json` declared them at `dist/<name>.d.ts`, breaking type resolution for every subpath export. Configure `vite-plugin-dts` with `entryRoot: "src"` so types land alongside their JS counterparts.

## 1.0.1

### Patch Changes

- 23efeeb: Update @xmldom/xmldom from ^0.9.9 to ^0.9.10 to address the security advisory flagged by pnpm install. No API changes; typecheck, tests, and build all pass cleanly.

## 1.0.0

### Major Changes

- 4335dee: Complete rewrite of `@codaco/network-exporters` as an Effect-TS export pipeline for Network Canvas interview sessions. The previous 0.1.x package was a collection of stand-alone formatters; v1.0.0 ships an end-to-end pipeline (fetch → format → generate → archive → upload → cleanup) that consumers integrate via three injected service Tags.

  ### Public API

  The package now uses **multi-entry-point exports** instead of a single barrel. Each public concern is its own sub-path:

  - `@codaco/network-exporters/pipeline` — `exportPipeline(ids, options, queue)` returning an `Effect.Effect<ExportReturn, ExportError, …>`
  - `@codaco/network-exporters/options` — `ExportOptions`, `ExportOptionsSchema`, `ExportFormat`
  - `@codaco/network-exporters/input` — `InterviewExportInput`, `ProtocolExportInput`, `parseNcNetwork`, plus session shape types
  - `@codaco/network-exporters/output` — `ExportResult`, `ExportSuccess`, `ExportFailure`, `ExportReturn`, `ArchiveResult`
  - `@codaco/network-exporters/events` — `ExportEvent`, stage/progress event shapes, `stageMessages`
  - `@codaco/network-exporters/errors` — tagged error classes, `ExportError` union, `describeExportError`
  - `@codaco/network-exporters/services/{InterviewRepository, FileStorage, FileSystem}` — Context.Tags consumers provide via Layers
  - `@codaco/network-exporters/layers/NodeFileSystem` — built-in `node:fs` implementation of the `FileSystem` Tag

  ### New capabilities
  - **Streaming upload end-to-end.** The archive zip is piped from disk through `FileStorage.upload(stream, fileName)` rather than buffered into a `Buffer`. S3 implementations can use `@aws-sdk/lib-storage`'s `Upload` for multipart streaming with per-part retries.
  - **Configurable concurrency.** Per-file generation runs through `Effect.forEach` with `concurrency` defaulting to `os.cpus().length`; consumers can override via `ExportOptions.concurrency`.
  - **Tagged errors with structured classification.** Every error is a `Data.TaggedError` (namespaced `NetworkExporters/<Name>`). `describeExportError(error, stage?)` derives user-facing messages by inspecting the cause's class/`code` (e.g. `ENOSPC`, `ECONNREFUSED`, OOM patterns) before falling back to a tag-aware default. The `userMessage` field that previously had to be passed at every throw site is gone.
  - **Fatal-vs-partial error model.** Per-file generation failures resolve as `ExportFailure` entries on the returned `ExportReturn`; the pipeline still produces a usable archive of the successful files. Pipeline-fatal errors (database, archive, storage) flow through Effect's failure channel as before.
  - **Progress events.** `exportPipeline` writes `ExportStageEvent`/`ExportProgressEvent` to a consumer-supplied `Queue.Enqueue<ExportEvent>`, supporting SSE-style streaming UIs without coupling the package to any wire format.
  - **Cleanup on all paths.** Temp file deletion is wrapped in `Effect.ensuring` so it runs on success and failure paths alike.
  - **Self-contained input contract.** `InterviewExportInput` is owned by the package; consumers map their database rows (via `parseNcNetwork(unknown)`) at the adapter boundary rather than passing Prisma/ORM types through. Eliminates the previous `as unknown as NcNetwork` cast that propagated through the formatters.

  ### CSV formatters

  The four CSV formatters (`attributeList`, `edgeList`, `egoList`, `adjacencyMatrix`) are rewritten as typed `function*` generators returning row strings. Each is wrapped in a `Readable.from(...)` adapter at the I/O edge, replacing the prior class-based `writeToStream` API. Generators are unit-testable as plain `Iterable<string>` without stream machinery.

  ### Build, dependencies, and tooling
  - Build via `tsgo --noEmit && vite build` with `vite-plugin-dts`; multiple library entry points emit alongside `.d.ts` files.
  - Runtime dependencies (`effect`, `archiver`, `sanitize-filename`, `@xmldom/xmldom`, `ohash`) added to the workspace catalog.
  - Package re-included in monorepo-wide `build`, `test`, `typecheck`, and `knip` runs (the prior 0.1.x package was excluded).
  - Comprehensive README documenting the architecture, public surface, error model, concurrency, progress events, and local development workflow.

  ### Breaking changes

  This is a major version bump and shares no API with 0.1.x. Consumers must:

  1. Replace stand-alone formatter calls with `exportPipeline(...)` + Layer composition.
  2. Provide their own `InterviewRepository` and `FileStorage` Layer implementations (or use the built-in `NodeFileSystem` for the filesystem service).
  3. Update imports to the relevant sub-path (no top-level barrel).

- fe48a62: Runtime-agnostic redesign. Removes Node-only types from the public surface and the core pipeline. Three injected services (`InterviewRepository`, `ProtocolRepository`, `Output`) replace the previous `InterviewRepository` + `FileStorage` + `FileSystem` trio. Streams flow as `AsyncIterable<Uint8Array>`. Bundling is a host concern; the package ships `makeZipOutput` (pure-JS via fflate) for hosts that want today's bundled-zip behaviour.

  Breaking changes:

  - `InterviewExportInput.protocol` is replaced by `InterviewExportInput.protocolHash`. Hosts implement a new `ProtocolRepository` Tag that returns `Record<hash, ProtocolExportInput>` for unique hashes.
  - `FileStorage` and `FileSystem` Tags are replaced by a single stateful `Output` Tag (`begin`/`writeEntry`/`end`). The shipped `NodeFileSystem` layer is removed.
  - `parseNcNetwork` is removed from public exports; hosts call `NcNetworkSchema.parse()` directly.
  - `ExportReturn.zipUrl` / `zipKey` are replaced by `ExportReturn.output: OutputResult` (host-defined).
  - `ExportFailure` is now a tagged union with `kind: "generation" | "protocol-missing" | "session-processing"`.
  - `FileStorageError`, `FileSystemError`, and `ArchiveError` are collapsed into a single `OutputError`.
  - The `archiving` and `uploading` stage event values are replaced by a single `outputting` value.

  Hosts that previously wrapped the package as in the README's `S3Storage` example migrate by replacing the `FileStorage` Layer with `makeZipOutput(s3Sink)`, splitting protocol joins out of `InterviewRepository.getForExport`, and adding a small `ProtocolRepository` Layer that batch-fetches protocols by hash.

### Patch Changes

- Updated dependencies [f1dbd8d]
  - @codaco/protocol-validation@11.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [b8b9fb0]
  - @codaco/protocol-validation@11.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [4f2d778]
  - @codaco/protocol-validation@11.1.1
