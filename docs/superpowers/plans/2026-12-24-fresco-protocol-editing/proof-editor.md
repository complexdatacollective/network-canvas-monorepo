# Proof: the protocol editor in Fresco

Worktree: `<scratchpad>/spike` (at `b22cdb9717`, uncommitted). `$S` is `<scratchpad>`. Other paths are relative to the repository root. `F` is `apps/fresco`, `PB` is `packages/protocol-builder`.

- All changes as a patch: `$S/plan/proof-editor.patch`
- Screenshots: `$S/proof-editor/shots/` (development), `$S/proof-editor/shots-prod/` (production build)
- Logs, measurements and probes: `$S/proof-editor/`

## Result

All four points are proved. A stage opens, is edited and is saved through a Next route handler, in `next dev` and in the standalone production server, with `cacheComponents`, Turbopack and the React Compiler on. No change to `next.config.ts` was necessary.

Three things must be done differently from the obvious way:

1. Server code cannot import `PB/src/host/inProcess.ts` or `PB/src/testing/host/createInMemoryHost.ts`. The build fails.
2. The client adapter must own the polling. The channel in `protocol-builder` makes 3.5 to 4 requests a second when a finite `WatchProtocol` answers with presence each time.
3. The messages of `protocol-builder` must not go into `frescoCatalogSource`. That source is sent with every page of Fresco.

## What I ran and saw

Next 16.4.6, Node 24.21.0, own Postgres 17 (port 55461), two users (ada, ben), Playwright with Chromium. The protocol was `@codaco/protocols/e2e/all-interfaces/protocol.json` (schema 9, 21 stages).

| Check                                                                              | Development                                                                   | Production (standalone server)                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Stage list, then the Information stage opens                                       | passed, 0.7 to 1.0 s                                                          | passed, 0.4 s                                                                       |
| Change the name, save, reload: the new name is there                               | passed                                                                        | passed                                                                              |
| ben opens the same stage while ada edits                                           | read only: "ada is editing this stage, so you can read it but not change it." | same                                                                                |
| ben's stage list shows ada's save                                                  | after 3.3 s                                                                   | after 0.8 and 1.3 s                                                                 |
| Name Generator, Sociogram, Geospatial, Name Generator Roster, Family Pedigree open | passed                                                                        | passed                                                                              |
| Idle tab for 30 s                                                                  | 10 requests, 3.0 to 3.1 s apart                                               | 10 requests, 3.0 s apart                                                            |
| Leave by client navigation                                                         | not run                                                                       | 0 requests in 12 s; 4 in 12 s after going back                                      |
| ben offline while ada saves                                                        | not run                                                                       | 8 failed attempts in about 22 s; the change arrived 0.3 s after reconnection        |
| Sign out while the page is open                                                    | goes to `/signin`                                                             | same                                                                                |
| Spanish: page and "create node type" dialog                                        | not run                                                                       | translated; the dialog title is English because that translation does not exist yet |
| Type check of Fresco and `protocol-builder`                                        | passed                                                                        |                                                                                     |
| Existing tests in `PB/src/testing/host` after the split below                      | 134 passed                                                                    |                                                                                     |

Only Information was edited and saved in the main journey (a Dyad Census name was also saved in the offline test, and a Narrative name in an earlier run). The other stage types were only opened. Adding, deleting, refactoring and uploading were not tried.

### Polling, measured on the route

| Client                                            | Requests in 30 s, idle              |
| ------------------------------------------------- | ----------------------------------- |
| Unmodified channel, presence in every answer      | 104 (development), 115 (production) |
| Unmodified channel, presence only when it changed | 11 (backs off to 4 s)               |
| Adapter that owns the interval (3 s)              | 10                                  |
| Unmodified channel, signed out                    | 11, and it never stops              |

Cause, in `PB/src/state/channel.ts`: any event, presence included, resets the delay to 250 ms.

### Identity, measured on the route

