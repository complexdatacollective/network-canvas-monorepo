# Fresco Protocol Editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A researcher can create, edit, version and publish a protocol inside Fresco with the capabilities of Architect.

**Architecture:** Published versions are immutable `Protocol` rows joined by a lineage id. Drafts, their events and a single edit lease are separate tables. The screens of Architect move into `@codaco/protocol-builder` behind one host interface, which Architect implements over Redux and Fresco implements over an Effect RPC route, with polling.

**Tech Stack:** Next 16, React 19, Prisma 7.10 on Postgres, Effect 4 RPC, `@codaco/fresco-ui`, Base UI, Motion, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-fresco-protocol-editing-design.md`

**Detailed parts.** The exact interfaces, files and test assertions of each task are in these documents. The table of decisions below takes precedence over them.

| Part | Document                                              |
| ---- | ----------------------------------------------------- |
| DS   | `2026-12-24-fresco-protocol-editing/data-server.md`   |
| SP   | `2026-12-24-fresco-protocol-editing/shared-parts.md`  |
| SC   | `2026-12-24-fresco-protocol-editing/screens.md`       |
| PE   | `2026-12-24-fresco-protocol-editing/proof-editor.md`  |
| PR   | `2026-12-24-fresco-protocol-editing/proof-release.md` |

## Global Constraints

- English only. Never write, change or stamp a translation. The only exception is the script of SP section 6, which moves a translation where the English is identical.
- Stored interviews and published versions are never rewritten. A protocol is never upgraded without confirmation.
- No re-exports, no barrel files, no forwarding files, no `any`, no lint or type ignore rules, and no type assertion where a type can be proved.
- `@codaco/*` dependencies use `workspace:^`. Prisma stays on 7.10. Motion stays on its current major version.
- Relative imports inside packages that Node loads carry their `.ts` extension. Package source has no `~/` alias.
- WCAG 2.2 AA. Logical (right-to-left) utilities only. Every action works with the keyboard.
- Stages have no numbers. No screen says "stage 4 of 15". Screenshots are never cut off and have no coloured border.
- The navigation bar of Fresco is identical inside and outside a protocol.
- No "No issues" string. The Issues button is present only while there are issues.
- The visual baselines of Architect, Interviewer and Interview must not change because of a move. A changed picture is a defect.
- The login session's id never leaves the server. An API key value is never in a section, an event, a manifest or a log.
- Read `node_modules/effect/AGENTS.md` completely before writing Effect code.

## Decisions where the parts differ

| Subject                                  | Decision                                                                                                                                                                                                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location of shared screens               | The paths in SP section 4. The `./screens/*` paths in SC section 5 are not used.                                                                                                                                                                                                                      |
| Host interface                           | `ProtocolEditorHost` (SP section 2) is what shared screens receive. `ProtocolEditingClient` (SC section 4) is Fresco's own object. It has `host(source): ProtocolEditorHost`, `lease`, `saves` and `publish`. Its `adapter`, `history` and `timeline` members are dropped, because the host has them. |
| Moving, duplicating a stage              | `host.edit({ type: 'moveStage' })` and `host.edit({ type: 'duplicateStage' })`. One stage at a time.                                                                                                                                                                                                  |
| Order rules                              | `packages/protocol-builder-core/src/stages/stageGuards.ts`. The name `orderGuards` is not used.                                                                                                                                                                                                       |
| `EditorPlace` and `Place`                | `EditorPlace` (SP) everywhere. Fresco adds only `{ page: 'overview' }` in its own `FrescoPlace` union.                                                                                                                                                                                                |
| Lease state                              | The server returns `LeaseState` of DS task 6. `client.ts` turns it into the view type of SC section 4, which is named `LeaseView`.                                                                                                                                                                    |
| Server and browser folders               | Server: `apps/fresco/lib/protocol-draft`. Browser and transport: `apps/fresco/lib/protocol-editing`.                                                                                                                                                                                                  |
| Planning functions of `protocolStore.ts` | They move to `packages/protocol-builder-core/src/planning/*` in task 1.5, so that the test host and Fresco share them.                                                                                                                                                                                |
| API keys in a review fix                 | Sections never contain the value, so `replaceProtocol` cannot erase it. The server ignores any value in the submitted document.                                                                                                                                                                       |
| API keys in a preview                    | The preview window reads files and keys from one route that requires a signed-in user. Nothing else returns a key.                                                                                                                                                                                    |
| Preview of a schema 8 version            | Unavailable, with the reason. Architect cannot preview one either.                                                                                                                                                                                                                                    |
| Tab id                                   | Kept in `sessionStorage`, which a browser copies when a tab is duplicated. On start the page claims its id with the Web Locks API and takes a new id when the claim fails.                                                                                                                            |
| Signed out while editing                 | A message with a sign-in link that opens in a new tab. The page does not navigate, so unsaved work stays.                                                                                                                                                                                             |

## Review Focus

These conditions are not covered by the tests in the parts. Each has a test in the task named.

1. **A laptop sleeps for longer than the lease and wakes with an unsaved stage, after somebody else has edited.** The stage becomes read only, nothing is overwritten, and the text can be restored, copied or discarded. (Task 5.5)
2. **Somebody deletes the protocol while another person is editing it.** The editor sees that the protocol was deleted, can download a copy of the draft that is in the browser, and gets no error page. (Task 5.5)
3. **A tab is duplicated.** The two tabs have different ids, and only one can edit. (Task 3.2)
4. **The answer to a publication is lost.** Publishing again with the same request returns the version that exists. No second version appears. (Task 2.8; the browser part in task 5.4)
5. **A protocol with 200 stages and a codebook of 500 attributes.** The map opens, pans and saves without a pause of more than 200 ms for each action on the development machine. (Task 5.2)

## How the work is run

- Four lanes, each a separate worktree with its own branch, so that commit hooks and type checks of one lane never see the unfinished files of another. A finished task is merged into `claude/fresco-protocol-editing-d21320` before a task that needs it starts.
- Each task follows the same steps. An agent marks each step here when it is done:
  - [ ] Write the tests named for the task, and run them. They must fail for the expected reason.
  - [ ] Implement the interfaces.
  - [ ] Run the tests of the task. They must pass. Break the behaviour once for each negative assertion and see the test fail.
  - [ ] Commit with a conventional commit message without attribution.
- A reviewer who did not write the code reads each lane before its merge.
- Tests: the named files first, then one run for the package. Whole suites and end-to-end runs belong to phase 6.
- `package.json`, the lockfile, `src/locales/*.json`, `knip.json` and `.changeset` have one owner per phase, named in the task.

## Tasks

### Phase 1. Foundations (four lanes at the same time)

| Task                                                                                 | Part                                                                    | Lane      | Needs      |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------- | ---------- |
| 1.1 Core operations and derived functions                                            | SP F1                                                                   | shared    |            |
| 1.2 Host interface and memory host                                                   | SP F2                                                                   | shared    | 1.1        |
| 1.3 Architect's host                                                                 | SP F3                                                                   | shared    | 1.2        |
| 1.4 Package set-up, display parts, `move-messages.mjs` (deleted after use)           | SP F4 (first, before 1.2, owns `package.json` of both builder packages) | shared    | 1.1        |
| 1.5 Editing contract, planning functions, `fixedHostSession`, handler split          | SP F5, PE 1, DS "Needs from other parts"                                | shared    | 1.4        |
| 1.6 Release defects A, B and C                                                       | PR 1 to 3                                                               | release   |            |
| 1.7 Private packages as source members, closure, lockfile guards, Dockerfile, CI job | PR 4 to 8                                                               | release   | 1.6        |
| 1.8 Canvas in `fresco-ui`                                                            | SC 1.1                                                                  | interface |            |
| 1.9 Context menu and dragging                                                        | SC 1.2                                                                  | interface |            |
| 1.10 `StageBadge`, `PageHeader`, `RouteFocus`, `sync-exports`                        | SC 1.3                                                                  | interface | 1.8, 1.9   |
| 1.11 Leave guard and proof of history handling                                       | SC 0.3 (last two points) and SC 2.2                                     | interface |            |
| 1.12 Schema, migration, database test project                                        | DS 1                                                                    | data      |            |
| 1.13 Lineage and live version                                                        | DS 2                                                                    | data      | 1.12       |
| 1.14 Storage reads and unreferenced files                                            | DS 3                                                                    | data      | 1.12       |
| 1.15 Version document                                                                | DS 4                                                                    | data      | 1.13, 1.14 |

If the proof in 1.11 fails, use the fallback in SC section 16, point 1, and record it here.

Result of the proof (24 December 2026): it passed in Chromium 156 and in WebKit 27.2, so the leave guard is implemented and the fallback is not used. The proof was a throwaway page in a production build of Fresco (Next 16.4.6 with `cacheComponents`), driven by Playwright. **Firefox is not proven**: Playwright 1.64.1 expects build 1555 (Firefox 157), which is not installed on the build machine. The builds that are installed (137, 151 and 153) hang at launch without a visible window. Build 153 also hangs with a visible window, and with other settings for graphics and process isolation, and it does not open its port for WebDriver BiDi. The three installed builds were tried again without a visible window, with the same result. The specs passed in Firefox later: see "Checks that were left open during the work" in phase 6.

- A copy of the history entry can be pushed, and pushed again after Back, without a change to the address, the page or the text that was typed. `history.go(-2)` from the copy arrives at the page before.
- `router.replace` on the copy leaves one entry for the page. `router.refresh()` on the copy keeps the text and the entries.
- Next keeps a page that was left in the document, hidden, with its state. A link to it shows the old text again, unless the content has `key={bfcacheId}`. Back restores the text even with that key, unless a layout effect cleanup dropped it. Both measures are necessary.
- Hidden pages keep their forms and headings in the document, so a fixed form `id` occurs several times. A submit button outside the form reached the right form by a fixed `id` only because of the order in the document. With an `id` from `useId()` it always did. Role queries find only the visible page.
- `onNavigate` also runs for links to the same address, to a hash and to a different search.
- With the finished guard, the same two browsers confirmed: one question for each departure, a second Back while the question is open, one Back after saving, and the prompt on reload only while there is unsaved work.
- The proof was repeated in Chromium 156 and WebKit 27.2 after the guard was refactored and two faults were corrected. After a reload, one Back leaves a page that has no unsaved work, and "Discard changes and leave" arrives at the page before, also when `router.refresh()` ran before the reload. After an edit, a link to a place on the same page, saving and a link to another page, each press of Back shows one entry of the page, as it would without the guard. The same cases failed in both browsers in a build with the earlier guard.
- The proof was repeated once more in the same two browsers after three further corrections. After a link to a place on the same page, then a reload or a return from another page, then more edits that are saved, each press of Back shows a different entry. After a jump in the browser's history menu to an older entry of the same page, Back asks about unsaved work, whether the edit came before or after the jump. For this, the guard forgets its copy when a move in the history arrives at an entry of the page that is neither the copy nor the original. If the page has unsaved work, it adds a new copy there. As in any page that adds an entry, the entries that Forward could reach are then removed.
- Accepted limit: a later entry with the same address as the copy is taken for the copy. This happens after an edit, a link to a place on the same page and a link back to the address without that place. A link to another page then replaces this later entry, so Back shows one visited place less. No work is lost. The marker in the state cannot settle it, because `router.refresh()` drops the marker from the copy too.
- Accepted limit: Next writes no state to an entry that a plain `<a href="#place">` or a typed address adds. If the first edit comes after such a link, Back makes Next reload the page. The browser's own question about leaving then appears before the question of the guard, and a refusal keeps the text. Use `Link` for links to a place on a page that has a leave check.
- `router.refresh()` replaces the state of the current history entry and drops anything that the guard wrote there. The guard therefore marks its copy again after an edit, before a link and before the page is unloaded.
- Changing the language is not a departure, so it does not ask. It saves the choice and calls `router.refresh()`. Checked in the dashboard layout in both browsers, signed out and signed in, with three changes of language in a row: the text, the page and the number of history entries stayed the same, and Back still asked afterwards. `apps/fresco/i18n/__tests__/language-unsaved-work.test.tsx` covers this.
- Not proven: the rule in some browsers that their own Back button skips entries which were added without an action by the person. Playwright does not use that button. The guard adds its entry only after an edit.
- When the page is the first entry in the tab, "Discard changes and leave" discards the changes and stays on the page, because there is no page to go back to.

### Phase 2. Server (lane data), while phase 3 runs

| Task                                            | Part              | Needs     |
| ----------------------------------------------- | ----------------- | --------- |
| 2.1 Draft store, events, undo                   | DS 5              | 1.5, 1.15 |
| 2.2 Lease                                       | DS 6              | 2.1       |
| 2.3 Open, create, migrate, discard, copy        | DS 7              | 2.2       |
| 2.4 Import                                      | DS 9              | 2.3       |
| 2.5 Deletion and reset                          | DS 10             | 2.3       |
| 2.6 Interviews, links, queries, data API        | DS 11 and 12      | 1.13      |
| 2.7 Export                                      | DS 13             | 1.13      |
| 2.8 Publication and live version                | DS 8              | 2.3       |
| 2.9 Finite watch, route handler for both groups | PE 3 and 4        | 2.1, 2.2  |
| 2.10 Activity kinds                             | DS 14, first part | 2.8       |

### Phase 3. Fresco client foundation (lane interface)

| Task                                                                               | Part                 | Needs      |
| ---------------------------------------------------------------------------------- | -------------------- | ---------- |
| 3.1 View models, paths, fake client; dependencies, styles, separate catalog source | SC 0.1 and 0.2, PE 2 | 1.5, 1.7   |
| 3.2 Remote adapter, tab id, `client.ts`, Fresco's host                             | PE 5                 | 3.1, 2.9   |
| 3.3 Top bar and layout                                                             | SC 2.1               | 1.10, 1.11 |
| 3.4 Protocol workspace, menu, toolbars, status parts                               | SC 2.3, PE 6         | 3.1, 3.3   |

### Phase 4. Screens leave Architect (up to four lanes)

A1 to A12, then B1 and B2 (SP section 7), as tasks 4.1 to 4.14 in that order. All need 1.5. Suggested division:

- lane one: A3, A4, A12
- lane two: A1, A2, B1
- lane three: A6, A7, A8, A9, A10
- lane four: A11, B2, A5

Then **4.15 Messages** (SP I1) and **4.16 Clean-up and proof that Architect is unchanged** (SP I2 and I3).

Tasks 4.15 and 4.16 were done on 25 December 2026, except for SP I3. The end-to-end specs and the visual baselines of Architect have not been run (open checks, point 8).

Two results of the move that differ from the plan, or that a reviewer may ask about:

- **No accessibility rule is turned off for a story.** The stories of the resource library first needed an exemption from axe, because an option of a list box cannot contain the menu of a card. The library is now a grid (`itemsContainControls` of `Collection`), and the exemption was removed. The only change to the rules is the one that `packages/protocol-builder/.storybook/preview.tsx` already had: `aria-hidden-focus` passes over the focus guards of Base UI.
- **The muted strings of the summary and the walkthrough have an opacity of 70%.** In `SummaryText.tsx` it was 65%, and in `StageWalkthrough.tsx` the label above the title was 60%. The former values had too little contrast for axe, which now checks these screens as stories. This is the one accepted change to the look of Architect. It can change the baselines of the printed summary and of the walkthrough, although SP I3 says that no baseline may change. Accept a changed picture only where these strings are the whole difference.

### Phase 5. Fresco screens (up to four lanes)

| Task                                                                        | Part       | Needs                 |
| --------------------------------------------------------------------------- | ---------- | --------------------- |
| 5.1 Pure functions of the map                                               | SC 3.1     | 1.5                   |
| 5.2 Map                                                                     | SC 3.2     | 1.8 to 1.10, 3.4, 5.1 |
| 5.3 Stage editor, chooser, codebook, resources, details, languages, summary | SC group 4 | phase 4               |
| 5.4 Versions and publishing                                                 | SC group 5 | 3.4, 2.8              |
| 5.5 Two people and issues                                                   | SC group 6 | 3.4, 2.2, 4.13        |
| 5.6 Preview                                                                 | SC group 7 | 4.9                   |
| 5.7 Protocol list, creation, import, first run, setup                       | SC 8.1     | 2.4, 2.5, 4.10, 4.12  |
| 5.8 Schema upgrade                                                          | SC 8.2     | 2.3, 4.12             |
| 5.9 Dashboard, activity, interviews, participants, settings                 | SC 8.3     | 2.6, 2.7, 2.10        |

Faults of the approved mockup that must not be repeated: focus returns to the card when its menu closes with Escape; Preview, its settings and Dismiss work; on phones Issues and Preview settings open although the menu is a closed drawer; long option labels and protocol names wrap.

### Phase 6. Integration

| Task                                                                                                               | Part                        |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| 6.1 End-to-end suite of Fresco                                                                                     | SC 9.1                      |
| 6.2 Release test                                                                                                   | DS section 5 and 14, SC 9.2 |
| 6.3 Dependency updates, minor and patch only, in one commit                                                        |                             |
| 6.4 Documentation in English, `CLAUDE.md` files, changesets by lane                                                | SC 9.2, PR 7                |
| 6.5 Image build and release test in Docker; Netlify deploy preview with its peak memory                            | PR 9, PE 7                  |
| 6.6 Whole-branch review, accessibility in a real screen reader where possible, comparison with the approved mockup |                             |
| 6.7 Pull request on top of pull request 2801                                                                       |                             |

#### Checks that were left open during the work

All eleven checks were completed on 25 December 2026, and the results are recorded here.

1. **The leave guard in Firefox (from 1.11, done in 6.1).** Run the `leave` specs of the end-to-end suite in Firefox, in CI or on a machine that has the Firefox build of the installed Playwright version. They must cover these cases of Back: one question for each departure, "Keep editing" keeps the typed text, "Discard changes and leave" arrives at the page before, a second Back while the question is open, and one Back without a question after saving. If one fails and cannot be corrected, use the fallback in SC section 16, point 1.
   - Done on 25 December 2026. The end-to-end suite of Fresco passed in Chromium, Firefox and WebKit in the Playwright container, and the `leave` specs ran in all three browsers. The fallback is not needed.
2. **The pictures of the pedigree (from 1.8, done in 6.7).** Compare the FamilyPedigree and NarrativePedigree captures with the committed Linux baselines in Chromium, Firefox and WebKit. A changed picture is a defect of the move of the canvas. Do not accept it as a new baseline.
   - CI does not run for a pull request whose base is the branch of pull request 2801, because the `pull_request` trigger covers only `main`, `integration/**` and `schema-*`. The comparison in Chromium runs when the base becomes `main`, which must happen before the merge.
   - The `interview-e2e` job compares Firefox and WebKit only on generated release pull requests. To check them earlier, run the `Regenerate E2E Visual Snapshots` workflow on the branch with the suite `interview` and the update mode `changed`. It must produce no changed picture of a pedigree.
   - To compare only these pictures on a machine where Docker is running, without rewriting any of them, run this command. It selects 8 tests for each browser. In Firefox and WebKit one of them is skipped, because its scenario is only for Chromium:

     ```sh
     ./packages/interview/e2e/scripts/run.sh --project=chromium-visual --project=firefox-visual --project=webkit-visual --update-snapshots=none -g 'visual (FamilyPedigree|NarrativePedigree):'
     ```

   - Done on 25 December 2026 at `4f17d2bb8e` with the regeneration workflow. All 540 pictures of the interview suite are identical to the committed ones, including the 92 pictures of the pedigree interfaces in the three browsers.
3. **The size of a protocol (Review Focus 5, from 5.2, done when the pages are connected to the remote adapter in 3.2).** Import a protocol with 200 stages and 500 attributes into a production build of Fresco (`next build`, then `next start`) with its database. Open the map, move the view, zoom, move a stage, undo, duplicate and delete, and record the longest task in the browser for each action. None may be longer than 200 ms.
   - Done in 3.2, in a production build with its database, on the development machine, in headless Chromium at 1440 by 900. No action is over the limit, so nothing was changed. The protocol was written to the draft tables, because the import of a protocol belongs to 5.7. The longest tasks in milliseconds, in three runs, where 0 means that no task reached 50 ms:

     | Action        | Run 1 | Run 2 | Run 3 |
     | ------------- | ----- | ----- | ----- |
     | Open the map  | 96    | 106   | 109   |
     | Move the view | 0     | 0     | 0     |
     | Zoom          | 63    | 71    | 69    |
     | Move a stage  | 60    | 62    | 63    |
     | Undo          | 0     | 0     | 0     |
     | Duplicate     | 53    | 0     | 54    |
     | Delete        | 86    | 85    | 98    |

   - The time for each action includes the answer of the server and the next question for changes, which the page asks every 3 seconds.
   - Measured again after the order of unsaved changes was corrected, in the same way, with 199 Information stages and one finish stage. The longest task of any action was 110 ms, when the map opened. Moving a stage took at most 80 ms, deleting one 73 ms, zooming 64 ms and duplicating a stage 55 ms.

4. **Files in real storage (from 5.7, done in 6.1 and by hand).** Run the `first-run` and `import-export` specs against Garage in a container. Before the release, create the sample protocol and import a protocol with files on an installation that uses UploadThing. The user asked on 25 December 2026 for this to be done on the Netlify deploy preview of the pull request.
   - Creation of the sample protocol and of the Transnational Networks template, and an import of a protocol with a picture and its original file, passed on 25 December 2026 against the S3 emulator of moto 5.1.9 over HTTP. This was a throwaway test of the server actions with a real database. The files were read back with the same hashes, and an import whose file was not in the storage was refused. The emulator does not check signatures or the rules for requests from other origins, so it does not replace the check with Garage. No browser took part.
   - The same emulator was used again on 25 December 2026 for the checks in points 5 and 7. This time Chromium uploaded the files itself. The checks with Garage and UploadThing are still open.
   - Done on 25 December 2026. The end-to-end suite uploads its files to Garage, and the files that were read back have the same bytes.
   - The Netlify deploy preview, which uses UploadThing, passed in Chromium: import, download, a new resource, the preview of a resource, publishing, an interview with an image and a roster, an upgrade from schema 8, and a copy of a protocol. The downloaded files had the same bytes.
   - The preview showed one defect. The server could not read files that were uploaded with an earlier UploadThing token, so 21 of 26 older protocols could not be downloaded or upgraded. It now uses the address that was stored with the file, and only if that address belongs to UploadThing. All 26 can be downloaded.
5. **Opening new drafts (from 5.7, done when 3.2 is connected, repeated in 6.1).** In the running app, create, copy and import a protocol, and open each draft from the list.
   - Passed on 25 December 2026 in a production build (`next build`, then `next start`), with its own database, the S3 emulator of moto and headless Chromium. The first run without protocols was shown after the setup. A protocol was created from empty, from the sample and from the Transnational Networks template, one was copied, and a file with a picture and a data file was imported as a new protocol and then as the next version of that protocol. Each of the five drafts opened from the list. Task 6.1 repeats this in the end-to-end suite.
   - In the same run, an export of six test interviews of two protocols was downloaded without protocol files and with them. The second archive also contained one protocol file for each of the two versions, one of schema 9 and one of schema 8, with their resources. With "Leave out test interviews" on, Fresco said that there was nothing to export.
   - An import that fails under `next start` does get an answer. The client of Next.js cancels the response as soon as it has read the result, also after a successful import, and Chromium reports this as `net::ERR_ABORTED`. A failure that the server action returns as a status is not an exception, so it writes no line in the log. An exception is logged and answered with status 500. The standalone server does the same, so nothing was changed.
   - The end-to-end suite repeats this and passed on 25 December 2026.
6. **A decision about the list of protocols (from 5.7, for a person).** The earlier table could delete several protocols at once. The first form of the new list deleted one at a time, and its deletion dialog had a "Go to interviews" link in place of the "Export" button of the mockup.
   - Decided: the list follows the approved mockup and loses no function of the earlier table. Several protocols can be selected in the list and deleted in one step. The deletion dialog has the "Export" button, which exports the interviews of the protocols that it names.
   - Both passed in the running app on 25 December 2026. Two protocols were selected, the interviews that had not been exported were exported from the dialog, and the protocols and their interviews were then deleted.
7. **The upgrade dialog in the running app (from 5.8, done when 3.2 is connected, repeated by the `upgrade` spec in 6.1).** Select Edit on a schema 8 protocol that has a data file, confirm the upgrade and check that the draft opens. Then do this with a protocol that is refused: download the version, correct it, load the corrected file and check that the draft opens. The server actions have been tested with a real database, and the dialog has been tested in Storybook with stand-ins for these actions.
   - The way through Architect 8 passed on 25 December 2026, in Chromium, with the build of Architect 8.5.0 that Architect 9 bundles. A schema 8 version without its data files was downloaded with `readVersionFile` and `withoutMissingFiles`. Architect 8 opened it, named the missing files and accepted new ones in Resources. The file that it then downloaded was given to `importNextVersion` with a real database. It asked for the language and made the draft, and the version and its interview did not change. This was a throwaway test, and Fresco's own pages took no part in it.
   - The dialog passed in the running app on 25 December 2026, in the same production build as in point 5. A schema 8 protocol with a picture and a CSV data file was upgraded: the dialog named the columns that become attributes, asked for the language, could not be cancelled while the draft was being created, and then opened the draft. A second protocol, whose node type had a name that contained only a space, was refused with that problem. The version was downloaded with both of its files, the name was corrected in the file with a script, the corrected file was loaded in the dialog, and the draft opened. In each case, version 1 stayed live.
   - That build was made at commit `47e3ce6254`, before the last change to the way in which a corrected file opens its draft (`c24759ff22`). The checks of this point were therefore repeated on 25 December 2026 in a new production build of `af05224bcd`, whose application code includes that change, with a new database, the S3 emulator and headless Chromium. All of them passed:
     - The schema 8 protocol with a picture and a data file was upgraded, and the draft opened.
     - The version that was refused was downloaded from the dialog and corrected in Architect 8 instead of with a script. Architect opened the file, offered to keep it in schema 8 and passed it to its bundled Architect 8.5.0 (the pinned version is 8.5.3). There, the name of the node type was entered in the Codebook and the protocol was downloaded. The dialog in Fresco then loaded this file, asked for the language and opened the draft, and the codebook of the draft showed the new name.
     - The refusal was closed while the corrected file was being imported. When the question about the language was then answered, the draft opened. When the question was cancelled, the page did not change and no draft was made.
   - The `upgrade` spec repeats this and passed on 25 December 2026. The bundled Architect 8.5.3 was not used in any of these runs.
8. **Architect after the move of the Codebook and Resources pages (from 5.3, done in 4.16).** Run the specs `resources`, `app-language` and `protocol-route-guard` of Architect, and compare its visual baselines. Also run `app-functionality`, `attributes-in-text` and `skip-logic-rules`, which open the same pages and were not changed. The resource library is now a grid with headings at level 3, and unavailable controls use `aria-disabled`. The specs were changed to match but have not been run.
   - Done on 25 December 2026. All 343 end-to-end tests of Architect that take no pictures passed at `5cec12cba3`, and its 34 pictures are identical to the committed ones at `4f17d2bb8e`.
9. **The bytes of an uploaded file (from 5.3, done when `connectProtocolClient` returns the real client).** Add a test that uploads a file through the real client. It must assert that the bytes go to storage and that no request to the RPC route contains them. The present test of the page proves only that the page gives the file to the host unchanged. A database test of the route proves that the server refuses the bytes of a file, but not that the client never sends them.
   - Done after the merge of the lanes, in the test "sends the contents of a file to the storage and not through the server" of `connectProtocolClient.database.test.ts`. It uploads a file from the Resources page and one from a stage editor through the real client.
10. **The pages with the real client and the real server.** Use a production build of Fresco with its database and storage, and signed-in people in separate browser contexts.
    - Done on 25 December 2026 in headless Chromium, with the S3 emulator of moto and a protocol that contains every interface. The other browsers were not used. These cases passed, after the faults that they showed were corrected: every page of a protocol opens for the draft and for a version; the preview of both runs; the draft and each version can be downloaded from Overview; the lease ends while the translation table contains typed strings; the lease ends while a computer is offline with an unsaved stage; an open stage is removed by another person and comes back with Undo; the protocol is deleted while a stage is open; a request to edit is answered with the dialog; and a review is written by a local server that answers like a model. A second account in the same browser saw nothing of the first account's review or settings.
    - Also done on 25 December 2026 with a production build: a person types a translation and loses the lease, another person saves a different translation of the same string, and the first person selects "Start editing" and "Save". Nothing is written until the first person, who now sees the other translation, selects "Save" again. The request that Fresco sends to a model for a review contains no stage numbers and asks for none. A model can still ignore that instruction.
    - Accepted limit: the translation table compares strings only. It does not ask when both people changed the same condition or function that the logic of a string uses. The one that is saved last remains.
    - After the lease has ended, Fresco asks before it writes over another person's change to the same stage, to a shared word or to a property of an attribute.
    - Accepted limit: a request to edit is shown behind an open modal dialog, such as the translation table, and appears when that dialog closes. The other person can start to edit after 10 minutes without activity.
    - Accepted limit: a closed tab keeps its lease until the lease ends, which takes at most 2 minutes.
11. **A decision about two spellings in Architect (from 4.16, for a person), and the comparison of its pictures on Linux.** The move changed two strings of Architect from British to American spelling, because `catalogs.test.ts` of protocol-builder requires American English in every `defaultMessage`. The heading "Behaviours" in the printable summary became "Behaviors", and "visualisation" became "visualization" in the description of the Narrative Pedigree interface in the stage chooser. This differs from SP I3. It was accepted on 25 December 2026 as a decision of the implementation, and the user was told.
    - To do: regenerate the three baselines named below on Linux, and leave the `en-GB` overrides to the translation pass.
    - On 25 December 2026 the test cases with the tag `@visual` ran on macOS against a build of `b22cdb9717` and a build of this branch, with no tolerance. Of the 34 pictures, 31 are identical. `summary-stage-sociogram-1`, `summary-stage-narrative-1` and `summary-stage-name-generator-roster-1` differ by 41 pixels each, only in that heading.
    - The committed Linux baselines were not compared, because Docker was not running. CI allows 250 different pixels, so it probably passes without reporting the heading.

- Done on 25 December 2026 with the regeneration workflow, which draws the pictures on Linux. The three pictures with the changed heading were adopted, and one more, whose icon had changed on the base branch.

## Coverage of the design

| Section of the design          | Tasks                             |
| ------------------------------ | --------------------------------- |
| Data model, deleting           | 1.12 to 1.15, 2.5                 |
| Protocols that have interviews | 2.6, 2.8, 5.4                     |
| Earlier schema versions        | 2.3, 5.8                          |
| Two people                     | 2.2, 2.9, 5.5                     |
| Undo                           | 2.1, 3.4, 4.7                     |
| Publishing                     | 2.8, 5.4                          |
| Import, download               | 2.4, 4.12, 5.7                    |
| Export, links, data API        | 2.6, 2.7, 5.9                     |
| First run                      | 5.7                               |
| Editor structure, stages       | 1.8 to 1.10, 3.3, 3.4, 5.1 to 5.3 |
| Shared packages                | 1.1 to 1.5, phase 4               |
| Transport and files            | 1.14, 2.9, 3.2                    |
| Release path                   | 1.6, 1.7, 6.5                     |
