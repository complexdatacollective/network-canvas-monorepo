# User interface plan: protocol editing in Fresco

`W` = `<repository>` (HEAD `8fbaf77124`, one documentation commit after `b22cdb9717`).
`F` = `W/apps/fresco`, `D` = `F/app/dashboard`, `UI` = `W/packages/fresco-ui/src`, `PB` = `W/packages/protocol-builder/src`, `IV` = `W/packages/interview/src/interfaces`, `A` = `W/apps/architect/src`, `MOCK` = `<scratchpad>/mock/src`.
Design: `W/docs/superpowers/specs/2026-12-24-fresco-protocol-editing-design.md`.

## 1. What was run, what was read, what was assumed

**Run and seen**

- `git rev-parse`, listings, searches and file reads. `http://localhost:3950/` returned 200. (`127.0.0.1:3950` does not answer: the server listens on `[::1]` only.)
- Four existing images were viewed: `mock/out5/v3-{branching,stage,publish,protocols}.png`.

**Read only**

- The specification, the maps, all mock screens, the source files named below, and the Next 16.4.6 documentation in `F/node_modules/next/dist/docs`.

**Not run.** No build, test, typecheck, render or prototype. Every statement about how the App Router, Turbopack or Base UI will behave comes from documentation or source, and task 0.3 must prove the ones that matter before other work depends on them.

**Assumed from the data plan** (no other plan file existed when this was written): the server functions in section 4. If the data plan uses other names, change `F/lib/protocol-editing/viewModels.ts` in task 0.1 and nothing else.

## 2. Decisions

1. **One dashboard layout, one nested protocol layout.** `D/layout.tsx` keeps the top bar and the scroller for every signed-in page, so the bar is not remounted on entering a protocol. A nested layout adds the protocol menu. No existing page has to move. Each page outside a protocol puts its content in `D/_components/DashboardMain.tsx`, and the nested layout renders its `aside` beside its own `main id="main-content"`.
2. **The draft and the versions share one set of route files** through a `[source]` segment: `draft`, `v1`, `v2`. Read-only is a property of the source and of the lease, never a separate page.
3. **The editor is a client island.** Server components check the session, resolve the source and pass a summary for the first paint. Protocol content, the lease and saved changes are read by the client through the protocol-builder adapter. Drafts and leases are never put in a `use cache` function.
4. **Shared screens go into `@codaco/protocol-builder`** and take props and callbacks only (no Redux, wouter or Dexie). The earlier critic report reached the same judgement: a new public package costs a manual first publication. Fresco and Architect each keep a thin container.
5. **The canvas that moves to `fresco-ui` is generic.** The pedigree keeps its own wrapper in `packages/interview` with the same labels, test ids and default values, so its baselines must not change.
6. **The map has no keyboard shortcut for protocol undo.** The mock has one, but the specification allows buttons only. Stage undo keeps its shortcuts.
7. **Preview uses a new window and a `postMessage` hand-off**, as Architect does, for the draft, a version and an open stage alike. One path covers unsaved changes, and nothing is written to the server.
8. **Fresco gets its first Playwright suite.** It has none today: only `units` and `storybook` vitest projects, and the agent-driven `release-test`.

## 3. Routes

`auth` = `requirePageAuth()` + `requireAppNotExpired()`, awaited inside Suspense as in `D/protocols/page.tsx`. All paths are under `F/app`.

| Route                                                                 | File                                                 | Server part                                                                                               | Client part                                                                      |
| --------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `/dashboard`                                                          | `dashboard/page.tsx` (change)                        | statistics, attention list, live protocols, latest activity                                               | `LiveProtocolsList` links only                                                   |
| `/dashboard/activity`                                                 | `dashboard/activity/page.tsx` (new)                  | auth, first page of the feed                                                                              | `ActivityFeedTable`, filters, CSV                                                |
| `/dashboard/protocols`                                                | `dashboard/protocols/page.tsx` (change)              | `listProtocols()`                                                                                         | `ProtocolsList`, dialogs, page-wide drop zone; `FirstRun` when the list is empty |
| `/dashboard/protocols/templates`                                      | `dashboard/protocols/templates/page.tsx` (new)       | storage state                                                                                             | `TemplateGallery`                                                                |
| `/dashboard/protocols/[lineageId]`                                    | `dashboard/protocols/[lineageId]/page.tsx` (new)     | redirect to `draft/stages`, or to `v<live>/stages` when there is no draft; `notFound()` for an unknown id | none                                                                             |
| `…/[lineageId]/[source]`                                              | `[source]/layout.tsx` (new)                          | auth, `getProtocolSummary`, parse source                                                                  | `ProtocolWorkspace`                                                              |
| `…/[source]/overview`                                                 | `[source]/overview/page.tsx`                         | version list with interview counts                                                                        | `OverviewPage`                                                                   |
| `…/[source]/stages`                                                   | `[source]/stages/page.tsx`                           | hidden heading                                                                                            | `StagesPage` (map)                                                               |
| `…/[source]/stages/new?type&at`                                       | `[source]/stages/new/page.tsx`                       | redirect to `stages` when the source is a version                                                         | `StageEditorPage`                                                                |
| `…/[source]/stages/[stageId]`                                         | `[source]/stages/[stageId]/page.tsx`                 | none                                                                                                      | `StageEditorPage`                                                                |
| `…/[source]/codebook`, `resources`, `languages`, `summary`, `details` | one `page.tsx` each                                  | metadata title                                                                                            | one page container each                                                          |
| `…/[source]/compare?with=v3`                                          | `[source]/compare/page.tsx`                          | summary of both sides                                                                                     | `ComparePage`                                                                    |
| `/preview`                                                            | `(preview)/preview/page.tsx`, `(preview)/layout.tsx` | auth                                                                                                      | `PreviewWindow`                                                                  |
| `/setup`                                                              | `(blobs)/(setup)/setup` (change)                     | as now                                                                                                    | step 3 replaced                                                                  |

Notes

- `(preview)` is a new route group. `(interview)/layout.tsx` is for participants: it ends the analytics session recording and sets the participant page title. The preview layout uses `ThemedRegion theme="interview"` itself.
- `lineageId` is the id of the first `Protocol` row, so it is the same id that is in the onboarding link.
- `typedRoutes` is on. Build addresses only with `protocolPath()` (task 0.1).
- The unused `stages/new` static segment wins over `[stageId]`; ids are generated, so no stage can be called `new`.
- Dialogs that other pages link to use one search parameter through nuqs: `?dialog=publish` ("Review changes" on Overview) and `?dialog=upgrade` (Edit on a schema 8 protocol). Every other dialog is local state.
- Existing pages keep their addresses.

### Consequences of `cacheComponents`

Next keeps up to three pages that the user has left in a hidden `<Activity>`: state and DOM stay, effects are cleaned up. The editor must therefore follow these rules.

- Render `StageEditorPage` content with `key={useRouter().bfcacheId}`, so Cancel followed by opening the same stage starts from the saved stage. The Next documentation describes this key as resetting on push and replace, and restoring on back and forward. Restoring a cancelled draft on Back is wrong here, so **also** drop the edit in the cleanup of a layout effect.
- The form id must be unique for each mount (`useId()`), because a hidden page still contains its form and `form={formId}` resolves the first match.
- Lease renewal, polling, gesture listeners and window key handlers start in effects and stop in their cleanup. Leaving the protocol area thereby stops renewal; the layout's cleanup also calls `releaseLease`.
- `UI/navigation/RouteFocus.tsx` finds its target with `document.querySelector`, which can return the heading of a hidden page. Task 1.3 fixes it.
- Tests use role queries, never bare test ids or `querySelector`.
- The top bar shows "Skip to the protocol menu" while an element with the id `protocol-menu` is in the document and is not in a hidden page. `TopBar.tsx` recognises a hidden page by the inline `display: none` that React sets.
- Sign out by full page load, so no hidden page of the previous user remains.

