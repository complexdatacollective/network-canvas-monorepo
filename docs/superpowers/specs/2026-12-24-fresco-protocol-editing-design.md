# Protocol editing in Fresco: design

Status: approved on 24 December 2026. The approved mockup is variation 3: the navigation of Fresco at the top, and the protocol menu at the side.

Architect behaviour is taken from `fix/architect-schema-9-cleanup` (PR 2801). The work starts from that branch at `b22cdb9717` and takes its updates by merging, so it cannot be merged before that pull request.

## Intent

A researcher can create and edit a protocol inside Fresco, with the capabilities of Architect, without exporting files between two apps and without putting collected data at risk.

## Mental model

1. A protocol has one **draft**, which is where changes are made.
2. **Publishing** the draft creates the next numbered **version**, which becomes **live**: every new interview uses it.
3. An interview stays on the version with which it was started, permanently.
4. One person edits a draft at a time. Everyone else can open it and follow the changes.

An earlier version can be made live again with "Use for new interviews". Version numbers only increase.

### When a draft is shown

A draft that has no changes and uses the current schema is not shown outside the pages of the draft, whatever version it started from. The protocols page, the dashboard, the selector and the Overview of a published version treat the protocol as if it had no draft. Nothing is lost, because "Edit from this version" makes the same draft again. These drafts are always shown: a draft with changes, a draft of a protocol without a published version, and an upgrade from an earlier schema.

- Opening a protocol for editing starts from the live version. An unchanged draft from another version is replaced, unless somebody has it open for editing.
- The Overview of an unchanged draft leads to the live version when nobody is editing the draft, for example after the Back button of the browser is used.
- The data API, the exports and the participant links use published versions only.

### Status vocabulary (one glyph, one label, everywhere)

| State           | Glyph (lucide)                    | Tone                    | Label           |
| --------------- | --------------------------------- | ----------------------- | --------------- |
| Live version    | `radio`                           | success                 | Live            |
| Draft           | `pencil-line`                     | warning, dashed outline | Draft           |
| Earlier version | `history`                         | neutral                 | Earlier version |
| Being edited    | `lock` with the person's initials | info                    | Name is editing |
| Older schema    | `archive`                         | neutral outline         | Schema 8        |

The version chip ("v3") has the accessible name "Version 3". State is never communicated by colour alone. Inside a destructive dialog the chip is neutral, because the dialog's accent overrides `--primary`.

## Approaches considered

**A. Immutable version rows, drafts stored separately (chosen).** Each published version is a `Protocol` row whose content never changes. Interviews, sync, finish, the schema 8 runtime and export keep their single join.
**B. Stable `Protocol` parent with a `ProtocolVersion` child.** Cleaner names, but every design read moves and the upgrade is riskier.
**C. Embed Architect's Redux application, as the REDCap module does.** Fastest route to parity, but two design systems, patched routing, and conflicts that are found only after the fact.

## Data model

- `Protocol` gains nullable `lineageId`, `versionNumber`, `publishedAt`, `publishedById`, `versionNote`, `liveSince`, the protocol's own name and its full asset manifest. `(lineageId, versionNumber)` is unique.
- A lineage's id is the id of its first `Protocol` row, so existing `/onboard/<id>` links stay valid. A null lineage means version 1 of itself. The shared filter is `lineageId = X OR id = X`, and publication fills in the root before it assigns a number.
- Import currently stores the file name as the protocol name, and each resource's internal file name as its name. New rows store the real values. For existing rows, `protocol.json` is read from the original file when the draft is created. When a row has no original file, the researcher is told that resource names could not be recovered.
- `hash` is no longer an identity. Its unique index is dropped and replaced by a partial unique index for schema 8 and earlier, which protects the frozen schema 8 exporter. The duplicate check moves inside the insert transaction, under an advisory lock. This is not a purely additive migration.
- `ProtocolDraft`: one permanent row per lineage, with the sections as JSON, a sequence that only increases, the version on which it is based, and a many-to-many relation to `Asset`.
- `ProtocolDraftEvent`: one row per write with before and after values. `requestId` is unique for each lineage and operation, and the stored result is returned for a repeated request. Rows are deleted after about 30 days.
- `ProtocolEditLease`: user, tab, expiry, fencing number, last activity, pending request.
- `resetDatabase` includes the new tables. User references are set to null when an account is deleted, and the log stores the username.

