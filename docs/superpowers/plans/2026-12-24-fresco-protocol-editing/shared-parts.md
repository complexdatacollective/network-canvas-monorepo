# Shared parts: what leaves Architect so that Fresco can edit protocols

Source: worktree `<repository>` (HEAD `8fbaf77124`, which is PR 2801 at `b22cdb9717` plus the design document). Paths below are relative to it. `A/` means `apps/architect/src/`, `PB/` means `packages/protocol-builder/src/`, `CORE/` means `packages/protocol-builder-core/src/`.

## 0. What was run, and what was only read

**Ran and saw** (read-only scripts and greps):

- An import graph of 747 TypeScript files (`plan/work/graph.mjs`, `graph.json`), used for the line counts and the outward dependencies.
- A count of messages for each area (`plan/work/i18n.mjs`): Architect has 1185 ids, protocol-builder 2541. No id is used by two areas.
- Greps for Redux, wouter, Dexie, `import.meta`, CSS variables, Architect-only colour classes, and paths named by scripts and guards.

**Only read:** the source, the design, the REDCap branches, the Worker, the guards, and the contract.

**Not run:** no test, type check, Storybook, Next or Vite build. Therefore these are predictions, not results: moved stories pass axe at `error`; Turbopack splits the generated walkthrough imports; the guards fail in the way section 6 says. The new contract types are written as TypeScript only. I did not read `node_modules/effect/AGENTS.md`; whoever writes the Effect schemas must read it first.

Line counts exclude tests. "Msgs" is the number of message ids.

## 1. Decisions

1. **No new package.** React parts go to `@codaco/protocol-builder`. Pure functions, operations, the review contract and the bundle writer go to `@codaco/protocol-builder-core`. The template catalogue goes into the existing `@codaco/protocols`. The pedigree canvas goes to `fresco-ui` (design; not part of this report). `shared-consts` receives nothing.
2. **One host interface**, `ProtocolEditorHost`, given through React context. Architect implements it over Redux, wouter and Dexie. Fresco implements it over its server and the Next router. No shared component imports a store, a router or a database.
3. **New RPCs go in a second group**, `ProtocolEditingGroup` (`Apply`, `Undo`, `Redo`, `GetHistory`), not in `ProtocolBuilderGroup`. Adding them to the existing group would force Architect's in-process handlers, the in-memory test host and the open REDCap branch (PR 2760) to implement them. Fresco serves both groups. Architect implements `host.edit` by dispatching.
4. **Changes are typed operations.** `applyProtocolOperation` in core is the only implementation; Architect's reducers and Fresco's transaction both call it.
5. **Core returns codes, never sentences.** Core has no catalogs. Every sentence stays in protocol-builder.
6. **Selectors become functions of a protocol**, memoised by the identity of the protocol. Architect's selectors remain as `(state) => fn(getProtocol(state))`, because Timeline, ProjectNav and the REDCap overlay import them.
7. **Stays in Architect:** `ProjectNav.tsx`, `ProjectActions.tsx`, NavShell, Breadcrumb, NavLink, ActionToolbar, historyToolbarItems, ProjectLayout, StageEditorNav, StageEditorPage (as a route), the Timeline interface, Home and library, `protocolOpenFlow`, `userActions`, Dexie stores, tab locking, StageDraftConflictDialog, Send to Interviewer, Sketch, source authoring, hosted review client and listener, `src/protocolBuilder/*` (2388 lines).

## 2. The host interface

Files: `PB/host/editorHost.ts` (types), `PB/host/EditorHostProvider.tsx` (context and hooks), `CORE/operations/types.ts` (operations). Relative imports carry `.ts`/`.tsx`.

```ts
// CORE/operations/types.ts
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';
import type {
  LocaleOperationFailure,
  OwnerTextDefinitions,
} from './localeOperations.ts';

export type ProtocolPath = readonly (string | number)[];

export type LocalizedStringUpdate = Readonly<{
  path: ProtocolPath;
  /** `undefined` removes the string. On the wire: the key is absent. */
  value?: Readonly<Record<string, string>>;
}>;

export type ProtocolOperation =
  | Readonly<{ type: 'addLocales'; locales: readonly string[] }>
  | Readonly<{ type: 'removeLocale'; locale: string }>
  | Readonly<{ type: 'changeLocale'; from: string; to: string }>
  | Readonly<{ type: 'setDefaultLocale'; locale: string }>
  | Readonly<{ type: 'setFallbackLocale'; locale: string | null }>
  | Readonly<{
      type: 'setLocalizedStrings';
      updates: readonly LocalizedStringUpdate[];
      definitions?: readonly OwnerTextDefinitions[];
    }>
  | Readonly<{ type: 'setDetails'; name?: string; description?: string }>
  | Readonly<{ type: 'enableProtocolReview' }>
  | Readonly<{ type: 'disableProtocolReview' }>
  | Readonly<{ type: 'setReviewStudyContext'; studyContext: StudyContext }>
  /** `beforeStageId: null` moves the stage to the end. */
  | Readonly<{
      type: 'moveStage';
      stageId: string;
      beforeStageId: string | null;
    }>
  /** The new ids are supplied, so that a repeated request is the same write. */
  | Readonly<{
      type: 'duplicateStage';
      stageId: string;
      newStageId: string;
      label: string;
    }>
  | Readonly<{ type: 'removeResource'; resourceId: string }>
  /** A changed file is a new asset; every reference moves in the same write. */
  | Readonly<{
      type: 'replaceResource';
      resourceId: string;
      replacementId: string;
    }>
  /** A review fix. Refused as `stale` unless the protocol is still at `base`. */
  | Readonly<{
      type: 'replaceProtocol';
      base: string;
      protocol: CurrentProtocol;
    }>;

export type OperationRefusal =
  | Readonly<{ kind: 'language'; reason: LocaleOperationFailure }>
  | Readonly<{ kind: 'stageNotFound'; stageId: string }>
  | Readonly<{ kind: 'stageMoveBlocked'; stageIds: readonly string[] }>
  | Readonly<{ kind: 'resourceNotFound'; resourceId: string }>
  | Readonly<{ kind: 'resourceTypeMismatch'; expected: string; found: string }>
  | Readonly<{ kind: 'invalidDetails'; field: 'name' | 'description' }>
  | Readonly<{ kind: 'stale' }>;

export type OperationResult =
  | Readonly<{ status: 'changed'; protocol: CurrentProtocol }>
  | Readonly<{ status: 'unchanged'; protocol: CurrentProtocol }>
  | Readonly<{ status: 'refused'; refusal: OperationRefusal }>;

// CORE/operations/applyProtocolOperation.ts
export function applyProtocolOperation(
  protocol: CurrentProtocol,
  operation: ProtocolOperation,
  context: Readonly<{ revision: string }>,
): OperationResult;

// CORE/operations/normalizeAfterChange.ts
// withoutVersionsForCodebookChange, then withoutSuppliedWording.
export function normalizeAfterChange(
  previous: CurrentProtocol,
  next: CurrentProtocol,
): CurrentProtocol;
```