## 4. Interfaces that all groups share (task 0.1)

`F/lib/protocol-editing/viewModels.ts` (types only; serialisable):

```ts
export type SourceId = 'draft' | `v${number}`;
export type Person = { userId: string; username: string };
export type VersionSummary = {
  rowId: string; versionNumber: number; schemaVersion: number;
  publishedAt: string | null; publishedBy: string | null; note: string | null;
  isLive: boolean; stageCount: number;
  interviews: { total: number; completed: number; inProgress: number; notExported: number };
};
export type DraftSummary = {
  basedOnVersion: number | null; sequence: number; changedSincePublish: number;
  lastEditedAt: string; lastEditedBy: string | null; editor: Person | null;
};
export type ProtocolListItem = {
  lineageId: string; name: string; description: string | null;
  live: VersionSummary | null; versionCount: number; draft: DraftSummary | null;
  interviews: VersionSummary['interviews']; lastInterviewAt: string | null;
};
export type ProtocolSummary = ProtocolListItem & { versions: readonly VersionSummary[] };

export type LeaseState =
  | { status: 'connecting' }
  | { status: 'editing'; request: { person: Person; requestedAt: string } | null }
  | { status: 'following'; editor: Person; tab: 'other-user' | 'own-other-tab';
      openStageId: string | null; savedAt: string | null; canStartNow: boolean;
      requested: boolean }
  | { status: 'free' }
  | { status: 'version' };           // a published version: never editable
export type SaveState = 'saved' | 'saving' | { failed: true; retry: () => void };
export type Place =
  | { page: 'overview' | 'stages' | 'codebook' | 'resources' | 'languages' | 'summary' | 'details' }
  | { page: 'stage'; stageId: string; field?: string };
export type Issue = {
  id: string; severity: 'blocks-publishing' | 'advice';
  message: string; detail?: string; place: Place | null; dismissible: boolean;
};
export type Outcome<T> = { data: T; error: null } | { data: null; error: string };
```

`F/lib/protocol-editing/paths.ts`

```ts
export function parseSource(value: string): SourceId | null;            // null → notFound()
export function protocolPath(lineageId: string, source: SourceId, place: Place): Route;
export function newStagePath(lineageId: string, input: { type: string; at: number }): Route;
```

`F/lib/protocol-editing/client.ts`: the only module through which screens reach the server.

```ts
export type ProtocolEditingClient = {
  adapter(source: SourceId): ProtocolBuilderAdapter;   // RpcAdapter<ProtocolBuilderRpcs>
  lease: { subscribe(l: () => void): () => void; getSnapshot(): LeaseState;
           acquire(): void; release(): void; request(): Promise<Outcome<null>>;
           answer(give: boolean): Promise<Outcome<null>>; startNow(): Promise<Outcome<null>>;
           reportActivity(): void; reportOpenStage(stageId: string | null): void };
  saves: { subscribe(l: () => void): () => void; getSnapshot(): SaveState; settled(): Promise<boolean> };
  history: { subscribe(l: () => void): () => void;
             getSnapshot(): { canUndo: boolean; canRedo: boolean };
             undo(): Promise<Outcome<Place>>; redo(): Promise<Outcome<Place>> };
  timeline: { move(stageIds: readonly string[], beforeId: string | null): Promise<Outcome<null>>;
              duplicate(stageId: string): Promise<Outcome<{ stageId: string }>>;
              remove(stageId: string): Promise<Outcome<null>> };
  publish: { review(): Promise<Outcome<PublishReview>>;
             confirm(i: { reviewedSequence: number; note: string; requestId: string })
               : Promise<Outcome<{ versionNumber: number }>
                 | { data: null; error: 'draft-changed' | 'not-editor' }> };
};
export type PublishReview = {
  sequence: number; nextVersion: number; issues: readonly Issue[];
  changes: readonly ProtocolChange[]; dataChanges: readonly string[];
  basedOnOlderThanLive: { based: number; live: number } | null;
  staying: readonly { versionNumber: number; inProgress: number; completed: number }[];
};
export type ProtocolChange = {
  id: string; area: 'path' | 'stage' | 'codebook' | 'resources' | 'languages' | 'details';
  kind: 'added' | 'edited' | 'moved' | 'removed'; label: string; detail: readonly string[];
};
```

`F/lib/protocol-editing/testing/createFakeClient.ts` implements it over `createInMemoryHost` (`@codaco/protocol-builder/testing/host/createInMemoryHost`), so stories and unit tests of every group work before the server exists.

`F/app/dashboard/protocols/[lineageId]/_shell/ProtocolContext.tsx`: `useProtocol(): { summary: ProtocolSummary; source: SourceId; readOnly: boolean; readOnlyReason: string | null; client: ProtocolEditingClient; protocol: CurrentProtocol | null }`.

`F/app/dashboard/protocols/[lineageId]/_shell/PageSlots.tsx`: `useStageToolbar(slot: { history: StageHistoryStore; finish: { disabled: boolean; pending: boolean; formId: string } | null; onCancel(): void } | null): void` and `usePreviewSource(source: PreviewSource | null): void`. A page publishes; the shell draws. This is the App Router equivalent of Architect's `useActionToolbar`. Both unregister in effect cleanup, so a hidden page cannot keep its toolbar.

## 5. Components

### Reuse from `fresco-ui` without change

`SegmentedToolbar` family, `ToolbarRow`, `NavDrawer`, `Dialog` and `useDialog`, `Popover`, `Tooltip`, `DropdownMenu`, `Badge`, `Alert`, `Surface`, `Section`, `SplitButton`, `Tabs`, `SegmentedSwitcher`, `Spinner`, `DataTable`, `stages/{stageTypes,stageTypeIcons}`, `motion`, `reducedMotion`, form fields, `ButtonSizeByContainer`. Also `Pattern` from `@codaco/art`.

### Extend in `fresco-ui`

| Component                   | Change                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `typography/PageHeader.tsx` | `actions?: ReactNode`, `status?: ReactNode` beside `headerText` and `subHeaderText`                                                       |
| `navigation/RouteFocus.tsx` | choose the first target that is rendered (`checkVisibility()`), for `hasRouteFocusTarget` and `focusRouteTarget`                          |
| `dnd/useDragSource.tsx`     | Escape cancels a pointer drag, as it already cancels a keyboard drag; optional `announcements` for the English strings that are fixed now |
| `DropdownMenu.tsx`          | item parts read their context from a shared module, so `ContextMenu` can use them                                                         |

### Create in `fresco-ui`

| Component                                                                                                             | Purpose                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `canvas/usePanZoom.ts`, `canvas/spatialNavigation.ts`, `canvas/CanvasViewport.tsx`, `canvas/useCanvasZoomButtons.tsx` | section 6                                                                                                                                                                                                                          |
| `ContextMenu.tsx`, `menuItems.tsx`                                                                                    | section 7                                                                                                                                                                                                                          |
| `stages/StageBadge.tsx`                                                                                               | `{ type: string; size?: number; label?: string }`; disc in `stageTypeColorStyle(type).color`, `stageTypeIcon(type)` in its contrast colour, white ring; `aria-hidden` unless `label` is given; an unknown type gets a neutral disc |

### Move from Architect to `protocol-builder` (props only)