| Request                                                                                  | Result                                               |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| No cookie, wrong cookie, or no tab id                                                    | `HostUnauthorized`, with HTTP status 200             |
| ben's cookie, with ada's cookie and another tab id in the headers inside the RPC message | the lock is held by ben and his own tab              |
| Another protocol id                                                                      | `ProtocolNotFound`                                   |
| 100 `ListSections` calls, server built for each request                                  | median 1.6 to 2.3 ms, p95 2.0 to 6.0 ms (production) |

`$S/proof-editor/spoof.mjs` shows why identity must not travel as a header: Effect joins the headers inside the RPC message onto the HTTP headers. A middleware that read `x-user` saw `real-from-route, forged-in-body`.

**A mistake that I made and fixed.** The first version made `connectionId` from the login session's id. That id is the value of the `auth_session` cookie, and `holder.sessionId` and presence send `connectionId` to every follower. One user could have taken over the session of another. It is now `<userId>:<tabId>`, checked in the final production run. The plan has a test for it.

### Production build

Each run was cold (`.next` moved away), one after another. "Peak" is the sum of the resident memory of all processes, so shared pages count more than once.

| Build                                                                   | Time   | Peak   | Largest process |
| ----------------------------------------------------------------------- | ------ | ------ | --------------- |
| Without the editor, 12 CPUs                                             | 22.8 s | 8.0 GB | 4.0 GB          |
| With the editor, 12 CPUs                                                | 27.3 s | 9.4 GB | 4.6 GB          |
| Without, `TURBO_TASKS_AVAILABLE_PARALLELISM=2` (as in `F/netlify.toml`) | 37.7 s | 7.2 GB | 3.8 GB          |
| With, same setting                                                      | 46.7 s | 7.8 GB | 4.2 GB          |

"Without" is the same tree with the route and the page moved out; the dependency and the CSS import stayed.

**Use the differences, not the absolute values.** The first build of the untouched tree took 107 s and peaked at 4.5 GB, because the machine was swapping: under pressure macOS compresses memory and the measured value falls. The editor adds about 0.6 GB and 9 s with the Netlify setting. Netlify itself was not tested. Its comment in `netlify.toml` records an earlier kill for memory, so a deploy preview is needed before the editor is merged.

### Size

| Transferred, empty cache, English | JavaScript                    | Everything |
| --------------------------------- | ----------------------------- | ---------- |
| `/dashboard/protocols`            | 725 KB                        | 902 KB     |
| Editor route, stage list          | 2425 KB (3.6 MB uncompressed) | 2614 KB    |
| Editor route, a stage open        | 2425 KB                       | 2767 KB    |

- All 21 stage editors arrive with the first load: opening a stage loaded no more JavaScript.
- `.next/static` grew from 26 to 33 MB, `.next/standalone` from 92 to 93 MB.
- The editor is behind `dynamic()`, so the first-load scripts of the other dashboard pages do not contain it. I did not compare their sizes before and after.

HTML of the sign-in page in development, with the messages in `frescoCatalogSource`: 764 KB in Spanish and 935 KB in Arabic. With a separate source, in production: 268 KB and 319 KB. The two modes differ, so this is not an exact comparison; the catalog files explain most of it (Spanish: Fresco 96 KB, `protocol-builder` 347 KB).

## Surprises

1. **React hooks in the server graph.** `PB/src/host/inProcess.ts` imports `@codaco/effect-query/adapter`, which imports `useState`, `useEffect` and `useEffectEvent`. Turbopack refuses this in a route handler and in a page. For the proof I moved the handlers of the in-memory host to `PB/src/testing/host/inMemoryHandlers.ts`.
2. **A page and a route handler have separate copies of Effect.** There is one copy on disk, but two bundles. A handler that the page had put on `globalThis` failed in the route with "Unable to get redacted value". Only plain data can be shared between them. With Postgres as the store this does not occur, but no Effect value may be kept in a process-wide cache that both use.
3. **A crashed tab keeps its lock.** Polling has no disconnection. The 2-minute lease in the design solves this. The proof expires a lock after three missed polls.
4. **A follower's open stage does not follow.** After ada saved, ben's list changed, but his open stage kept the old name and the message that somebody is editing. The page must remount a read-only stage on a new revision, and when the lock is released.
5. **Presence has no cursor**, and the first call has no `since`. An idle client without a start position asks from the beginning of the log each time. The page therefore passes the current position.
6. **The stage name is not in the editor.** The host draws it through the `header` prop, with `PB/fields/StageNameField`.
7. **Dialogs are drawn where their provider is.** The one in the root layout is outside a nested message provider, so the editor needs a `DialogProvider` of its own.
8. In development the console showed one React message, "flushSync was called from inside a lifecycle method", when Name Generator opened. I did not look for the cause or check whether Architect shows it.
9. In development, going to `/signin` with `router.push` logs the Next message about uncached data outside `Suspense`. That page is not part of this work.