## Deleting

Only a whole protocol can be deleted, by lineage id. The dialog states the interview count for each version, how many are not exported or in progress, who is editing, and unpublished changes. "Discard draft" is a separate action. Rows are deleted in a transaction and files afterwards, and only when no version or draft uses them.

## Editing a protocol that has interviews

Editing never touches a published version. The publish dialog states how many interviews stay on earlier versions, and lists changes that alter the shape of the data: attributes, types or options removed, or an attribute whose type changed.

## Editing a protocol with an earlier schema version

- Edit opens a dialog that lists what the migration will change, says that participants may notice, and asks for the language in which the protocol is written, because the migration records all wording as English. The draft is created on confirmation. The stored version and its interviews keep running on the schema 8 runtime.
- The migration needs the columns of the data files, so only those files are read, with progress and a retry. Option values that change are shown as old and new.
- A refusal has three forms: content problems with their places, file problems, and other validation issues. Each offers "Download this version" and "Load a corrected file".

## Two people

- The lease is a separate Fresco operation with its own renewal, request and hand-over. It covers the whole draft, renews while the tab is open and expires 2 minutes after the last contact. `AcquireLock` checks the lease and `ReleaseLock` never ends it. Every write checks it, including creation, deletion and refactoring.
- Followers see saved changes, who is editing and which stage is open. They can preview. Controls that add or change content are disabled, with the reason.
- A follower can ask to edit. The editor hands over or keeps editing. After 10 minutes without input, or when the editor has left, the follower can start at once. The same user in a second tab is offered "Edit here instead". An open stage is remounted when a follower receives the lease.

## Undo

There are two histories, as in Architect.

- **Protocol**: saved changes, buttons only, and it moves to the page that shows the result. It comes from the event log, so it survives a reload. It covers only the current lease: a new editor cannot undo the previous person's work.
- **Stage**: unsaved changes in the open stage, in the browser only, with keyboard shortcuts. While a stage is open the same buttons act on this history.

## Publishing

- Requires the lease and the sequence that was reviewed. If the draft changed during the review, the dialog says so. The operation is idempotent. It is not available while a stage editor is open.
- Runs full validation on the server. Problems that block publication are separated from advice, and each opens the place where it is fixed. A missing resource file blocks publication.
- "No changes to publish" compares whole documents and resource contents, because the hash ignores the name, description, resource manifest and experiments.
- Warns when the draft is based on a version older than the live one.
- A problem names the stage or the part of the protocol, and the prompt or section in it. The sentence comes from `describeProtocolProblems` in `protocol-builder`, which also describes the problems of an import. The messages of the schema validator are not shown, except those that were written for researchers.
- After a publication, the new live version opens on its Overview.

## Import and download

- "Already here" is shown only when the whole document and its files match. When a file resembles an existing protocol, Fresco asks whether to load it as the next version or create a separate protocol.
- A file that is valid only as a draft, or that has missing resource files, becomes an unpublished draft with a list of what is missing.
- Every version can be downloaded. A draft can be downloaded when it passes Architect's own download checks (`downloadRefusal`); otherwise the reasons are listed.
- Loading a file over a changed draft sets the old draft aside as a saved copy. "Duplicate as a new protocol" is available.

## Export, participant links and the data API

- Interviews are matched to protocols by row id, not by hash. `nc:protocolUID` stays the content hash.
- Ego CSV gains `networkCanvasProtocolVersion`, GraphML gains `nc:protocolVersion`, and the archive gains `protocols.csv`, which also covers schema 8 interviews. Options include the `.netcanvas` of each version and leave out test interviews.
- The onboarding route resolves a lineage to its live version. The cookie that limits repeat interviews is stored under the lineage id and matches any version.
- In the data API, `protocolId` is always the lineage id. `protocolVersion` is a new field and filter.