The number in brackets counts lines that touch Redux, wouter or Architect stores; zero means the component can move almost as it is.

| Architect source (`A/components/…`)                                                                               | New export of `@codaco/protocol-builder`                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `StageEditor/StageTitle.tsx` (0), `StageSectionOutline.tsx` (0), `useStageUndoRedo.ts` (0), `previewBlock.ts` (0) | `./screens/stage/*`                                                                                      |
| `StageEditor/walkthrough/*` (0)                                                                                   | `./screens/walkthrough/*`; content from a generated module in place of the glob in `parseWalkthrough.ts` |
| `Screens/NewStageScreen/{Interface,InterfaceList,interfaceOptions}` (0), body of `NewStageScreen.tsx` (3)         | `./screens/new-stage/*`                                                                                  |
| `Timeline/{finishStageGuards,skipDestinationGuards}.ts` (1 each, types)                                           | `@codaco/protocol-builder-core/stages/orderGuards`, because the server needs them too                    |
| `Codebook/*` (`Codebook` 6, `helpers` 6, `codebookSections` 4, `TypeSectionRows` 3, `useCodebookDeletion` 3)      | `./screens/codebook/*`                                                                                   |
| `AssetBrowser/*` (`AssetBrowser` 5, `withAssets` 5)                                                               | `./screens/resources/*`                                                                                  |
| `Localization/*` (`TranslationTable` 10, `TranslationCell` 9, `translationDrafts` 9, `useLanguageActions` 7)      | `./screens/languages/*`: the largest extraction                                                          |
| `lib/ProtocolSummary/*` (4 files touch the store)                                                                 | `./screens/summary/*`                                                                                    |
| `selectors/issues.ts`, `ProtocolIssues.tsx` (0)                                                                   | `./screens/issues/*` and pure functions over `CurrentProtocol`                                           |
| `PreviewHost/PreviewHost.tsx`, `previewRosterData.ts`, `previewStart.ts`, `ShellLanguageMessage.tsx` (0)          | `./screens/preview/*`                                                                                    |
| `NewProtocolDialog.tsx` (0)                                                                                       | `./screens/new-protocol/*`                                                                               |

`ProjectNav.tsx`, `ProjectActions.tsx`, `StageEditorNav.tsx`, `StageEditorChrome.tsx` and `StageDraftConflictDialog.tsx` stay in Architect. This extraction belongs to its own plan; the screens here mount the results and are written first against the fake client.

### Create in Fresco

| Folder                            | Components                                                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `D/_components/navigation/`       | `TopBar`, `TopBarMenu` (narrow), `SkipLink`                                                                                                                                                |
| `D/protocols/[lineageId]/_shell/` | `ProtocolWorkspace`, `ProtocolMenu`, `ProtocolMenuDrawer`, `SourceSelector`, `StageList`, `SaveStatus`, `FloatingToolbars`, `IssuesButton`, `IssueNews`, `PreviewButton`, `ReadOnlyNotice` |
| `D/protocols/_components/status/` | `StatusBadge`, `VersionChip`, `PersonMark`                                                                                                                                                 |
| other folders                     | listed with their task in section 15                                                                                                                                                       |

## 6. Move of the pedigree canvas

`UI/canvas/usePanZoom.ts` (from `IV/FamilyPedigree/usePanZoom.ts`, 702 lines):

```ts
export type PanZoomOptions = {
  viewportRef: RefObject<HTMLElement | null>;
  contentRef: RefObject<HTMLElement | null>;
  clearInsets?: () => Insets;
  limits?: { min?: number; max?: number; fitMax?: number };  // 0.3, 2.5, 1
  keepVisible?: number;                                      // 120
  /** Boxes that must not be lost from view. Default: children of the first child of the content. */
  keepBoxes?: () => readonly Box[];
  /** False when a press must not start a pan, for example on a card that can be dragged. */
  startsPan?: (target: EventTarget) => boolean;
  /** Called for every change of position that a person caused. */
  onUserMove?: () => void;
};
export function usePanZoom(options: PanZoomOptions): PanZoom;
```

`PanZoom` keeps `x`, `y`, `scale`, `centreOn`, `bringIntoView`, `zoomBy`, `fitToView`, `holdInPlace`, `contentPositionOf`, `headed`, and gains `panBy(dx: number, dy: number): void` (used for edge scrolling during a drag; it clamps) and `setView(view: View, options: { animated: boolean }): View` (opening view and remembered view). `useZoomLimits(scale, limits?)` takes the same limits. `Insets` stay physical; callers convert start and end.

`UI/canvas/CanvasViewport.tsx`:

```ts
export type CanvasViewportProps = {
  viewportRef; contentRef; panZoom: PanZoom;
  label: string;                         // was fixed: "Your family"
  contentClassName?: string;             // the pedigree passes p-40
  overlay?: ReactNode; foreground?: ReactNode;
  onKeyDown?; onBlur?; onClick?; zoomFocus?: (el: HTMLElement) => ZoomFocus;
  testId?: string;                       // the pedigree passes pedigree-canvas
  children: ReactNode;
};
export function zoomForKey(event, panZoom, focus?): boolean;
export function focusNeighbourInDirection(items, fromId, event): boolean;
```

`UI/canvas/useCanvasZoomButtons.tsx`: `useCanvasZoomButtons({ panZoom, limits?, onShowWhole, labels: { zoomOut, zoomIn, showWhole }, testIdPrefix? }): ReactElement[]`. Labels are parameters because a participant and a researcher read different text, and because existing interview messages keep their ids and translations.

`packages/interview` keeps `IV/pedigree-common/PedigreeCanvas.tsx` with `PedigreeViewport`, `ToolTip` and `usePedigreeZoomButtons` as thin wrappers. `FamilyPedigree.tsx`, `NarrativePedigreeView.tsx` and `FramingControl.tsx` import `usePanZoom` and types from `@codaco/fresco-ui/canvas/*`; no re-export is left behind. `@use-gesture/react` becomes a catalog entry and a dependency of `fresco-ui`, and leaves `packages/interview` if nothing else uses it.

**What the map needs beyond the pedigree**

| Need                                       | How                                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Show a protocol of 40 stages whole         | `limits.min` is the smaller of 0.3 and the scale that shows the whole                     |
| Open at a readable size at the first stage | `setView` after layout and `document.fonts.ready`; names are at least 12 px               |
| A mouse or pen on a card must not pan      | `startsPan: (t, pointerType) => pointerType === 'touch' \|\| !isOnGrab(t)`                |
| Pan at the edges while dragging            | `panBy` in an animation frame loop, stopped in cleanup                                    |
| Names stay readable when zoomed out        | the map writes `--map-scale` and `data-far` (below 0.65) from the `scale` motion value    |
| Return to the same place after a stage     | view kept in memory per lineage and source, in `ProtocolWorkspace`; not stored            |
| Keep position on resize                    | refit only while `onUserMove` has not been called since the last fit                      |
| Clicks                                     | the hook swallows the click that ends a drag, so cards use `onClick`, never `onPointerUp` |

## 7. `ContextMenu` for `fresco-ui`

`@base-ui/react/context-menu` exists in the installed 1.9.0, and its items are the ordinary Menu items. `fresco-ui` allows `^1.4.0` as a peer; task 1.2 must check the lowest version that has `context-menu` and raise the range if needed.

`UI/ContextMenu.tsx` exports only what callers use: `ContextMenu` (Root), `ContextMenuTrigger`, `ContextMenuContent`, `openContextMenuAt`. Items, separators, labels and submenus come from `DropdownMenu`: a caller imports `DropdownMenuItem` from its own module. The context that these parts read moves to the private `UI/menuItems.tsx`.