## Only read, not run

- Netlify, Vercel, Docker, Neon. Vercel limits a request body to about 4.5 MB (from memory, not checked), so `ResourcesStage` must not carry files there.
- Browsers slow the timers of hidden tabs, to about once a minute in Chrome (from memory, not tested). The 2-minute lease allows for this; a shorter lease would not.
- `HostUnauthorized` is not declared by `WatchProtocol` (`packages/protocol-builder-core/src/contract/group.ts`), so the channel treats it as a lost connection. The signed-out measurement agrees.

## Proof files

| File                                                                                  | Purpose                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `F/package.json`                                                                      | `@codaco/protocol-builder`, `@codaco/protocol-builder-core`, `@codaco/protocols`, all `workspace:^`. No direct dependency on `@codaco/effect-query` or `@tanstack/react-query` was needed. |
| `F/styles/globals.css`                                                                | `@import '@codaco/protocol-builder/styles.css';` after the `fresco-ui` and `interview` imports. It has its own `@source`.                                                                  |
| `F/src/locales/protocolEditorCatalogs.ts`                                             | `protocolEditorCatalogSource`                                                                                                                                                              |
| `F/app/api/protocol-editor/rpc/route.ts`                                              | `POST` (RPC) and `GET` (polling log, proof only)                                                                                                                                           |
| `F/lib/protocol-editor/spikeHost.ts`                                                  | in-memory store and the finite `WatchProtocol`                                                                                                                                             |
| `F/lib/protocol-editor/{latestCursor,pollInterval}.ts`                                | start position; 3000 ms                                                                                                                                                                    |
| `F/app/dashboard/protocol-editor/[protocolId]/page.tsx`                               | `Suspense` around a component that awaits `connection()`, `requireAppNotExpired()`, `requirePageAuth()` and `params`                                                                       |
| `…/_components/ProtocolEditor.tsx`                                                    | client component, `dynamic(…, { ssr: false })`                                                                                                                                             |
| `…/_components/ProtocolEditorProviders.tsx`                                           | nested messages (`manageDocument={false}`) and `DialogProvider`                                                                                                                            |
| `…/_components/protocolEditorClient.ts`                                               | the client adapter                                                                                                                                                                         |
| `…/_components/ProtocolEditorView.tsx`                                                | `ProtocolBuilder`, `EnclosingHeadingLevel`, `StageEditor`, header                                                                                                                          |
| `PB/src/testing/host/inMemoryHandlers.ts`, `createInMemoryHost.ts`, `PB/package.json` | the split, and exports for `inMemoryHandlers`, `protocolStore`, `resourceStore`                                                                                                            |
| `apps/architect/spike-*.mjs`                                                          | Playwright scripts. They are there because Fresco does not depend on Playwright.                                                                                                           |

`next.config.ts` is unchanged: `transpilePackages` was not needed.

The proof is not clean code. Lint still reports 20 unused names in `createInMemoryHost.ts` after the split, and untranslated strings on the proof page.

To repeat: start Postgres with `pg_ctl -D $S/proof-editor/pgdata -o "-p 55461" start`, source `$S/proof-editor/env.sh`, run `next dev -p 3961` in `F`, then `node spike-drive.mjs http://localhost:3961 <folder>` in `apps/architect`. My servers and the database are stopped.

## Plan