## First run

The choices are to create a protocol, start from a template, explore the sample protocol, or import a file. The sample protocol is not a template: it is offered only while there are no protocols, and the Templates page does not list it. The setup wizard only imports protocol files, as before. The creation dialog asks for the name, the languages and the default language. The sample protocol and the Transnational Networks template contain files, so they are unavailable until file storage is configured, with the reason. The other eight templates need no storage.

## Editor structure

A protocol is a place inside Fresco. Opening one adds a menu for that protocol and changes nothing in the navigation of the app.

- **Fresco navigation** stays in the bar at the top of every signed-in page. It is identical inside and outside a protocol. On narrow screens it opens as a drawer. There is no second bar for a protocol.
- **All protocols**, above the protocol menu, leads back to the list. The name of a protocol in that list opens its Overview, and the edit button opens the Stages of its draft.
- **Protocol menu.** A white panel at the start edge, below the bar, is always expanded. It contains the name of the protocol, a selector for the draft and the published versions, the saved state, and the sections Overview, Stages, Codebook, Resources, Languages, Summary and Details. When a stage is open, the menu lists the stages under Stages. An earlier version opens in the same menu, read only.
- **Codebook** has a bar above the table, with the search, the filter for unused attributes, a menu that moves to a section, and a menu that creates a type. Architect keeps its sidebar.
- **Foot of the menu.** Preview with its settings, and Publish. While a stage is open, Publish is hidden.
- **Issues.** A button with the number of issues appears in the menu only while there are issues. Nothing is shown when there are none. The change is announced in a live region.
- **Undo and Redo** are in a floating toolbar at the bottom start corner. While a stage is open they act on the stage.
- **Cancel and Finished Editing** are in a floating toolbar at the bottom end corner while a stage is open.
- **Stages** is a map that is read from top to bottom. It has no visible heading, only one for screen readers.
- **The stage editor** is a Fresco page: the name of the stage as the heading, white section cards, and the outline with the status of each section at the end edge.
- **Overview** contains Download and the participant links. **Summary** contains Print. **Details** contains the name and description of the protocol and the experimental features switch.
- On narrow screens the protocol menu opens as a drawer.

Two other variations were mocked. In the first, the protocol had a second horizontal bar and the map ran from left to right. In the second, the navigation of Fresco was a purple rail at the start edge.

- Issues lists the problems of the whole protocol and the problems of the open stage on every page.
- Preview starts at the first stage from Stages, and at the open stage with its unsaved changes from the stage editor. It has Architect's three options and blocked reasons, and never creates an interview.
- The stage screen needs parts that `protocol-builder` does not contain: title, outline, documentation link, walkthroughs, toolbar and leave prompts. These move out of Architect. Walkthroughs, templates and the sample need a generated module, because `import.meta.glob` is specific to Vite.
- `ProjectNav.tsx` and `ProjectActions.tsx` stay in Architect, because the REDCap build replaces them by path.

### Button sizes

The rule applies to every screen of Fresco. A dialog is a screen of its own. A popover or a menu is part of the page from which it opens.

- **Medium** buttons are only for the primary actions of a screen: what a person comes to that screen to do. A screen can have several primary actions.
- **Primary color** is for the main primary action, so a screen has at most one button with that color. The other primary actions are medium without it.
- **Small** buttons are for everything else: Cancel, Back, Close, Preview, Compare, Download, Copy link, the actions of a row, filters, toolbars and icon buttons.
- A button that confirms a deletion is medium and has the destructive color.

In dialogs, `ButtonSizeByAction` from `@codaco/fresco-ui/ContainerButtonSize` applies the rule to buttons that have no size of their own. It also draws the shared editors' small buttons, such as "Create new", in the default color instead of the primary color, so that "Finished Editing" or Publish is the only button with that color. Only Fresco uses it, so Architect, Interviewer and the interview are unchanged.

### Stages and branching interviews

A numbered list that can be reordered implies one sequence, so it cannot show the planned interviews with several paths (pull request 1694, epic 1822). The map is therefore designed for those interviews and also draws the protocols of today.