```ts
export function ContextMenu(p: { onOpenChange?: (open: boolean, d: ChangeDetails) => void; disabled?: boolean; children }): ReactNode;
export function ContextMenuTrigger(p: ComponentProps<typeof BaseContextMenu.Trigger>): ReactNode;
export function ContextMenuContent(p: { 'aria-label': string; finalFocus?; children }): ReactNode;
export function openContextMenuAt(element: Element, at?: 'below-start' | 'middle'): void;
```

- Right click and long press open it (Base UI). A browser sends `contextmenu` for Shift+F10 and the Menu key on Windows and Linux, but macOS has no such key, so the map also handles Shift+F10 itself through `openContextMenuAt`.
- A long press arrives without a `contextmenu` event. The target must be found in `onTouchStartCapture` too, as in `MOCK/canvas-menu.tsx`.
- Focus returns to the element that was pressed. Shift+right click in Firefox always shows the browser menu; that is accepted.
- Every action in a context menu must also exist elsewhere for touch and speech users: each card has a visible "More actions" button on focus, on hover and on touch screens, which opens the same menu.

## 8. The stages map

One pure function is the only reader of `stages`:

```ts
// F/lib/protocol-editing/map/mapItems.ts
export type MapLink = { to: string | 'next' | 'end'; name?: string; when?: RuleSet };
export type MapItem =
  | { kind: 'stage'; id: string; type: string; label: LocalizedText; finish?: FinishOutcome; links: MapLink[] }
  | { kind: 'decision'; id: string; guards?: string; links: MapLink[] }
  | { kind: 'group'; id: string; label: LocalizedText; items: MapItem[]; links: MapLink[] };
export function mapItems(protocol: CurrentProtocol): MapItem[];
```

A stage with skip logic becomes `{ kind: 'decision', id: 'skip:<stageId>', guards: stageId }` followed by the stage. A `SKIP` action links the match to the skip destination or to the item after the stage; a `SHOW` action links the match to the stage and the other outcome past it. `group` and free decisions stay in the type and the layout, because the drawing code of the mock already supports them, but no code creates them and no menu offers them.

`F/lib/protocol-editing/map/layout.ts`: `layOut(items: MapItem[], metrics: MapMetrics): MapDrawing`, taken from `MOCK/canvas-layout.ts` (`drawing`), column direction only. `StageList`, `ComparePage` and the menu count also read `mapItems`.

**Interaction**

| Input                                            | Result                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Click, Enter                                     | opens the stage (Edit, or View when read only)                                                                                             |
| Drag a card with a mouse or pen                  | drop places on lines; edges pan; Escape cancels                                                                                            |
| Swipe with a finger, also on a card              | moves the map; Move… in the menu moves a stage                                                                                             |
| Click or Enter on the plus button of a line      | "Select an interface type" for that place                                                                                                  |
| Right click, long press, Shift+F10, More actions | menu: Edit stage / View stage, Preview from this stage, Duplicate, Move…, Skip this stage when…, Insert before, Insert after, Delete stage |
| Same on a skip decision                          | Edit skip logic, Remove skip logic                                                                                                         |
| Arrow keys                                       | nearest item or plus button (`nearestInDirection`)                                                                                         |
| Home, End, Page Up, Page Down                    | first, last, one screen                                                                                                                    |
| `+`, `-`, `0`                                    | zoom in, zoom out, show whole                                                                                                              |
| Ctrl+D or Move…                                  | keyboard move: arrows choose a place, Enter places, Escape cancels                                                                         |
| Delete                                           | asks to delete                                                                                                                             |

"Preview from this stage" is an addition of the approved mock; the specification names preview from Stages and from the open stage only. It uses the same hand-off with another `startStage`, so it is kept.

"Edit skip logic" opens the stage at its skip logic section (`Place.field`). The mock's own `SkipDialog` is **not** built: it would be a second editor for the same rules.

Selecting several stages (Shift+drag in the mock) is not in the specification and is left out. `timeline.move` accepts several ids, so it can be added later.

Order rules come from `orderGuards` and are checked before a drop place is offered and again on the server: a skip destination stays after its source and cannot be deleted; the last finish stage cannot be deleted; finish stages stay together at the end; a Family Pedigree stage that a Narrative Pedigree stage uses cannot be deleted.

**Accessibility.** The canvas is a labelled region. Items are an ordered list in DOM order that equals reading order, with one tab stop (roving `tabIndex`). The name of a card is its label, its type and its finish outcome, and its description lists the paths ("Skipped when consent is No"). Lines are `aria-hidden`. Moves are announced once ("Moved Consent to after Welcome.") through one polite live region that the map owns.

## 9. Shell

Values come from `MOCK/shell.tsx` and `MOCK/shell-top.tsx`.

- **Top bar**: full width, `h-12`, rounded, purple. Dashboard, Protocols, Participants, Interviews; at the end Settings, language, Sign out. `aria-current="page"` on the exact page, `"true"` inside a section. Labels become icons in steps when they do not fit; below 768 px, or when the last step does not fit, one "Menu" button opens the links. It replaces `NavigationBar.tsx` and `MobileNavDrawer.tsx`.
- **Panel**: `fixed`, top 4.5rem, bottom 1rem, start 1rem, width 18rem (16rem below 1280 px), always expanded. Below 1024 px it is a drawer that a full-width button opens; the button shows the protocol name and the draft or version.
- **Panel order**: art strip, name, `SourceSelector`, save state or the follower note, sections, stage list while a stage is open, issues button, Preview with settings, Publish / Ask to edit / Edit from this version.
- At a window height of 800 px or less the strip, gaps and controls get smaller. Only the section list scrolls; the foot is always visible.
- **Floating toolbars**: bottom start Undo and Redo (draft only; while a stage is open they act on the stage); bottom end Cancel and Finished Editing while a stage is open; bottom end zoom buttons on the map. Hidden in print. Finished Editing stays visible and disabled when nothing changed, with the reason, so that the toolbar does not move.
- **Clearance**: pages other than the map have `pb-24`. The stage page sets `hostBarsStyle({ top, bottom })` and matching scroll padding on the dashboard scroller, and is wrapped in `ButtonSizeByContainer`. Limit that wrapper to `ProtocolWorkspace`: at Fresco's root it would shrink buttons on existing pages.
- **`F/styles/globals.css`** must import `@codaco/protocol-builder/styles.css` after the fresco-ui import and add its `src` as a Tailwind source. Without it the stage form collapses to one narrow column at every width.
- Never use `100vh`; the existing scroller is `h-dvh`. The map page fills `calc(100dvh - var(--top-bar-height))` and does not scroll.

## 10. Leaving a page

Next has no route blocker. The only official hook is `onNavigate` on `<Link>`, which can call `preventDefault()`; it does not run for clicks with a modifier key, for external links or for downloads. The guard therefore has four entrances and one decision.

`F/components/navigation/LeaveGuard.tsx`

```ts
export type LeaveCheck = { hasUnsaved: () => boolean; ask: () => Promise<boolean>; discard?: () => void };
export function LeaveGuardProvider(p: { children: ReactNode }): ReactNode;   // in D/layout.tsx
export function useLeaveCheck(check: LeaveCheck): void;                      // asked at the moment of leaving
export function useGuardedRouter(): { push(to: Route): Promise<boolean>; replace(to: Route): Promise<boolean> };
export function useLeavePermission(): () => Promise<boolean>;                // for sign out
```

`F/components/navigation/GuardedLink.tsx`: `next/link` with `onNavigate`. `F/components/Link.tsx`, the top bar and the protocol menu use it.