Names follow `data-server.md` (`lib/protocol-draft`) and `screens.md` (`lib/protocol-editing/client.ts`). Tasks are in dependency order.

### Task 1. Server-safe parts of the packages

- Create `packages/protocol-builder-core/src/host/fixedHostSession.ts`: `fixedHostSession(caller: HostCaller['Service']): Layer.Layer<HostSession>`, moved from `PB/src/host/inProcess.ts`. Update its importers; do not re-export it. The route needs it and cannot import `inProcess.ts`.
- Split `PB/src/testing/host/createInMemoryHost.ts`: `inMemoryHandlers.ts` exports `buildHandlers(protocolId, store, resources, ledger)`. The pure planning functions go to core, as `data-server.md` requires.
- Change `exports` in both packages.
- Tests:
  - Core and `inMemoryHandlers.ts` have no import path to `react`. Walk the imports and assert that the list is empty. Check that the test fails when `inProcess.ts` is added to its entries.
  - The existing tests in `PB/src/testing/host` pass unchanged.

### Task 2. Package set-up in Fresco

- Change `F/package.json`, the lockfile and `F/styles/globals.css` as in the table above. Leave `next.config.ts` alone.
- Create `F/src/locales/protocolEditorCatalogs.ts`: `protocolEditorCatalogSource: CatalogSource`.
- Create `F/app/dashboard/protocols/[lineageId]/_shell/ProtocolEditorProviders.tsx`: `ProtocolEditorProviders({ children })`.
- Tests:
  - `frescoCatalogSource.load('es')` has no key that starts with `protocolBuilder.`; `protocolEditorCatalogSource.load('es')` has such keys, and also keys from Fresco and `fresco-ui`.
  - With locale `es`, a dialog opened with `useDialog` inside the providers shows a Spanish `protocolBuilder.*` string. The test fails when the nested `DialogProvider` is removed.
  - CSS: at 1440 px the stage form is wider than 800 px (end-to-end test).

### Task 3. Finite watch

Depends on `readEventsAfter`, `readLease` and `readDraft` (`data-server.md`, tasks 5 and 6).

- Create `F/lib/protocol-draft/watchDraft.ts`: `watchDraft(input: { lineageId: string; since: string | undefined }): Promise<readonly ProtocolEvent[]>`.
- Rules:
  - Return the revision and lock events after `since`, each with `cursor`, then one presence event without a cursor, and end.
  - When `since` is missing, or `readEventsAfter` reports a gap, return one revision for every current section, all with the current sequence as cursor, and a revision without a document for sections that the log says were deleted. After a gap the deleted ids may be unknown, so the client must also read the section list again (task 5).
  - Presence comes from the lease. It does not write to the event log.
- Tests: nothing new gives exactly one presence event; two writes give two revisions in order with rising cursors; no `since` gives a cursor; calling 100 times adds no row to the event table; a gap gives every current section.

### Task 4. Route handler

- Create `F/lib/protocol-editing/hostCaller.ts`: `hostCallerFor(session: { user: { userId: string; username: string } }, tabId: string): HostCaller['Service']`. `connectionId` is `<userId>:<tabId>`. The parameter type leaves out the login session's id on purpose.
- Create `F/lib/protocol-editing/handlers.ts`: `protocolHandlers(): Layer` for `ProtocolBuilderGroup`, and the same for `ProtocolEditingGroup`.
- Create `F/app/api/protocol-editing/rpc/route.ts`: `POST(request: Request): Promise<Response>`. For each request:
  1. `requireApiAuth()`, and read `x-fresco-editor-tab` (`/^[\w-]{8,64}$/`). If either fails, use a `HostSession` that fails with `HostUnauthorized`.
  2. Make a `Scope`; build handlers, session and `RpcSerialization.layerNdjson` in it.
  3. `RpcServer.toHttpEffect(group, { disableFatalDefects: true })`, then `HttpEffect.toWebHandler`.
  4. Close the scope in `after()` from `next/server`.