```ts
// PB/host/editorHost.ts
import type { ReactNode } from 'react';
import type { CurrentProtocol, LocaleTag, StageType } from '@codaco/protocol-validation';
import type {
  OperationRefusal,
  ProtocolOperation,
} from '@codaco/protocol-builder-core/operations/types';
import type { ProtocolBuilderAdapter } from '../stage-editor-contract.ts';

/** A value that React reads with useSyncExternalStore. */
export type Readable<T> = Readonly<{
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
}>;

export type ReadOnlyReason =
  | Readonly<{ kind: 'person'; displayName: string }>
  | Readonly<{ kind: 'ownOtherTab' }>
  | Readonly<{ kind: 'leaseLost'; displayName?: string }>
  | Readonly<{ kind: 'publishedVersion'; versionNumber: number }>
  | Readonly<{ kind: 'olderSchema'; schemaVersion: number }>
  | Readonly<{ kind: 'unavailable' }>;

export type EditorAccess =
  | Readonly<{ state: 'pending' }>
  | Readonly<{ state: 'editing' }>
  | Readonly<{ state: 'readOnly'; reason: ReadOnlyReason }>;

export type ProtocolSnapshot = Readonly<{
  protocolId: string;
  /** Opaque; changes with every stored change. */
  revision: string;
  protocol: CurrentProtocol;
  access: EditorAccess;
}>;

export type EditOutcome =
  | Readonly<{
      status: 'saved' | 'unchanged';
      protocol: CurrentProtocol;
      revision: string;
    }>
  | Readonly<{ status: 'refused'; refusal: OperationRefusal }>
  | Readonly<{ status: 'readOnly'; reason: ReadOnlyReason }>
  | Readonly<{ status: 'failed'; retryable: boolean }>;

export type CodebookLink = Readonly<
  | { entity: 'node' | 'edge'; type: string; attribute?: string }
  | { entity: 'ego'; attribute?: string }
>;

/** As in Architect's translationTableLinks.ts today. */
export type MissingFilter =
  | Readonly<{ kind: 'all' }>
  | Readonly<{ kind: 'any' }>
  | Readonly<{ kind: 'language'; locale: LocaleTag }>;

export type EditorPlace =
  | Readonly<{ page: 'stages'; stageId?: string }>
  | Readonly<{ page: 'stage'; stageId: string }>
  | Readonly<{ page: 'newStage'; type: StageType; position?: number }>
  | Readonly<{ page: 'codebook'; link?: CodebookLink }>
  | Readonly<{ page: 'resources'; resourceId?: string }>
  | Readonly<{ page: 'languages' }>
  | Readonly<{
      page: 'translations';
      missing: MissingFilter;
      focusedLocale?: LocaleTag;
    }>
  | Readonly<{ page: 'summary' }>
  | Readonly<{ page: 'details'; part?: 'name' | 'experiments' }>;

export type EditorLinks = Readonly<{
  current: Readable<EditorPlace | null>;
  href: (place: EditorPlace) => string;
  navigate: (
    place: EditorPlace,
    options?: Readonly<{ replace?: boolean }>,
  ) => void;
  /** Back when Languages opened the table, otherwise replace with Languages. */
  leaveTranslations: () => void;
  Link: (
    props: Readonly<{
      place: EditorPlace;
      className?: string;
      onClick?: () => void;
      children: ReactNode;
    }>,
  ) => ReactNode;
}>;

export type HistoryOutcome = Readonly<{
  applied: boolean;
  movedTo: EditorPlace | null;
}>;

export type EditorHistory = Readonly<{
  state: Readable<Readonly<{ canUndo: boolean; canRedo: boolean }>>;
  undo: () => Promise<HistoryOutcome>;
  redo: () => Promise<HistoryOutcome>;
}>;

export type ResourceImportFailure = Readonly<{
  fileName: string;
  code: string;
  /** Already in the researcher's language. */
  message: string;
  detail?: string;
}>;

export type ResourceImportOutcome =
  | Readonly<{
      status: 'imported';
      resourceId: string;
      duplicateRows: number;
    }>
  | Readonly<{ status: 'failed'; failure: ResourceImportFailure }>;

/** What the alerts must know about a key whose value the host withholds. */
export type ApiKeyOrigin = 'own' | 'testing' | 'retired';

export type EditorResources = Readonly<{
  /** `null` while unavailable, with the reason that the page shows. */
  importUnavailable: Readable<string | null>;
  importFile: (input: Readonly<{ file: File }>) =>
    Promise<ResourceImportOutcome>;
  addApiKey: (input: Readonly<{ name: string; value: string }>) =>
    Promise<ResourceImportOutcome>;
  /** `repairMissing` keeps the id; `newVersion` creates a new asset. */
  replaceFile: (
    input: Readonly<{
      resourceId: string;
      file: File;
      mode: 'repairMissing' | 'newVersion';
    }>,
  ) => Promise<ResourceImportOutcome>;
  remove: (resourceId: string) => Promise<EditOutcome>;
  /** The caller releases the URL. `null`: the file is missing. */
  openUrl: (
    resourceId: string,
  ) => Promise<Readonly<{ url: string; release: () => void }> | null>;
  readBlob: (resourceId: string) => Promise<Blob | null>;
  missing: Readable<ReadonlySet<string>>;
  apiKeyOrigins: Readable<ReadonlyMap<string, ApiKeyOrigin>>;
}>;

export type PreviewOptions = Readonly<{
  useSyntheticData: boolean;
  earlierStageData: boolean;
  respectSkipLogic: boolean;
}>;

export type PreviewLaunch = PreviewOptions &
  Readonly<{ protocol: CurrentProtocol; startStage: number }>;

export type EditorPreview = Readonly<{
  options: Readable<PreviewOptions>;
  setOptions: (change: Partial<PreviewOptions>) => void;
  open: (launch: PreviewLaunch) => Promise<
    Readonly<{ kind: 'delivered' | 'popup-blocked' | 'popup-closed' }>
  >;
}>;

export type EditorPreferences = Readonly<{
  dismissedMissingTranslations: Readable<number | null>;
  dismissMissingTranslations: (count: number) => void;
  languageChooserNoteDismissed: Readable<boolean>;
  dismissLanguageChooserNote: () => void;
}>;

/** See section 4.10. */
export type EditorReviewStorage = Readonly<{
  read: (protocolId: string) => Promise<StoredReviewRecord>;
  write: (record: StoredReviewRecord) => Promise<void>;
  readSettings: () => ReviewBrowserSettings;
  writeSettings: (settings: ReviewBrowserSettings) => void;
}>;

export type EditorReview = Readonly<{
  storage: EditorReviewStorage;
  /** Absent in Fresco: only "Your own model" is offered. */
  hosted?: HostedReviewService;
  /** Absent in Fresco: no comment, rating or sharing control is drawn. */
  feedback?: ReviewFeedbackService;
}>;

export type EditorEvent =
  | Readonly<{ name: 'protocol_previewed'; useSyntheticData: boolean }>
  | Readonly<{ name: 'walkthrough_scene_failed'; scene: string }>
  | Readonly<{ name: 'technical_details_copied' }>;

export type ProtocolEditorHost = Readonly<{
  /** Inserted where a sentence must name the app: 'Architect', 'Fresco'. */
  appName: string;
  adapter: ProtocolBuilderAdapter;
  protocol: Readable<ProtocolSnapshot>;
  edit: (operation: ProtocolOperation) => Promise<EditOutcome>;
  history: EditorHistory;
  links: EditorLinks;
  resources: EditorResources;
  preview: EditorPreview;
  preferences: EditorPreferences;
  review: EditorReview;
  download: () => Promise<DownloadOutcome>;
  reportError: (error: unknown, context: string) => void;
  recordEvent: (event: EditorEvent) => void;
}>;

export type DownloadOutcome =
  | Readonly<{ status: 'downloaded' }>
  | Readonly<{ status: 'refused'; refusals: readonly DownloadRefusal[] }>
  | Readonly<{ status: 'missingFiles'; names: readonly string[] }>
  | Readonly<{ status: 'failed' }>;
```