1. **Links**: `onNavigate` prevents the navigation if a check has unsaved work, asks, then calls `router.push`.
2. **Code**: `useGuardedRouter` in everything under `D/`. `router.refresh()` is not a departure and stays as it is. The same applies to a change of language, which only refreshes the page and keeps what was typed.
3. **Back and Forward** (the algorithm is not obvious):
   - When the first check reports unsaved work, push one copy of the current history entry (`history.pushState(history.state, '', location.href)`). The number of copies is never more than one.
   - `popstate` on the copy means that the user pressed Back. The address has not changed, so Next shows the same page. Ask. "Keep editing" pushes the copy again. "Discard" calls `history.back()` once more with the guard off.
   - When work is saved or discarded in another way, replace the copy by the real destination: use `router.replace` for the next navigation, not `push`.
   - Accepted limits: Forward history is lost once a stage has unsaved changes, and a jump of several entries from the history menu passes the guard. In that case the draft of the stage is lost, but no saved work.
4. **Unload**: `beforeunload` only while a check has unsaved work.

What registers a check: an open stage (`hasUnsaved` from its form), every protocol-builder dialog through `dialogDraftRegistrar`, the translation table, the name and description fields in Details, the publish dialog when a note was typed, and creation dialogs. While `saves` is `saving`, leaving waits for `settled()`; if it fails, the dialog says which change is not saved and offers "Try again" and "Leave without saving".

Dialog: "Discard unsaved stage changes?" with "Keep editing" (default focus) and "Discard changes and leave".

Losing the lease is not leaving: the stage becomes read only at once and its unsaved changes are kept (`TakenOverPage`).

## 11. Preview

- `PreviewButton` calls `window.open('/preview', '_blank', 'popup,width=1280,height=800')` synchronously in the click, then waits for `preview:ready` and posts the payload. No `noopener`: the hand-off needs `window.opener`. Both sides check `event.origin` and `event.source`.
- `PreviewSource = { label: string; startStageId: string; read(): Promise<CurrentProtocol | { blocked: string }> }`. For an open stage, `read` waits for the stage check of the shown draft (`previewBlockOf`). The payload has no file bytes: `PreviewWindow` resolves assets by URL. It adds `lineageId` and `source`, for the asset list.
- Header: "Preview", "Draft of version 4", "Start again", "Close preview"; note "This preview uses example data. Nothing that you enter here is saved." Then `Shell` from `@codaco/interview` with a payload created in memory.
- `onSync` and `onFinish` do nothing. No request is sent to `/api/interviews`. This is asserted in a test.
- Reload: the window asks the opener for the payload again. If the opener has gone, it says "This preview has ended. Open it again from the protocol." with a link.
- A version with schema 8 is previewed by the schema 8 runtime. If that needs more than passing the payload to `app/(interview)/v8`'s client, preview is unavailable for it, with the reason. **Open point for the data plan.**
- Settings popover, stored per browser: "Generate example attributes for all entities" (on), "Generate example entities" (off; on and fixed while the first is on; hidden for the first stage), "Respect skip logic" (off). Blocked reasons come from Architect.
- Followers and readers of a version can preview.

## 12. Setup wizard and first run

- Step 3 changes from "Upload Protocol" to "Add a protocol". `UploadProtocol.tsx` is replaced by `AddProtocol.tsx`, which contains `FirstRun`. Four choices: Create a new protocol, Start from a template, Explore the sample protocol, Import a protocol.
- The wizard does not open the editor, because `completeSetup` runs in step 4. A created protocol is listed in step 3 as "Draft" with "You can edit it when setup is complete." Continue is always available.
- `(setup)` pages have no `D/layout.tsx`, so `FirstRun` must not need the leave guard, the export provider or the top bar. It takes `onCreated(lineageId)`; the protocols page navigates, the wizard adds a row.
- Storage is configured in step 2, but its missing state must still be handled: the sample and Transnational Networks are disabled with "This protocol contains files. Set up file storage first."
- Two existing import faults are fixed with this work: `ProtocolImportDropzone.tsx:70,82,89-97`, and the old toast that stays after a retry (`useProtocolImport.tsx:300-302`).

## 13. English copy, right-to-left and accessibility rules

**Copy**

- Invoke `writing-user-facing-text` before the first message in each task. English only. New messages use `defineMessages` with id `fresco.<area>.<key>` and a description. Moved messages follow the approved script: a translation is transferred only where the English is identical.
- Fixed terms: Live, Draft, Earlier version, Publish, "Use for new interviews", "Ask to edit", "Finished Editing", "Edit from this version", "Discard draft", "Load a corrected file". Buttons name the action ("Delete protocol and 41 interviews").
- Counts use ICU plurals. Never build a sentence from parts; the mock does this in several places (`counted(issues)`, `${first} is editing…`).
- Use the full user name in messages. The mock takes the first word of a name, which is wrong for many names.
- Correct the delete-stage text of the mock ("…while this protocol remains open"): undo survives a reload but ends when another person starts to edit. Use "You can restore it with Undo until you stop editing this protocol."
- Never "stage 4 of 15". Progress is a percentage.

**Right to left**

- Logical classes only. The map lays out in `x` from the start edge and mirrors once in `layOut` (`direction` from `useDirection`, which `LocaleDirectionProvider` feeds), because transforms are physical.
- Mirror `Undo2`, `Redo2`, arrows and chevrons; do not mirror the play, check or lock glyphs. Arrow keys on the map are physical; Insert before and after are logical.
- Names of protocols, stages and people are wrapped in `<bdi>` or `dir="auto"`, with `lang` when the language of a stage name differs.
- Every story runs in the `mirror` lane already; map and shell stories must not opt out.

**Accessibility**

- Landmarks: `header` > `nav` "Fresco"; `aside` with the protocol name > `nav` "Sections"; one `main id="main-content"`; `toolbar` "Undo and redo", "Close the stage", "Zoom". Two skip links: to the content and to the protocol menu.
- Focus after navigation goes to the `h1` (`routeFocusTargetProps`), including the hidden one on Stages. `D/layout.tsx` mounts `RouteFocus` (task 2.1), and `PageHeader` marks its heading. A page without `PageHeader` must mark its own `h1`, in a client component, because `RouteFocus.tsx` is a client module. Focus stays on a control that is still on the page, such as a link in the top bar; the new heading is announced in every case.
- Undo moves to the page with the result and announces what was undone.
- Live messages: issue count changes but not the opening count; saved changes of another person are not announced one by one; a request to edit is an `alertdialog` that does not steal focus from a text field (`aria-live="assertive"`, focus only on user action).
- Unavailable controls stay focusable with `aria-disabled` and a tooltip with the reason.
- Targets are at least 24 px at every zoom level on the map. Below that size the card itself is the only target, and the plus button is reached by menu or keyboard.
- White on sea-green is 2.28:1. "Live" uses dark text on a tint, not white on a solid fill.
- Change the Storybook a11y setting from `todo` to `error` for the new stories.

## 14. Differences between the mock and what must be built

| Mock                                                                                                          | Build                                                                          |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Keyboard undo for the protocol on the map                                                                     | removed; buttons only                                                          |
| `SkipDialog`, `DecisionDialog`, `GroupDialog`                                                                 | not built                                                                      |
| Multiple selection                                                                                            | not built                                                                      |
| Fixed sidebar offsets in rem                                                                                  | the top bar publishes its height as `--top-bar-height`                         |
| `useNarrow` reads `matchMedia` in render                                                                      | CSS breakpoints; JavaScript only for the drawer, to avoid a hydration mismatch |
| Screens with older navigation (`library`, `protocol`, `editing`, `together`, `data`, `languages`, `codebook`) | content kept, layout of variation 3                                            |
| Interview screens list protocol names                                                                         | one row for each lineage, versions below it                                    |