- Never read identity from `options.headers` in a middleware.
- Tests (call `POST` directly):
  - No session, unknown session, missing tab id and malformed tab id each give `HostUnauthorized`, and no handler runs.
  - Forged headers inside the message do not change `HostCaller`.
  - No response contains the login session's id. Run it over `AcquireLock` as holder and as follower, and `WatchProtocol`. It must fail when `connectionId` is made from that id.
  - The scope is closed after success, after a refusal and after a defect.
  - An unknown procedure gives a defect, and the next request still works.

### Task 5. Client adapter

- Create `F/lib/protocol-editing/remoteAdapter.ts`:

```ts
export type RemoteAdapterOptions = Readonly<{
  url: string;
  tabId: string;
  initialCursor: string;       // read by the page before any section is read
  watchIntervalMs: number;     // 3000
  onSignedOut: () => void;
}>;
export function createRemoteAdapter(options: RemoteAdapterOptions): Readonly<{
  adapter: ProtocolBuilderAdapter;
  dispose: () => Promise<void>;
}>;
```

- Connect the pages to it: replace the body of `connectProtocolClient({ lineageId, source, initialCursor })` in `F/app/dashboard/protocols/[lineageId]/_shell/connectProtocolClient.ts`, which throws until then. It returns the `ProtocolEditingClient` of `F/lib/protocol-editing/client.ts`, whose `host(source)` uses the adapter. The protocol and stage pages do not work in the running app before this step. It must be finished before task 6.1 of the main plan starts. Then do check 3 of "Checks that were left open during the work" in the main plan, which measures a protocol with 200 stages.
- `history.undo()` and `history.redo()` resolve only after the host's `protocol` snapshot contains the change. `FloatingToolbars` reads the name of the changed stage from that snapshot to announce it.
- `WatchProtocol` is a stream that does not end: call, wait `watchIntervalMs`, call again from the last cursor. Keep the cursor outside the stream, so that a remount resumes. Move it only after the event was delivered; the proof moves it slightly earlier.
- Pass presence on only when it changed.
- After a gap, make the client read the section list again.
- Turn `HostUnauthorized` and `RpcClientError` into defects, so the package treats them as "not answered". For `HostUnauthorized` also call `onSignedOut`. That should show a message with a sign-in link and not navigate, because navigation loses unsaved work. The proof does navigate.
- `ResourcesStage` is replaced: upload to storage, then send a reference.
- One adapter for each page, disposed as in `apps/architect/src/protocolBuilder/useArchitectClient.ts`. The proof does not dispose of it.
- Tests (fake clock, fake fetch):
  - 60 s idle gives at most 21 calls, also when every answer contains presence. This must fail against the plain `makeRpcAdapter`.
  - Unchanged presence is delivered once; changed presence is delivered.
  - A failed call resumes from the last cursor and loses no revision.
  - Abort stops the calls. Mounting twice (StrictMode) leaves one loop.
  - `HostUnauthorized` calls `onSignedOut` once, not on every poll.
  - `ResourcesStage` never puts file bytes in an RPC body.
  - When `undo()` or `redo()` resolves, the `protocol` snapshot already contains the change. This must fail when the snapshot is updated later.

### Task 6. Page

- In `F/app/dashboard/protocols/[lineageId]/[source]/layout.tsx`, inside `Suspense`: await the session, read the draft's current sequence, and pass it as `initialCursor`. Load the editor with `dynamic(…, { ssr: false })` from a client component.
- `StageEditorPage` puts the stage in the `@container` grid that `apps/architect/src/components/pages/StageEditorPage.tsx` uses, inside `EnclosingHeadingLevel level="h2"`, and supplies `header` with `StageNameField`.
- When the stage is read only, its `key` includes the section's revision and whether somebody holds the lock.
- End-to-end tests with two users, written in task 6.1 of the main plan as part of the `two-people` spec: edit, save and reload; the follower's list and open stage both change; polling is 0 after leaving and starts again on return; a change made while the follower was offline arrives; the same journey runs on the standalone server.

### Task 7. Build check

- Deploy a preview to Netlify before merging, and record its peak memory and time. Accept when the build is not killed.
- Later improvement, not required: load each stage editor on demand. All 21 are in the first load now.