- **Stage cards.** Each stage has the badge from the start screen of Architect: a disc in the exact colour from `stageTypeColorStyle`, the icon from `stageTypeIcon` in the matching contrast colour, and a white ring. Every place that lists stages uses this badge. The screenshot of the interface may be scaled to any size but is never cut off, and has no coloured border. Stages have no numbers. Decision points and groups have their own shapes and never use the colour of a stage type.
- **Actions.** Selecting a stage opens it. Its other actions are in a context menu. Stages move by drag and drop. A plus button appears on a line while the pointer is over it or while it has focus, and a line also has a context menu, for adding a stage. Every action can be reached with the keyboard, including "Move".
- **Canvas.** Panning and zooming reuse the canvas of the family pedigree, which moves to `fresco-ui`. The wheel zooms, as it does in the pedigree. Zoom out, Zoom in and Show whole are at the bottom end corner of the map. The floating toolbars may cover parts of the map. This is expected.
- **One layout input.** The map draws a list of items: stage, decision point and group, each with its links. One function produces that list from the protocol, and nothing else on the page reads `stages` directly. When `stages` becomes `timeline`, that function changes and the map stays.
- **Skip logic** in the current schema is drawn as a decision point before the stage, with two outcomes: skip the stage, and otherwise. The migration in the branching specification makes the same change to the data, so a protocol looks the same after it.
- **Not included:** groups, decision points and their editors, because the current schema cannot store them. The branching schema arrives through its own work.

Other parts of this design that must not assume one sequence:

- Comparing versions matches items by id. It reports an item as moved, and reports a changed link or condition separately.
- The stage list in the menu can indent groups and mark decision points.
- Interview progress is shown as a percentage. No screen shows "stage 4 of 15".
- Version numbers, drafts, interviews and exports refer to a whole protocol version, so branching does not affect them.

An outline view and a reorderable list were mocked and rejected, because both read as one sequence.

## Changes to shared packages

- `protocol-builder`: keep the unsaved draft when the lock is lost and allow it to be restored, become read-only as soon as the lock is lost, and accept a read-only reason other than "somebody is editing this stage".
- Host interface beyond the 16 existing operations: one atomic write across sections (translations, language changes, resource deletion and replacement), protocol undo and redo, and duplicate stage. Each is one event and one undo step.
- Locale operations move to `protocol-builder-core`. The prompt, findings schema and fix contract for own-model review move from the private Worker into a shared package.
- When messages move, existing translations are transferred by script only where the English is identical. The maintainer approved this on 24 December 2026. No new translation is written.

## Transport and files

The contract is served by a Next route handler. Following a draft uses polling with a cursor, which behaves the same on Docker, Netlify and Vercel. `ResourcesStage` carries file bytes, so a Fresco client intercepts it, uploads to storage for each provider, and sends a reference. The server then reads, hashes and inspects the file. Abandoned uploads are cleaned up. Replacing a file creates a new asset and rewrites its references in the same write, so a published version cannot change.

API key values are withheld from section documents where the contract allows it. Fresco has no roles, so every signed-in user could otherwise reach them.

## Release path

The hotfix vendoring mechanism excludes private packages, so this is new release work. The mirror step copies the private packages that the editor needs into `vendor/<name>` as source workspace members. It is proved by a staged `next build` and a Docker build, and a CI job without credentials builds the staged tree before anything is pushed.

## Prove first

Before the editor is built on them: `protocol-builder` under Turbopack and the React Compiler, the RPC route in a Next handler, transactions on Neon, the vendored image build, and Netlify's build memory.

## Not included, with the reason

- Send to Interviewer, Sketch hand-over, install banner, file associations, Architect 8 library: these belong to a browser app without a server.
- Feedback button: the reference branch removes it from Fresco.
- Raw JSON view: a developer aid; the protocol can be downloaded.
- Review by the hosted service: it answers only Architect's own addresses and has a shared budget. "Your own model" is included. The request goes from the browser, so the model's server must accept requests from the Fresco address.