## 15. Plan

Each group owns its files. **Files with one owner only**: `F/package.json`, `F/next.config.ts`, `F/styles/globals.css`, `D/layout.tsx` (group 0, then group 2 for the bar), every `package.json` and the lockfile (group 0), `F/src/locales/en.json` and package catalogs (group 9 runs `i18n:extract` once at the end). A task that needs another group's file asks for a prop. Paths starting with `_` are relative to `D/protocols/[lineageId]/`.

Order: **0 → {1, 2, 3, 4, 5, 6, 7, 8} → 9.** Inside the parallel set, 3 waits for 1.1 and 1.2 at integration only; until then it uses its own stories. 4 waits for the extraction plan.

### Group 0. Foundation (one agent, first)

**0.1 Shared interfaces**

- Create: `F/lib/protocol-editing/{viewModels,paths,client}.ts`, `F/lib/protocol-editing/testing/createFakeClient.ts`, `F/lib/protocol-editing/__tests__/paths.test.ts`.
- Interfaces: section 4.
- Tests: `parseSource` accepts `draft`, `v1`, `v12`, and returns null for `v0`, `v01`, `v-1`, `V1`, `''`; `protocolPath` encodes ids and appends the field as a hash; the fake client denies a write while following; `history.undo()` returns the place of the undone change.

**0.2 Dependencies and styles**

- Change: `F/package.json` (`@codaco/protocol-builder`, `protocol-builder-core`, `protocols`, `art`, `interface-images`, all `workspace:^`), `F/next.config.ts` (`transpilePackages`), `F/styles/globals.css`, `pnpm-workspace.yaml` (`@use-gesture/react` in the catalog), `UI/../package.json`.
- Test: a story renders a two-column `StageEditor` at 1280 px and its section list is beside the form (compare bounding boxes).

**0.3 Proofs before the rest** (throw-away page, deleted afterwards)

- `StageEditor` in a client component under `next build` with the React Compiler; `ssr: false` in `next/dynamic` if server rendering fails.
- `bfcacheId` gives a fresh stage after Cancel and reopen, and hidden forms do not receive Finished Editing.
- The history copy of section 10 survives Next's own `popstate` handler: Back asks once, "Keep editing" keeps the typed text, "Discard" arrives at the previous page, in Chromium, Firefox and WebKit.
- Stop and report if one of these fails: sections 3 and 10 depend on them.

### Group 1. `fresco-ui` and the pedigree (three agents: 1.1, 1.2, 1.3)

**1.1 Canvas**

- Create: `UI/canvas/{usePanZoom.ts,spatialNavigation.ts,CanvasViewport.tsx,useCanvasZoomButtons.tsx,Canvas.stories.tsx}`, `UI/canvas/__tests__/*` (moved from `IV/FamilyPedigree/__tests__/{usePanZoom.test.ts,usePanZoom.motion.test.tsx,spatialNavigation.test.ts}`).
- Change: `IV/pedigree-common/PedigreeCanvas.tsx`, `IV/FamilyPedigree/FamilyPedigree.tsx`, `IV/FamilyPedigree/components/FramingControl.tsx`, `IV/NarrativePedigree/components/NarrativePedigreeView.tsx`. Delete the two moved sources.
- Interfaces: section 6.
- Tests: moved tests pass with only their imports changed; `limits` clamps wheel, pinch, buttons and `fitToView`; `startsPan` returning false leaves `x` and `y` unchanged and the click arrives; `panBy` cannot move all `keepBoxes` out of view; `onUserMove` is called for a drag and the wheel but not for `centreOn`; the pedigree region is still named "Your family" with test id `pedigree-canvas`. Existing Family and Narrative Pedigree units and e2e baselines are unchanged: a changed baseline is a fault, not an update.
- Stories: Default, Large content, Right to left, Reduced motion.

**1.2 Context menu and dragging**

- Create: `UI/{ContextMenu.tsx,menuItems.tsx,ContextMenu.stories.tsx,ContextMenu.test.tsx}`. Change: `UI/DropdownMenu.tsx`, `UI/dnd/useDragSource.tsx` and its test.
- Interfaces: section 7; `useDragSource({ …, announcements?: DragAnnouncements })`.
- Tests: right click opens at the pointer and `openContextMenuAt` opens from the keyboard; Escape closes and focus returns to the pressed element; arrow keys and typing move between items; a submenu opens to the left in right-to-left; `DropdownMenu` tests are unchanged; Escape during a pointer drag calls `onDragEnd({ cancelled: true, droppedOnTarget: false })` and the next click is not swallowed.

**1.3 Small parts**

- Create: `UI/stages/StageBadge.tsx` with story and test. Change: `UI/typography/PageHeader.tsx`, `UI/navigation/RouteFocus.tsx`, their stories and tests.
- Tests: the badge uses exactly `stageTypeColorStyle(type)` for each entry of `STAGE_TYPES`; an unknown type does not throw; `focusRouteTarget` skips a heading inside `display: none` and focuses the visible one.
- After 1.1 to 1.3, one agent runs `pnpm --filter @codaco/fresco-ui sync-exports` once.

### Group 2. Shell (one agent)

**2.1 Top bar and layout**

- Create: `D/_components/navigation/{TopBar,TopBarMenu,SkipLink}.tsx`, story, test. Change: `D/layout.tsx`. Delete: `NavigationBar.tsx`, `MobileNavDrawer.tsx`; move the hydration test.
- Interface: `TopBar(): ReactNode` (reads the pathname itself); sets `--top-bar-height`.
- Tests: `/dashboard/protocols/x/draft/stages` marks Protocols with `aria-current="true"`; `/dashboard/protocols` with `"page"`; the hydration test still passes; at 1024 px with German labels no control overlaps or is cut.

**2.2 Leave guard**

- Create: `F/components/navigation/{LeaveGuard,GuardedLink}.tsx`, tests. Change: `F/components/Link.tsx`.
- Interface: section 10.
- Tests: a clean page navigates without a dialog; with unsaved work a link, `push` and Back each ask exactly once; "Keep editing" leaves the address and typed text; the check is read when leaving, not when registering; `beforeunload` is prevented only while there is unsaved work; a check that unmounts no longer asks.

**2.3 Protocol workspace**

- Create: `page.tsx`, `[source]/layout.tsx`, `[source]/loading.tsx`, and all of `_shell/` (section 5); `D/protocols/_components/status/*`.
- Interfaces: `useProtocol`, `useStageToolbar`, `usePreviewSource`; `StatusBadge({ status: 'live' | 'draft' | 'earlier' | 'editing' | 'older-schema'; person?; schema? })`; `VersionChip({ version, neutral? })`; `PersonMark({ person })`; `ProtocolMenu({ children slots: issues, preview, primaryAction })`, so groups 5, 6 and 7 supply those without editing the menu.
- Tests: an unknown source or id gives not found; `v2` shows no undo toolbar, no issues button and "Edit from this version"; a follower sees the full user name and "Ask to edit"; Undo calls the stage history while a stage is open and the protocol history otherwise; after protocol undo the router is at the returned place; the opening issue count is not announced and a change is; the chip is named "Version 3"; the stage list brings the open stage into view; below 1024 px the drawer closes after navigation; at 1280 × 640 the foot is in the window; the real `aside` is beside `main`, not inside it; "Skip to the protocol menu" moves focus to the `aside` (`id="protocol-menu"`, `tabIndex={-1}`) and, below 1024 px, to the button that opens the drawer; the link is gone after leaving the protocol.
- Stories: Draft, Follower, Version, Stage open, 60 stages, Long names, Phone, No issues.