```ts
// PB/host/EditorHostProvider.tsx
export function EditorHostProvider(props: Readonly<{
  host: ProtocolEditorHost;
  children: ReactNode;
}>): ReactNode;
export function useEditorHost(): ProtocolEditorHost;
export function useEditorProtocol<T>(select: (protocol: CurrentProtocol) => T): T;
export function useEditorAccess(): EditorAccess;
/** True for `pending` and `readOnly`. */
export function useEditorReadOnly(): boolean;
```

`EditorHostProvider` also creates the open-stage store and the nested-draft registry (section 4.6). Both are module singletons in Architect today, which leaks state between two editors, stories and tests.

`DownloadRefusal` comes from `CORE/download/downloadRefusal.ts`. `StoredReviewRecord` comes from `CORE/review/record.ts`. `ReviewBrowserSettings`, `HostedReviewService` and `ReviewFeedbackService` are defined in 4.10.

### Rules of the interface

- `edit` resolves after the snapshot has changed. In Architect the dispatch is synchronous, so the snapshot is already new when `edit` returns its promise. `useLanguageActions` reads the new languages at once today; it must read `outcome.protocol` instead.
- `select` functions must return a stable value for one protocol. Use `memoizeByProtocol` (task F1).
- Fresco's snapshot contains placeholder API key values. Three consequences, none in the design:
  - The Mapbox alerts compare key **values**, so they need `resources.apiKeyOrigins`.
  - A `replaceProtocol` from a review fix carries the placeholder. Fresco's server must put the stored value back for each asset id before it writes, or a fix erases the key.
  - A preview of a map needs the real key from the preview's asset reader.
- Creating, saving and deleting stages, codebook types, attributes and layouts keep using the 16 existing RPCs through `adapter`. `ProtocolOperation` only covers what they cannot do.

### The editing group for remote hosts

`CORE/contract/editingGroup.ts`, served by Fresco and by the in-memory test host:

```ts
type ApplyInput = { protocolId: string; requestId: string; operation: ProtocolOperation };
type ApplyResult = { revision: Revision; changedSections: readonly SectionId[] };
// errors: ProtocolNotFound | SectionsLocked | OperationRefused { refusal } | NotEditing { reason }
type HistoryInput = { protocolId: string; requestId: string };
type HistoryResult = { applied: boolean; changedSections: readonly SectionId[]; canUndo: boolean; canRedo: boolean };
type HistoryState = { canUndo: boolean; canRedo: boolean };
```

A file on the Resources page is staged with the existing `ResourcesStage`. The contract has no way to commit it without a stage, because promotion belongs to `Submit` and `Create`. `Apply` therefore also accepts `{ type: 'commitResources'; editId: string; resourceIds: readonly string[] }`. It is a member of the wire union only, not of `ProtocolOperation`, because core cannot apply it without the stored bytes.

`AcquireLock` returns `readOnly` with a required `holder`. That cannot express a published version. Change it to `holder: optional` plus `reason: ReadOnlyReason`. This is a breaking change for PR 2760's host if that merges first.

## 3. The interface against every capability

| Capability              | Members used                                          | Architect implementation                 | Fresco implementation             | Gap closed                                 |
| ----------------------- | ----------------------------------------------------- | ---------------------------------------- | --------------------------------- | ------------------------------------------ |
| Codebook                | protocol, adapter, links, resources.openUrl           | store, `useArchitectClient`, wouter      | sections, RPC, Next router        | custom shape images read through `openUrl` |
| Resources               | resources, edit, protocol                             | `importAssetAsync`, `deleteAsset`, Dexie | upload, `ResourcesStage`, `Apply` | import unavailable without storage         |
| Languages, translations | edit, links, preferences, open-stage store            | locale reducers                          | `Apply`                           | URL and history state become `EditorPlace` |
| Summary and print       | protocol, resources, links                            | same                                     | same                              | none; it only reads                        |
| Issues                  | protocol, resources.apiKeyOrigins, links, preferences | selectors                                | same functions                    | withheld keys                              |
| New-stage chooser       | links                                                 | wouter                                   | Next router                       | returns a type through `onChoose`          |
| Stage editor parts      | adapter, links, history, open-stage store             | page and nav stay                        | Fresco page                       | module singletons                          |
| Walkthroughs            | recordEvent                                           | PostHog                                  | no-op or Fresco analytics         | `import.meta.glob`                         |
| Preview                 | preview, resources.readBlob                           | popup, Dexie                             | popup, signed URLs                | memory assets stay in Architect            |
| Templates, sample       | none                                                  | `@codaco/protocols/catalogue`            | same, on the server               | asset URL resolver                         |
| Own-model review        | review, edit(`replaceProtocol`), links                | Dexie, localStorage, hosted service      | browser storage                   | `hosted` and `feedback` optional           |
| Download refusal        | download                                              | `bundleProtocol`                         | server                            | typed refusals                             |
| Import dialogs          | none; props only                                      | `protocolOpenFlow`                       | import action                     | app name                                   |
| Undo, redo              | history                                               | `undoWithNavigation`                     | event log                         | typed places                               |
| Details, experiments    | edit                                                  | ProtocolInfoCard, ExperimentsPage        | Details page                      | `setDetails`                               |
| Duplicate stage         | edit                                                  | **no action today**                      | new                               | Architect gets no button                   |

## 4. What moves, by capability

### 4.1 Codebook