### Group 3. Map (one agent; two if `mapItems` and `layOut` go to a second)

**3.1 Pure functions**

- Create: `F/lib/protocol-editing/map/{mapItems,layout,places}.ts` and tests.
- Interface: section 8; `placesFor(items, ids): { beforeId: string | null; allowed: boolean; reason?: OrderGuardReason }[]`.
- Tests: SKIP and SHOW produce opposite links; a destination that is `finish` or missing is handled; no nodes overlap and every line starts and ends on a node, for the nine templates and the sample; the right-to-left drawing is the exact mirror; `placesFor` agrees with `orderGuards` for every stage and place of the templates; a search finds no other reader of `.stages` below `[source]/stages`.

**3.2 Canvas and page**

- Create: `[source]/stages/page.tsx`, `_stages/{StagesPage,StagesMap,StageCard,SkipDecision,AddStageButton,MapMenu,DeleteStageDialog,useMapDrag,useMapKeys,useMapView}.tsx`, stories.
- Uses: 1.1, 1.2, 1.3, `client.timeline`, `StageTypeImage`.
- Tests: every row of the interaction table; a drag that ends where it started writes nothing; a refused place says why; a failed move returns the card and shows an error; the picture is fully inside its frame (`object-contain`, natural ratio); read only shows "View stage" and no plus buttons; an empty protocol shows "Add the first stage"; after closing a stage the map has the same view and focus is on that card; a change by another person does not move the view.
- Stories: Today, Branching, Long, Read only, Empty, Dragging, Zoomed out, Phone.

### Group 4. Protocol pages (one agent each for 4.1, 4.2, 4.3; after the extraction)

**4.1 Stage editor and interface chooser**

- Create: `[source]/stages/{[stageId],new}/page.tsx`, `_stage/{StageEditorPage,StageOutlineColumn,NewStageDialog,StageNotFound,UnsavedStageDialog}.tsx`.
- Uses: `StageEditor` with `target`, `header`, `formId`, `onSaved`; `ProtocolBuilder dialogDraftRegistrar`; `useStageToolbar`; `useLeaveCheck`.
- Tests: Finished Editing saves once and returns to the map; Cancel without changes does not ask; Cancel, then open again shows saved values; Ctrl+Z in a text field undoes text and elsewhere the stage; Publish is absent while a stage is open; a deleted stage gives "Stage not found"; a stage lost to another editor becomes read only with its text still on screen; choosing another stage in the menu asks first; the heading is the stage name and there is no "of 15".

**4.2 Codebook, Resources, Details**

- Create: `[source]/{codebook,resources,details}/page.tsx`, `_pages/{CodebookPage,ResourcesPage,DetailsPage}.tsx`.
- Tests: in read only, the controls that add, edit or delete stay visible and focusable but are disabled with the reason, and opening still works; deleting a type that is used lists the places; a file upload sends no bytes to the RPC route; without storage, "Add" is disabled with the reason; an API key value is not in the document that the page receives; the name accepts 100 graphemes and refuses an empty value; the experimental features switch saves as one change.

**4.3 Languages and Summary**

- Create: `[source]/{languages,summary}/page.tsx`, `_pages/{LanguagesPage,SummaryPage}.tsx`.
- Tests: the table saves changes to several sections as one change and one undo step; closing with unsaved cells asks; removing a language names what is removed; Print hides the shell (print styles) and the first sheet starts at the top.

### Group 5. Versions and publishing (one agent)

- Create: `[source]/{overview,compare}/page.tsx`, `_versions/{OverviewPage,VersionRow,ParticipantLinks,DiscardDraftDialog,ComparePage,ChangeList,PublishDialog,PublishRefused,UseForNewInterviewsDialog}.tsx`.
- Interfaces: `PublishDialog({ open, onOpenChange })`; `ChangeList({ changes })`, used by Compare and Publish.
- Tests: blocking problems and advice are in separate groups and each opens its place; a second click on Publish sends the same `requestId`; `draft-changed` keeps the note and shows the new review; no changes shows "No changes to publish"; the warning appears when the base is older than the live version; per-version interview counts are shown; the dialog says "You are no longer editing" when the lease goes; Compare matches by id and shows Moved apart from Edited; "Use for new interviews" names the version and says that existing interviews do not change; the participant link does not change after publishing; Overview downloads every version, and downloads the draft when `downloadRefusal` allows it or else lists the reasons (the list of protocols offers only the live version).

### Group 6. Two people and issues (one agent)

- Create: `_together/{FollowerNote,EditRequestDialog,TakenOverPage,OwnOtherTabNotice}.tsx`, `_issues/{IssuesPopover,useIssues}.tsx`.
- Interfaces: `useIssues(): { issues: readonly Issue[]; dismiss(id): void }` (used by 2.3 and 5); `EditRequestDialog()` mounted by the workspace.
- Tests: a request shows "Save and hand over" and "Keep editing"; hand-over waits for `settled()`; focus stays in the text field when a request arrives; "Start editing" appears for the follower when `canStartNow`; own second tab shows "Edit here instead"; TakenOver offers Restore, Download a copy and Discard; Restore needs the lease again; an issue of the open stage moves focus to its control; other problems open their page through the leave guard; no issues means no button.

### Group 7. Preview (one agent)

- Create: `F/app/(preview)/{layout.tsx,preview/page.tsx}`, `F/components/preview/{PreviewWindow,PreviewSettings,previewMessages,openPreview}.tsx`.
- Interfaces: `openPreview(source: PreviewSource, settings: PreviewSettings): Promise<'delivered' | 'popup-blocked' | 'closed' | { blocked: string }>`.
- Tests: a message from another origin or window is ignored; the unsaved name of the open stage is shown; no request to `/api/interviews` or a server action after a finished preview; a blocked pop-up gives a message with instructions; reload receives the payload again; a signed-out visitor is sent to sign in; the three settings reach the payload.

### Group 8. Library and other Fresco pages (three agents: 8.1, 8.2, 8.3)

**8.1 Protocols list, creation, import, first run, setup**

- Create: `D/protocols/_components/{ProtocolsList,ProtocolRow,ProtocolRowMenu,FirstRun,NewProtocolDialog,ImportMatchDialog,ImportProblemsDialog}.tsx`, `D/protocols/templates/{page.tsx,_components/TemplateGallery.tsx}`, `F/app/(blobs)/(setup)/_components/OnboardSteps/AddProtocol.tsx`.
- Change: `D/protocols/page.tsx`, `DeleteProtocolsDialog.tsx` (lineage id, per-version counts), `F/components/ProtocolImport/*`, `F/hooks/useProtocolImport.tsx`, `Setup.tsx`. Delete: `ProtocolsTable/*`, `UploadProtocol.tsx`.
- Interface: `FirstRun({ storageReady: boolean; onCreated(lineageId: string): void })`.
- Tests: two versions are one row; deletion sends the lineage id and states totals, not exported, in progress, current editor and unpublished changes; a matching file says "Already here", a resembling file asks for next version or separate protocol; a file with missing resources becomes a draft with a list; retry removes the old notice; without storage two choices are disabled with the reason and eight templates work; the wizard reaches step 4 with and without a protocol.
- After `PB/issues` (B1) is merged: `ImportProblemsDialog` describes the content problems of an imported draft with `describeProtocolProblems`, in place of a count with technical details. `useProtocolImport` passes `validatedProtocol` to the dialog with the problems, because the paths of the problems refer to that document (a schema 8 file never has content problems). Add a story and a test.

**8.2 Schema upgrade**

- Create: `D/protocols/_components/upgrade/{UpgradeDialog,UpgradeProgress,UpgradeRefused,OptionValueChanges}.tsx`.
- Interface: `UpgradeDialog({ lineageId, fromVersion, open, onOpenChange, onCreated(): void })`.
- Tests: nothing is written before confirmation; the language has no default and is required; option values are shown as old and new; a failed data file can be retried alone; each of the three refusals offers "Download this version" and "Load a corrected file"; interviews of the old version stay unchanged.

**8.3 Dashboard, activity, interviews, participants, settings**

- Create: `D/activity/page.tsx`, `D/_components/{AttentionList,LiveProtocolsList}.tsx`, `D/_components/ProtocolVersionFilter.tsx`.
- Change: `D/page.tsx`, `InterviewsTable/{Columns.tsx,buildInterviewWhere.ts,searchParams.ts}`, `ExportOptionsView.tsx`, `ExportCSVInterviewURLs.tsx`, `GenerateInterviewURLs.tsx`, `ParticipantsTable/*`, `RecruitmentTestSection.tsx`, `SyntheticInterviewDataSection.tsx`, `ActivityFeed/{types,utils,messages}.ts`, `F/i18n/activityDetails.ts`.
- Interface: `ProtocolVersionFilter({ value: readonly { lineageId: string; versions: readonly number[] | 'all' }[]; onChange })`.
- Tests: every protocol picker lists a lineage once (one test for each of the four pickers); the filter selects all versions of a protocol, including later ones, with `'all'`; the Version column shows schema 8 rows; export can leave out test interviews and include each version's file; when `excludedIds` in the result of `runBatchedExport` is not empty, the interface states how many test interviews were left out, and an export that leaves out every selected interview says so and does not report a successful export; old activity entries still render; progress is a percentage.

### Group 9. Integration (one agent, last)

**9.1 End-to-end suite** (new)

- Create: `F/e2e/{playwright.config.ts,tsconfig.json,global-setup.ts,fixtures/{app,db,protocols}.ts,pageobjects/{ProtocolShell,StagesMap,StageEditor,PublishDialog}.ts,scripts/run.sh,specs/*.spec.ts}`. Change: `F/package.json` scripts `test:e2e`, `test:e2e:native`, `test:e2e:headed`, `W/turbo.json`, `F/knip.config.ts`, `.github/workflows/ci-and-release.yml` (read the `ci-and-e2e-policy` skill first).
- Model: `W/apps/architect/e2e` and its `run.sh` with the pinned Playwright image. One `next build`; Postgres and object storage in containers on free ports chosen at run time (never 3940, 3950 or 55439); one server; a fresh protocol for each test; specs that change installation settings run in series. Two people are two browser contexts. Lease expiry is tested by changing the row's expiry in the test database, so production code needs no test setting.
- Specs and their main assertions:
  1. `first-run`: setup to a created protocol, then the dashboard. Create the sample protocol and the Transnational Networks template too, open each draft from the list, and check that their files can be read from the object storage. Unit tests replace the storage client, so this is the first check with real S3 storage. UploadThing needs an account and must be checked by hand before the release.
  2. `edit-and-publish`: add, move, duplicate and delete stages by pointer and by keyboard; publish; the participant link opens version 2; an interview that was in progress resumes on version 1.
  3. `leave`: link, Back, reload and sign out with an unsaved stage. Run this spec in Chromium, Firefox and WebKit. Task 1.11 did not prove Back in Firefox; the plan lists the cases under "Checks that were left open during the work".
  4. `undo`: undo after a reload; not after hand-over.
  5. `two-people`: follow, request, hand over, expiry, second tab. Tasks 3.2 and 5.5 were done at the same time, so the pages of 5.5 have been tested only with the fake client. This spec tests Review Focus 1 and 2 of the main plan with the real client and the database:
     - Expiry: the first person types in a stage and goes offline, the lease expires, and the second person starts editing and saves the same stage. When the first person is online again, the stage is read only, the saved stage is unchanged, and the unsaved text can be copied, downloaded and discarded. After the second person stops editing and the first person starts again, "Restore my changes" puts the text back.
     - Deleted protocol: the second person deletes the protocol while the first has unsaved text in a stage. The first person sees "This protocol was deleted" and no error page, and the downloaded copy contains the text.
     - Removed stage: the second person removes the stage in which the first has unsaved text. The text stays on the page and in the downloaded copy, also after the second person undoes the removal.

     It also contains the cases of `proof-editor.md` task 6:
     - An edit is saved and is still there after a reload.
     - The follower's list of stages and open stage both change after the editor saves.
     - The follower sends no polling request after leaving the protocol, and polls again on return.
     - A change that was made while the follower was offline arrives when the follower is online again.
     - The same journey passes on the standalone server (`.next/standalone`), which is what the Docker image runs.

  6. `upgrade`: schema 8 to a draft, and one refusal of each form.
  7. `import-export`: an import whose files are read back from the object storage, match, resemblance, missing files, archive with `protocols.csv`. Export once with the default choices and once with "Include protocol files" turned on in the dialog, and read the downloaded archives: only the second contains the `.netcanvas` file of each version.
  8. `versions`: read only, compare, use for new interviews, delete with counts.
  9. `preview`: unsaved stage, no interview row in the database.
  10. `accessibility`: axe on each route; the whole of `edit-and-publish` with the keyboard only.
  11. `rtl` in Arabic, and `@visual`: branching map, stage editor, protocols, publish at 1440, 1024 and 390 px. At 1440 px the stage form is wider than 800 px; until then two stories check this at 1280 and 1440 px.
- Prove each negative assertion by breaking the behaviour once (`writing-an-oracle-that-can-fail`).

**9.2 Release test, messages, changesets**

- Create: `F/release-test/scripts/{editing-lane,editing-contract}.mjs` in the form of `migration-lane.mjs` and `migration-contract.mjs`. Change: `lanes.mjs`, `fresco-driver.mjs`. Update `AGENT_NOTES.md`, whose upload instructions name the old table.
- Run `i18n:extract` for Fresco, fresco-ui, protocol-builder, interview and Architect. Missing translations are expected. Do not stamp.
- Changesets, normal lane: `@codaco/fresco-ui` minor, `@codaco/interview` patch, Fresco minor, Architect patch for the extraction. A separate Documentation changeset if pages change.
- Assess Interview and Architect visual baselines by comparing first; none should change from tasks 1.1 to 1.3.

## 16. Risks and open points

1. **Back button guard**: the history copy is not a documented Next feature. Fallback if 0.3 fails: keep the unsaved stage in memory for the lineage and offer "Restore my changes" on return, with the component of `TakenOverPage`.
2. **`protocol-builder` contains no `'use client'` directive**: import it only from Fresco files that have one.
3. **Languages** is the largest extraction (about 6,000 lines, ten files bound to the store). It should start first in the extraction plan.
4. **Build memory on Netlify**: the editor, the interview runtime and the schema 8 runtime are in one build. Load `ProtocolWorkspace` content and `PreviewWindow` with `next/dynamic`, and measure in 0.3.
5. **Private packages**: the stories and tests here work without the vendoring step, but no release can be made without it.
6. **Preview of a schema 8 version** and **who may see API key values during preview** (the Geospatial map needs the real token) need an answer from the data plan.
7. The new top bar changes every existing Fresco page. Chromatic will show a difference on each dashboard story; this is expected and should be accepted together, after 2.1.