- **Files:** `A/components/Codebook/*` 4807 lines, 78 msgs. Page: `A/components/pages/CodebookPage.tsx` 43.
- **Couplings:** `Codebook.tsx` (store, `useArchitectClient`, ownership, `registerNestedDraft`), `useCodebookDeletion.tsx` (three thunks), `UsageLinks.tsx` (wouter), `useStoredShapeSvgs.ts` (Dexie), `codebookView.ts` (singleton read by `scrollPositionsListener` and `useProtocolUndoRedo`), CSS variables `--architect-nav-height`, `--architect-action-toolbar-reach`, `--architect-route-height`.
- **Target:** `PB/codebookPage/*`. `helpers.ts`, `edgeTypeConnections.tsx`, `EntityIcon.tsx`, `codebookLinks.ts` go to `PB/display/` because Summary and Issues also use them.
- **Interface:** `CodebookPage({ link?: CodebookLink; onLinkClosed?: () => void; showHeading?: boolean })`. Deletion uses `RefactorDeleteVariable`, `RefactorDeleteEntityType` and `Delete`. The current messages promise "You can restore it with Undo while this protocol remains open." In Fresco, Undo is limited to the lease, so that sentence is wrong there: pass `undoScope: 'whileOpen' | 'whileEditing'`.
- **View state:** `createCodebookView()` in context; Architect's listener and undo hook call `clear()` on its instance.
- **Tests:** 2874 lines in 8 files move; `Codebook.undo` stays in Architect because it proves the Redux seam.
- **Architect call site:** `CodebookPage.tsx` renders `<CodebookPage>` from the package.

### 4.2 Protocol-derived functions

`A/selectors/{assets,indexes,issues,utils}.ts` and `codebook/*`: 1431 lines with `protocol.ts`, tests 2109. Pure parts go to `CORE/derived/{indexes,usage,issues,layouts,dynamicAttributes,translationRows,assets}.ts` as `(protocol: CurrentProtocol) => T`. `selectors/protocol.ts` (207) stays. Architect's selector files keep their exported names. The REDCap overlay needs four `getHas…` selectors, `getAssetManifest`, `getProtocol` and `getProtocolName`.

### 4.3 Resources

- **Files:** `A/components/AssetBrowser/*` 1502 (msgs 34), `A/components/Assets/*` 672 (msgs 10), `Form/AutoFileDrop.tsx` 329, `Form/Dropzone/*` 390, `utils/protocols/{assetTools 373, importAsset 24, endpointRuleAssetError 43, rosterCharacterError 20}`, `utils/assetNames.ts` 133, messages of `ducks/modules/protocol/assetManifest.ts` (661 lines, 16 msgs), `pages/AssetsPage.tsx` 61. Area total: 76 msgs.
- **Couplings:** `importAssetAsync`, `deleteAsset`, `addApiKeyAsset`, Dexie through `assetUtils.ts`, the recompose-style `withAssets`, `withAssetMeta`, `withAssetPath`, `withAssetUrl`, and the class `text-action` in `Table.tsx:85`.
- **Target:** `PB/resourcesPage/*`; the file checks go to `CORE/resources/*` and return codes; `getImportAssetErrorInfo` becomes `PB/resourcesPage/importFailureText.ts`.
- **Interface:** `ResourcesPage({ showHeading?: boolean })`, `ResourceImport({ accept?, onImported? })`. The four HOCs become hooks: `useResourceUrl(id)`, `useResourceMeta(id)`.
- **Stays:** the thunks (they refuse when another tab owns the protocol), `assetUtils.ts`, `inMemoryAssetStore.ts`. `AssetBrowser/index.ts` is a barrel and is deleted.
- **Tests:** 850 + 240 + 263 lines move. Ownership refusal tests stay.

### 4.4 Languages and translations

- **Files:** `A/components/Localization/*` 8891 lines, tests 8790, 100 msgs; `ducks/modules/protocol/localeOperations.ts` 923; `removedOptionVersions.ts` 42; `pages/LocalizationPage.tsx` 46.
- **Couplings:** `translationDrafts.ts` reads the store in about 12 places, always through the protocol. `saveTranslations` takes `getState`, `dispatch`. `useLanguageActions` dispatches five actions and then reads the store synchronously. `TranslationTable` and its dialog use search parameters and `window.history.state`. `useLanguageActions` rewrites the open stage through `openStageChange`.
- **`localeOperations.ts` cannot move as it is.** It imports `withTranslation` from `protocol-builder`, which depends on core, and `createNextState` from Redux Toolkit. Move `withTranslation` (13 lines, plus `asLocalizedString`) to `CORE/operations/localizedStrings.ts` and update its callers; add `immer` to core and use `produce`; add `es-toolkit` for `isEqual`.
- **Target:** operations to `CORE/operations/`; interface to `PB/languages/*`.
- **Interface:** `LanguagesPage()`, `ProtocolLanguages({ draft? })`, `TranslationTableDialog()` (open when `links.current` is `translations`), `LanguagePicker` (also used by the creation and migration dialogs).
  `saveTranslations({ values, formStore, getProtocol: () => CurrentProtocol, edit: ProtocolEditorHost['edit'], getWords, attempt })`.
- **Retry:** today it compares protocols after a dispatch. Over a server, `edit` can answer `failed`. The cells then keep their unsaved values, and the dialog says that nothing was saved.
- **Stays:** `ArchitectLanguageNaming.tsx` 18.
- **Tests:** all move except those that assert on the Redux timeline.

### 4.5 Summary and print

- **Files:** `A/lib/ProtocolSummary/*` 7132 lines, 5591 of tests and 6 stories; `config/{mapboxConstants 97, variables 105}`, `utils/{skipLogicDestination 75, countGraphemes 33}`, `LineInParagraph.tsx`, `i18n/formatConfig.ts` 62, `styles/protocol-summary.css`, `images/NC-Mark.svg`; `pages/SummaryPage.tsx` 96; `PrintProtocolAction.tsx` 94. 219 msgs, all current in every language.
- **Couplings:** two selectors, `getAssetBlobUrl` in `useAssetData.tsx`, `reportError`, the SVG import, `--architect-nav-height` in the stylesheet.
- **Target:** `PB/summary/*`, `PB/summary/protocol-summary.css` with its own export. The mark becomes a React component, because SVG import conventions differ between Vite and Next.
- **Interface:** `ProtocolSummaryPage({ showHeading?: boolean })`; `usePrintProtocol(): { print: () => void }`.
- **REDCap:** the overlay imports `~/styles/protocol-summary.css` and `~/i18n/formatConfig`. Keep `formatConfig.ts` in Architect only if Architect still uses it; otherwise update the overlay in the same commit.
- **Print in Fresco:** the page sets the class `summary-view` on `<html>`. Fresco's top bar and protocol menu must be hidden by `print:hidden`, which the stylesheet cannot do for it.

### 4.6 Stage editor parts and walkthroughs

- **Move to `PB/stagePage/`:** StageTitle 183 (and story), StageSectionOutline 200, SectionOutlineItem 40, StageEditorChrome 210 (split: heading, language section and documentation link move; Architect's layout stays), StageLanguagesSection 136, StageEditorScroller 36, previewBlock 41, stageFormId 8, useStageUndoRedo 88, stageDraftBeacon 145, openStageChange 197, DialogForm/{confirmDiscardNestedDraft 67, nestedDraftRegistry 207, useNestedDraftDialog 86}, hooks usePublishedBlockHeight 74, useWideLayout 28, useSingleFlight 45 (Architect's copy also stays for the overlay's import; prefer updating the overlay).
- **Move to `PB/walkthrough/`:** Practices 141, SceneBoundary 28, SectionWalkthroughButton 63, StageWalkthrough 487, WalkthroughButton 141, panelGeometry 182, parseWalkthrough 165, usePanel 588, useShownSteps 37, useStepTarget 42, useWalkthrough 61, walkthroughFormat 252, walkthroughStore 174, `scenes/*` (19 files, about 12000 lines, no app coupling), `content/*.md` (21) and `content/shared/*.md`. 11 msgs. 7 tests.
- **Stay:** StageEditorPage 465, StageEditorNav 361, StageDraftConflictDialog 318, architectStageEditors 20.
- **Interfaces** (`Carry` is the existing type of `openStageChange.ts`, which must then be exported):

```ts
// PB/stagePage/openStageStore.ts
export type OpenStageDraft = Readonly<{
  open: boolean;
  editing: boolean;
  dirty: boolean;
  stage: Stage | undefined;
  interfaceText: readonly InterfaceTextUpdate[];
  codebook: StagedCodebook;
}>;
export type OpenStageStore = Readable<OpenStageDraft> & Readonly<{
  publish: (draft: OpenStageDraft) => void;
  close: () => void;
  /** `carry` receives the rewrite that `stageChangeRewrite` works out, as today. */
  registerStage: (stageId: string, carry: Carry) => () => void;
  carryIntoOpenStage: (before: CurrentProtocol, after: CurrentProtocol) => void;
}>;
export function createOpenStageStore(): OpenStageStore;
export function useOpenStageStore(): OpenStageStore;

// PB/stagePage/nestedDrafts.ts
export type NestedDraftRegistry = Readonly<{
  register: DialogDraftRegistrar;
  hasOpen: () => boolean;
  hasDirty: () => boolean;
  discardAll: () => void;
}>;
```

- **Walkthrough content:** `packages/protocol-builder/scripts/generate-walkthroughs.mjs` writes one module for each guide and `PB/walkthrough/guides.generated.ts`: `Readonly<Partial<Record<StageType, () => Promise<{ default: string }>>>>`. The Markdown remains the source. The editor in `apps/architect/scripts/walkthrough-editor/{server.mjs:21,50, format.mjs:21}` and two tests name the old path and must follow; the editor must run the generator after a save.
- **Outline side:** Architect draws the outline at the start edge, Fresco at the end edge. Each page places it; the component has no side prop.
- **CSS:** moved parts read `--protocol-builder-covered-top` and `-bottom`, which exist (`PB/fields/hostBars.ts`), and a new `--protocol-builder-page-height`. Architect sets all three from its measured values.
- **Guard conflict:** protocol-builder's catalog test forbids ids that begin with `protocolBuilder.outline.`, to state that the package draws no outline. That is no longer true. Use `protocolBuilder.stageOutline.` and delete that test, and correct the comment on `sections` in `stage-editor-contract.ts`.

### 4.7 New-stage chooser and stage guards

- **Files:** `A/components/Screens/NewStageScreen/*` 1044 (36 msgs), tests 283; `Timeline/{finishStageGuards 71, skipDestinationGuards 159}` (10 msgs); the pure guards in `ducks/modules/protocol/stages.ts`.
- **Couplings:** one `setLocation`; `getTimelineLocus` is read and not used (delete it); `bg-action` in `Interface.tsx:77`.
- **Target:** `PB/stageChooser/*`; rules to `CORE/stages/stageGuards.ts`; sentences to `PB/stages/stageGuardText.ts`.
- **Interface:** `StageChooserDialog({ open, onOpenChange, onChoose: (type: StageType) => void })`. The position belongs to the caller.
- **Edge direction:** `setEdgeTypeDirection.ts` stays. The guard `scripts/invariants/edge-type-field-readers.test.mjs` names it by path.
- **Colour:** `bg-action` and `text-action` exist only in `architect-theme.css`. Add `--color-builder-highlight` in `PB/styles.css` with the shared accent as its default; Architect sets it to its action colour.

### 4.8 Preview

- **Files:** `A/components/PreviewHost/*` 1103 lines, tests 2233; `ProjectNav/PreviewToolbarGroup.tsx` 274. 29 msgs; 5 name Architect.
- **Couplings:** Redux options, Dexie through `useAssetResolver` and `previewRosterData`, PostHog, the path `/preview/`.
- **Move to `PB/preview/`:** messages, previewStart, previewRosterData, ShellLanguageMessage, usePreviewLauncher, the popup handshake as `openPreviewWindow({ url, payload, timeoutMs })`, and `PreviewSession({ readBlob, appName, onReady? })` from PreviewHost.
- **Stay in Architect:** `launchPreview.ts` as the adapter (the overlay imports it), `preview-main.tsx`, `memoryAssets`, and the three-toggle toolbar frame.
- **Interface:** `PreviewControls({ getTarget: () => Promise<Readonly<{ protocol: CurrentProtocol; startStage: number }> | undefined>; blockedReason: string | null })`.
- **Fresco:** needs one route that renders `PreviewSession` on the client and calls no interview action.

### 4.9 Templates and sample

- **Files:** `A/templates/*` 543, tests 959.
- **Coupling:** three `import.meta.glob` calls with relative paths into `packages/protocols`.
- **Target:** `packages/protocols/catalogue.generated.ts` and `catalogue.ts`, written by `packages/protocols/scripts/generate-catalogue.mjs`.

```ts
export type CatalogueEntry = Readonly<{
  id: string;
  kind: 'template' | 'sample';
  name: string;
  description: string;
  /** Empty for the eight templates that need no storage. API keys are not files. */
  files: readonly Readonly<{ assetId: string; name: string; path: string }>[];
  load: () => Promise<CurrentProtocol>;
}>;
export const catalogue: readonly CatalogueEntry[];
```

- Architect maps `path` to a URL with its own Vite glob (`bundled-asset-url.ts` stays). Fresco reads the file on the server.
- **Stays:** development-protocol, source-authoring, warmBundledAssets. `testingMapboxToken` moves to `CORE/resources/mapboxTokens.ts` in F1, because the derived issue functions use it; `scripts/buildtime/check-mapbox-tokens.mjs` has an allowlist to check.
- **Checked by script:** the manifest has nine templates. Only `transnational-networks` has a resource file (GeoJSON) and an API key. The sample has ten files.
- **Size:** the sample is 2.6 MB and the templates 664 KB. The files must be in the vendored image but not in a client bundle.

### 4.10 Own-model review

- **Files:** `A/components/ProtocolReview/*` 4793 (tests 3173); `A/protocolReview/*` 4106 (tests 3927); `ducks/modules/protocolReview.ts` 2149; `pages/ExperimentsPage.tsx` 203. 200 msgs, all current.
- **From the Worker** (`workers/protocol-review/src`): `prompt/*` 393 lines, `findings.ts` 143, and the finding, fix and request schemas of `contract.ts` 303, to `CORE/review/{prompt/*,findings.ts,contract.ts}`. They need only zod, `StudyContextSchema` and `MAX_FINDINGS`. Service constants (address, paths, origins, providers, limits, quota, events) stay in the Worker.
- **Core:** fixEngine 933, fixPath 148, protocolFix 687, stageReferences 21, ownModel 127, ownModelClient 459, eventStream 83, settings 95, reviewFeedback 54, and the record types of `reviewStore.ts` as `record.ts`.
- **protocol-builder:** `PB/review/*`: all of the interface, and describeFix 581, whose `FixPlace.href` becomes `EditorPlace`.
- **The hard part:** the 2149-line Redux module is the review's state machine. Rewrite it as a store with no Redux:

```ts
// PB/review/reviewSession.ts
export type ReviewSession = Readable<ReviewSessionState> & Readonly<{
  start: () => Promise<StartReviewResult>;
  cancel: () => void;
  dismiss: () => Promise<void>;
  dismissFailure: () => void;
  decide: (id: string, decision: FindingDecision, edits?: FixEdits) => Promise<DecisionResult>;
  undoFix: (id: string) => Promise<DecisionResult>;
  chooseWriter: (writer: ReviewWriter) => void;
  saveOwnModel: (settings: OwnModelSettings) => void;
  rate: (id: string, rating: FeedbackRating, reason: FeedbackReason | null) => Promise<void>;
  comment: (text: string) => Promise<void>;
  dispose: () => void;
}>;
export function createReviewSession(
  host: Pick<ProtocolEditorHost, 'protocol' | 'edit' | 'review' | 'reportError'>,
): ReviewSession;

export type ReviewBrowserSettings = Readonly<{
  writer: ReviewWriter;
  ownModel: OwnModelSettings | null;
}>;
export type HostedReviewService = Readonly<{
  providers: readonly ReviewProvider[];
  request: (input: ReviewRequestInput, signal: AbortSignal) => Promise<ReviewOutcome>;
  providerStatus: (signal: AbortSignal) => Promise<ProviderStatusOutcome>;
  quota: Readable<ReviewQuota | null>;
}>;
export type ReviewFeedbackService = Readonly<{
  sendFinding: (feedback: FindingFeedback) => Promise<FeedbackOutcome>;
  sendComment: (comment: string) => Promise<FeedbackOutcome>;
}>;
```

- **Applying a fix:** `planFix` on `protocol.getSnapshot()`, then `edit({ type: 'replaceProtocol', base: revision, protocol })`. On `stale`, plan again.
- **Stay:** reviewClient 180, reviewListener 68, reviewAnalytics 222, the Dexie part of reviewStore, browserState, reviewPlace. ReviewProtocolAction 277 stays, because it is a nav button typed by `ProjectActionsMode`.
- **Privacy:** Fresco stores the model's address and key in the browser, never on the server. `protocolAsReviewed` already removes key values.
- **Content security policy:** Fresco must permit the browser to reach the address that the researcher enters. Not checked.
- **Release lanes:** the Worker is separately gated and imports core after this change. Its own source changes, so it needs its own changeset, in a separate file from any Architect one. `knip.json:360`, the CI workflow tests, Architect's CSP script and `shared-consts/src/protocol-review.ts` name the Worker.

### 4.11 Issues and alerts

- **Files:** `A/components/Issues/*` 646, ProtocolIssues 61, `utils/issues.ts` 109, DefaultLanguageTextAlert 203, LabelCollisionsAlert 174, TestingMapboxTokenAlert 116, UnreachableLayoutsAlert 126 (and story), VariableRoleConflictsAlert 124, LanguageChooserAlert 94, LocalizationAlert 157, UnusedAssetsAlert 108; `utils/{defaultLanguageText 55, downloadRefusal 71, describeProtocolProblems 637}`, ProtocolValidationFailedDetails 262. 94 msgs; 3 name Architect.
- **Couplings:** each alert is one selector and wouter links.
- **Target:** `PB/issues/*`; `downloadRefusal` and `defaultLanguageText` to core.
- **Interface:** `useProtocolIssues(): Readonly<{ count: number }>`, `ProtocolIssueList({ onNavigate? })`, `useStageIssues({ problems, sections, elsewhere })`, `IssuesPanel({ stage?, onNavigate? })`. The panel is only the content: each app supplies the button and the popup, and keeps the popup's open state. Architect's button is a toolbar control, Fresco's is in its menu. `useStageIssues` returns `{ stage, count, open, onOpenChange, openIssues, listed, finalFocus }`: `stage` goes to the panel, and `open`, `onOpenChange` and `finalFocus` go to the popup. `onNavigate` is called when a link in a note is followed, so that the app can close its popup.
- **Limit to state clearly:** `findDownloadRefusal` explains a refusal. The gate for publishing is a strict `validateProtocol(protocol)`.

### 4.12 Import, migration, creation, download, details

- **Files:** NewProtocolDialog 393 (11 msgs), protocolOpenDialogs 478 (17), describeMigrationFailure 274 (11), protocolImportErrors 207, netcanvasSizeGuard 118, bundleProtocol 372, downloadActiveProtocol 180, ProtocolInfoCard 637 (and story). 57 msgs in the import area; 9 name Architect.
- **Target:** `PB/protocolFile/{NewProtocolDialog,MigrationDialog,MigrationNotes,ImportRefusal,describeMigrationFailure,importFailureText}`, `PB/details/ProtocolDetailsCard.tsx`, `CORE/download/{bundleProtocol,downloadRefusal}.ts` with a supplied `lookup: (assetId: string) => Promise<Blob | null>`, `CORE/protocolFile/sizeGuard.ts` with typed errors.
- **Interfaces:**

```ts
NewProtocolDialog({ open, onOpenChange, title?, initialName?, onCreate: (input: Readonly<{
  name: string; locales: readonly string[]; defaultLocale: string }>) => Promise<void> });
MigrationNotes({ changes: readonly Readonly<{ version: number; notes: string }>[] });
ImportRefusal({ refusal: ImportRefusalState; appName: string; actions: ReactNode });
type ImportRefusalState =
  | Readonly<{ kind: 'content'; places: readonly DescribedPlace[] }>
  | Readonly<{ kind: 'files'; files: readonly Readonly<{ name: string; reason: 'missing' | 'unreadable' }>[] }>
  | Readonly<{ kind: 'validation'; technicalDetails: string }>;
```

- **Stay:** `showProtocolOpenResultDialog` (it offers Architect 8), `protocolOpenFlow`, legacy bundle functions, `userActions`.
- The source-language question is new and Fresco-only; it reuses `LanguagePicker`.

### 4.13 Small shared parts

`PB/display/`: ExternalLink 55, CopyButton 83, LineInParagraph 22, documentationLinks 22, resolveProtocolColor 29, useLanguageName 15, assetMetadataMessages 54, and the Codebook helpers from 4.1. Architect's `utils/cva` is not copied; `fresco-ui` provides it.

## 5. REDCap

- In this tree, `apps/redcap-module/architect/vite.config.ts` replaces `A/components/ProjectNav/ProjectNav.tsx` and `ProjectActions.tsx` by real path. Neither moves, and neither changes its props.
- The overlay also imports, by path: `~/config`, `~/styles/{preview,protocol-summary}.css`, `~/preview-main.tsx`, `~/main.tsx`, `ProjectNav/{ActionToolbar,historyToolbarItems,Breadcrumb,NavLink,NavShell}`, `~/ducks/hooks`, `~/hooks/{useProtocolUndoRedo,useSingleFlight,useProtocolAccessMode}`, `~/selectors/{protocol,issues}`, `PreviewHost/launchPreview`, `~/i18n/formatConfig`, `~/utils/{cva,reportError,assetUtils,protocolLibrary,storageNames,bundleProtocol,downloadRefusal}`, `~/ducks/middleware/protocolLibraryListener`, `~/ducks/protocolCommit`.
- Four of these move: `protocol-summary.css`, `bundleProtocol`, `downloadRefusal`, and possibly `formatConfig`. Change the overlay's imports in the same commit; leave no forwarding file.
- `origin/feat/redcap-protocol-editor` (PR 2760) removes the overlay and builds on `protocol-builder`. It duplicates EntityIcon, a stage type picker and others. Whichever merges second resolves this. The two-group decision keeps its host valid; the `AcquireLock` change does not.

## 6. Translations

Script: `scripts/i18n/move-messages.mjs --from apps/architect --to packages/protocol-builder --map <file>`. The map is `{ [oldId]: newId }`.

1. Read both English catalogs. Stop if an old id is unknown or a new id is already present with different English.
2. For each tag, move the value and its `.source.json` entry only when `source[oldId]`, the old English and the new English are the same string. Otherwise move nothing; the translation is reported as missing. The `en-GB` override follows the same rule.
3. Remove the old entries. Never edit, stamp or create a value.
4. Print, for each tag, the number moved and each id not moved.

Consequences to expect:

- About 940 ids move. Architect's catalog test requires more than 800; it will fail. Lower the floor to just below the new count.
- Ids must change prefix to `protocolBuilder.`; that package's test requires it.
- 21 moved sentences name Architect. A sentence that stays true in every app is unchanged (`architect.pages.experimentsPage.notice` lists all three apps). The others take `{appName}` or are reworded without a name, and lose their translations, as the rule intends.
- 162 descriptions mention Architect. Descriptions are not recorded in `.source.json`, so correcting them loses nothing.
- Codebook has 30 of 78 ids current in all nine languages, so gaps there exist before the move.
- Fresco must load protocol-builder's catalogs.

## 7. Plan

Rules for every task: read the design first; use `developing-network-canvas-ui` for interface work and `writing-user-facing-text` for sentences; English only. Move files with `git mv` so that history follows. No forwarding files. Every new assertion must be seen to fail once.

**Files with one owner.** Area tasks do not edit these:

| File                                                                                             | Owner |
| ------------------------------------------------------------------------------------------------ | ----- |
| `packages/protocol-builder/package.json`, `protocol-builder-core/package.json`, `pnpm-lock.yaml` | F4    |
| every `src/locales/*.json` in both packages, both catalog tests                                  | I1    |
| `PB/styles.css`, `architect-theme.css`                                                           | F4    |
| `knip.json`, `.changeset/*`                                                                      | I2    |
| `A/selectors/*`                                                                                  | F1    |
| `apps/redcap-module/architect/**`                                                                | I2    |

Each area task writes its id map to `packages/protocol-builder/scripts/moved-messages/<area>.json`. I1 consumes and deletes them. Until I1 runs, both catalog tests fail; that is expected. F4 adds all export entries at once, before their files exist.

### Group F: foundation, in this order

**F1. Core operations and derived functions**

- Create `CORE/operations/{types,localeOperations,removedOptionVersions,localizedStrings,normalizeAfterChange,applyProtocolOperation}.ts`, `CORE/derived/*`, `CORE/derived/memoizeByProtocol.ts`, `CORE/stages/stageGuards.ts`, `CORE/download/{downloadRefusal,defaultLanguageText}.ts`, `CORE/resources/mapboxTokens.ts`.
- Change `A/ducks/modules/activeProtocol.ts` (reducers call `applyProtocolOperation`), `A/ducks/modules/protocol/stages.ts`, `A/selectors/*`, callers of `withTranslation`.
- Interface: section 2, `memoizeByProtocol<T>(fn: (protocol: CurrentProtocol) => T): (protocol: CurrentProtocol) => T`.
- Tests: the moved suites pass unchanged except for imports. New: each operation leaves its input unchanged; `unchanged` returns the same object; removing the default language is refused with `default-locale`; `replaceProtocol` with an old `base` is `stale`; replacing an asset rewrites every reference and nothing else; replacing an image with a data file is refused; two calls with one protocol return the same derived object. Architect: one operation is one timeline step.

**F2. Host interface and memory host**

- Create `PB/host/{editorHost.ts,EditorHostProvider.tsx}`, `PB/stagePage/{openStageStore,nestedDrafts}.ts`, `PB/testing/memoryEditorHost.tsx`, a story `PB/testing/EditorHost.stories.tsx`.
- Interface: section 2; `createMemoryEditorHost({ protocol, access?, resources? }): ProtocolEditorHost & { places: EditorPlace[]; operations: ProtocolOperation[] }`; `renderWithEditorHost(ui, options)`.
- Tests: `edit` resolves after subscribers see the new protocol; undo returns the previous protocol and its place; read-only refuses and writes nothing; two providers do not share an open stage; a hook outside the provider throws.

**F3. Architect's host**

- Create `A/protocolBuilder/{architectEditorHost.ts,ArchitectEditorHostProvider.tsx,editorPlaces.ts}`. Mount it in `A/components/ProjectNav/ProjectLayout.tsx`.
- Interface: `placeToPath(place: EditorPlace): string`, `pathToPlace(path: string, search: string): EditorPlace | null`.
- Tests: every `EditorPlace` survives the round trip; the paths equal today's literals; an edit in a tab that does not own the protocol returns `readOnly` with `ownOtherTab` and leaves the store unchanged; undo reports the page that `resolveTimelineNavTarget` names.

**F4. Package set-up and shared display parts**

- Change both `package.json` files (exports for every path in section 4; core adds `immer`, `es-toolkit`, `jszip`; protocol-builder adds `fuse.js`, `@tanstack/react-table`, `react-dropzone`), `PB/styles.css`, `architect-theme.css`. Create `PB/display/*`, `scripts/i18n/move-messages.mjs`.
- Tests: the script moves an identical string, refuses a stale one, moves an `en-GB` override, changes no value (compare the multiset of values before and after), and stops on an unknown id. A display story for EntityIcon with every shape.

**F5. Editing contract**

- Create `CORE/contract/{editingGroup,editingSchemas}.ts`; extend the in-memory host in `PB/testing/host`. Change `AcquireLockResultSchema`, `CORE/contract/errors.ts`, and its readers in protocol-builder and Architect.
- Tests: every operation survives encoding and decoding; a repeated `requestId` writes once and returns the first result; `Apply` across four sections is one revision; a read-only lock without a holder shows its reason.

### Group A: areas, at the same time, after F

| Task                         | Moves (section) | Creates                                                                                                            | Architect files changed                                                                              |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| A1 Codebook                  | 4.1             | `PB/codebookPage/`                                                                                                 | `pages/CodebookPage.tsx`, `ducks/middleware/scrollPositionsListener`, `hooks/useProtocolUndoRedo.ts` |
| A2 Resources                 | 4.3             | `PB/resourcesPage/`, `CORE/resources/`                                                                             | `pages/AssetsPage.tsx`, `ducks/modules/protocol/assetManifest.ts`                                    |
| A3 Languages list and picker | 4.4             | `PB/languages/{LanguagesPage,LanguageList,LanguagePicker,languageChoices,useLanguageActions,useBaseLanguageOffer}` | `pages/LocalizationPage.tsx`                                                                         |
| A4 Translation table         | 4.4, the rest   | `PB/languages/table/`                                                                                              | none; A3 mounts the dialog                                                                           |
| A5 Summary                   | 4.5             | `PB/summary/`                                                                                                      | `pages/SummaryPage.tsx`, `ProjectNav/PrintProtocolAction.tsx`                                        |
| A6 Chooser and guards        | 4.7             | `PB/stageChooser/`, `PB/stages/`                                                                                   | `Timeline/*`                                                                                         |
| A7 Stage page parts          | 4.6             | `PB/stagePage/`                                                                                                    | `pages/StageEditorPage.tsx`, `ProjectNav/StageEditorNav.tsx`                                         |
| A8 Walkthroughs              | 4.6             | `PB/walkthrough/`, generator                                                                                       | `scripts/walkthrough-editor/*` and its tests                                                         |
| A9 Preview                   | 4.8             | `PB/preview/`                                                                                                      | `PreviewHost/launchPreview.ts`, `preview-main.tsx`, `ProjectNav/PreviewToolbarGroup.tsx`             |
| A10 Templates                | 4.9             | `packages/protocols/catalogue*`                                                                                    | `templates/index.ts`, `templates/sample-protocol.ts`                                                 |
| A11 Review core              | 4.10            | `CORE/review/`                                                                                                     | `workers/protocol-review/src/*`, `protocolReview/*`                                                  |
| A12 Files, creation, details | 4.12            | `PB/protocolFile/`, `PB/details/`, `CORE/download/bundleProtocol.ts`                                               | `NewProtocolDialog`, `protocolOpenDialogs.tsx`, `ProtocolInfoCard.tsx`, `utils/bundleProtocol.ts`    |

A3 and A4 agree on `TranslationTableDialog()` and `LanguagePicker`; A12 also uses `LanguagePicker`. A7 and A8 agree on `renderSectionWalkthroughButton`. In each case the first-named task commits the signature first.

Tests for every A task: the moved suite runs under `renderWithEditorHost`; the moved story passes axe at `error` with no rule disabled; one Architect test renders the real page over the real store and proves the seam. Specific assertions:

- **A1:** deleting an attribute in use names the stages and deletes nothing; in read-only every edit control is disabled with its reason; a usage link asks the host for `{ page: 'stage', stageId }`.
- **A2:** a replacement of another type is refused and the manifest is unchanged; `importUnavailable` disables import and shows the reason; the object URL is released on unmount; a thunk in a tab that lost ownership writes no bytes.
- **A3:** changing a language rewrites the open stage's unsaved wording; removing a language lists the form fields that it deletes.
- **A4:** `failed` keeps every typed value; a protocol that changed during the save keeps the other person's change; opening from Languages and closing goes back, opening by address replaces.
- **A5:** the summary of the sample protocol is the same document as before (compare against the snapshot recorded from the old component); a missing image shows its fallback.
- **A6:** `onChoose` receives the type; every stage type is offered once (compared with the schema).
- **A7:** the outline lists a section with an error; two stage pages keep separate drafts; Cancel with changes asks first.
- **A8:** the generated modules match the Markdown; every stage type has a guide; a guide loads only when opened (the loader is not called before).
- **A9:** the payload's protocol contains the unsaved stage; `startStage` is the open stage; each blocked reason disables Preview; a blocked popup is reported.
- **A10:** the catalogue equals the manifest; exactly two entries have files; every listed file exists.
- **A11:** the Worker's own suite and bundle check pass; core's prompt is byte-identical to the old one for one fixed request; no provider SDK enters core.
- **A12:** each of the three refusals shows its own content; the archive written by the moved `bundleProtocol` contains the same entries as before; a missing file is named.

### Group B: after the A tasks they use, at the same time

**B1. Issues** (after A1 to A4 and A7): section 4.11. Creates `PB/issues/`; changes `A/components/{Issues,ProtocolIssues}*`. Tests: each alert appears for a protocol that has the problem and is absent for one that does not; a withheld key with origin `testing` still produces the alert; no issue produces no button; each link names the right place.

**B2. Review interface** (after A11): section 4.10. Creates `PB/review/`; changes `A/ducks/modules/protocolReview.ts` (reduced to the adapter for the hosted service, storage and feedback), `A/components/ProtocolReview/ReviewProtocolAction.tsx`, `pages/ExperimentsPage.tsx`. Tests: the existing 3173 + 3927 lines, ported; without `hosted` only "Your own model" is offered; without `feedback` no rating, comment or sharing control exists; a fix over a changed protocol is planned again; a record is never sent to the server; an API key value never appears in the request.

### Group I: integration, in this order

**I1. Messages.** Run the script for each map, run `i18n:extract` in both packages, lower Architect's floor, remove the `protocolBuilder.outline.` test, delete the maps. Test: for every tag, each moved value equals the value before the move; `git diff` shows no new non-English string.

**I2. Clean-up.** `knip.json`, the REDCap overlay's imports and its type check, `scripts/buildtime/check-mapbox-tokens.mjs`, the wording editor (it scans `packages/`, so it should find the moved strings), CSP and CI tests that name the Worker. Changesets: one for the normal lane if anything is visible to users; a separate one for the Worker.

**I3. Proof that Architect is unchanged.** Architect e2e: codebook-and-summary, protocol-languages, translation-table-forms, resources, app-language, protocol-route-guard, app-functionality, attributes-in-text, skip-logic-rules, issues-panel, preview-finish, protocol-review, stage-editor-transactions, stage-undo-redo, timeline, toolbar-room, responsive, arabic, variable-role-conflicts. **No visual baseline may change.** A changed picture is a defect of the move, not a baseline to accept.

## 8. Risks

1. **The review state machine (B2)** is the largest rewrite: 2149 lines of Redux. Everything else is mostly a move.
2. **`translationDrafts` and `saveTranslations`** assume that a write is synchronous. Over a server it is not. A4 must test a slow and a failed `edit`.
3. **PR 2801 is still changing.** A move of about 60000 lines, of which 12000 are walkthrough scenes, conflicts with every fix made there. Start group A after it settles, or merge from it daily.
4. **CI time.** protocol-builder's suite is split across three runners by recorded duration. It gains about 25000 lines of tests and several stories.
5. **Architect's look** depends on tokens that Architect overrides. Two moved files use Architect-only colours (4.3, 4.7). I found them by grep of class names in `components/` and `lib/`; a colour used through a CSS file would not have been found.
6. **Withheld API keys** affect alerts, review fixes and preview (section 2). The server plan must include all three.
