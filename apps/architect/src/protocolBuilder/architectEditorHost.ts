import { isEqual } from 'es-toolkit';

import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { apiKeyOriginsOf } from '@codaco/protocol-builder-core/derived/issues';
import { applyProtocolOperation } from '@codaco/protocol-builder-core/operations/applyProtocolOperation';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import type {
  DownloadOutcome,
  EditorAccess,
  EditorEvent,
  EditorHistory,
  EditorPreferences,
  EditorPreview,
  EditorResources,
  EditorReviewStorage,
  EditOutcome,
  HistoryOutcome,
  ProtocolEditorHost,
  ProtocolSnapshot,
  Readable,
  ResourceImportOutcome,
} from '@codaco/protocol-builder/host/editorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { posthog } from '~/analytics';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import {
  protocolOperationApplied,
  redoWithNavigation,
  type TimelineOperationOutcome,
  undoWithNavigation,
} from '~/ducks/modules/activeProtocol';
import {
  dismissLanguageChooserNote,
  dismissMissingTranslations,
  getActiveProtocolId,
  getDismissedMissingTranslations,
  getLanguageChooserNoteDismissed,
  getPreviewEarlierStageData,
  getPreviewRespectSkipLogic,
  getPreviewUseSyntheticData,
  getProtocolLockState,
  type ProtocolLockState,
  setPreviewEarlierStageData,
  setPreviewRespectSkipLogic,
  setPreviewUseSyntheticData,
} from '~/ducks/modules/app';
import {
  addApiKeyAsset,
  type AssetImport,
  getImportAssetErrorInfo,
  importAssetAsync,
  type ImportAssetErrorInfo,
} from '~/ducks/modules/protocol/assetManifest';
import type { RootState } from '~/ducks/modules/root';
import { exportNetcanvas } from '~/ducks/modules/userActions/userActions';
import { getArchitectIntl } from '~/i18n/imperative';
import {
  readStoredOwnModel,
  readStoredProvider,
  writeStoredOwnModel,
  writeStoredProvider,
} from '~/protocolReview/browserState';
import {
  readReviewRecord,
  writeReviewRecord,
} from '~/protocolReview/reviewStore';
import { getCanRedo, getCanUndo, getProtocol } from '~/selectors/protocol';
import { getBundledAssetUrl } from '~/templates/bundled-asset-url';
import {
  getAssetById,
  getAssetStoreVersion,
  getUnresolvedAssetIds,
  subscribeToAssetStore,
} from '~/utils/assetUtils';
import { getStoredProtocol } from '~/utils/protocolLibrary';
import {
  refusedCommitError,
  refusedCommitMessage,
} from '~/utils/protocolLockMessages';
import { reportError } from '~/utils/reportError';

import type { ArchitectStore } from './architectStore.ts';
import {
  currentPlace,
  EditorLink,
  goToPlace,
  leaveTranslations,
  type NavigateTo,
} from './editorNavigation.tsx';
import { pathToPlace, placeToPath } from './editorPlaces.ts';

const OPEN_IN_OTHER_TAB: ReadOnlyReason = { kind: 'ownOtherTab' };
const EDITING: EditorAccess = { state: 'editing' };

const readOnlyFor = (lockState: ProtocolLockState): EditorAccess => ({
  state: 'readOnly',
  reason: OPEN_IN_OTHER_TAB,
  saveRefusal: refusedCommitError(lockState, 'nested-editor') ?? undefined,
});
const ACCESS: Record<ProtocolLockState, EditorAccess> = {
  'owned': EDITING,
  'open-elsewhere': readOnlyFor('open-elsewhere'),
  'reclaim-blocked': readOnlyFor('reclaim-blocked'),
};

let protocolsSeen = 0;
const revisions = new WeakMap<CurrentProtocol, string>();

/**
 * Every host in this tab gives one protocol object the same revision and no two
 * objects share one, so a revision that was read on one page is still correct
 * on the next.
 */
const revisionOf = (protocol: CurrentProtocol): string => {
  const known = revisions.get(protocol);
  if (known !== undefined) return known;
  protocolsSeen += 1;
  const revision = String(protocolsSeen);
  revisions.set(protocol, revision);
  return revision;
};

/** `select` over the store, the same object for as long as it is equal. */
const readFromStore = <T>(
  store: ArchitectStore,
  select: (state: RootState) => T,
): Readable<T> => {
  let last = select(store.getState());
  return {
    subscribe: store.subscribe,
    getSnapshot: () => {
      const next = select(store.getState());
      if (!isEqual(next, last)) last = next;
      return last;
    },
  };
};

const readProtocol = (store: ArchitectStore): Readable<ProtocolSnapshot> => {
  const read = (last?: ProtocolSnapshot): ProtocolSnapshot => {
    const state = store.getState();
    const protocol = getProtocol(state);
    if (protocol === null) {
      // The protocol closes before the page that shows it does.
      if (last === undefined) throw new Error('No protocol is open');
      return last;
    }
    const protocolId = getActiveProtocolId(state) ?? '';
    const access = ACCESS[getProtocolLockState(state)];
    return last !== undefined &&
      last.protocol === protocol &&
      last.protocolId === protocolId &&
      last.access === access
      ? last
      : { protocolId, revision: revisionOf(protocol), protocol, access };
  };
  let snapshot = read();
  return {
    subscribe: store.subscribe,
    getSnapshot: () => {
      snapshot = read(snapshot);
      return snapshot;
    },
  };
};

/** The resources without a stored file, asked for only while something listens. */
const readMissingFiles = (
  store: ArchitectStore,
): Readable<ReadonlySet<string>> => {
  const listeners = new Set<() => void>();
  let missing: ReadonlySet<string> = new Set();
  let asked:
    | Readonly<{
        manifest: CurrentProtocol['assetManifest'];
        protocolId: string | null;
        version: number;
      }>
    | undefined;
  let stop: (() => void) | undefined;

  const ask = async () => {
    const state = store.getState();
    const question = {
      manifest: getProtocol(state)?.assetManifest,
      protocolId: getActiveProtocolId(state),
      version: getAssetStoreVersion(),
    };
    if (
      asked?.manifest === question.manifest &&
      asked?.protocolId === question.protocolId &&
      asked?.version === question.version
    ) {
      return;
    }
    asked = question;
    try {
      const ids = await getUnresolvedAssetIds(
        question.manifest,
        question.protocolId ?? undefined,
      );
      const next = new Set(ids);
      if (asked !== question || isEqual(next, missing)) return;
      missing = next;
      for (const listener of Array.from(listeners)) listener();
    } catch (error) {
      reportError(error, { operation: 'findMissingResources' });
    }
  };

  const refresh = () => void ask();
  const start = () => {
    const stopStore = store.subscribe(refresh);
    const stopFiles = subscribeToAssetStore(refresh);
    refresh();
    return () => {
      stopStore();
      stopFiles();
    };
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      stop ??= start();
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        stop?.();
        stop = undefined;
      };
    },
    getSnapshot: () => missing,
  };
};

const failedImport = ({
  filename,
  code,
  detail,
  message,
  localizedMessage,
}: ImportAssetErrorInfo): ResourceImportOutcome => ({
  status: 'failed',
  failure: {
    fileName: filename,
    code: code ?? 'IMPORT_FAILED',
    message:
      localizedMessage === undefined
        ? message
        : getArchitectIntl().formatMessage(
            localizedMessage.message,
            localizedMessage.values,
          ),
    ...(detail !== undefined && { detail }),
  },
});

const readBlob = async (
  resourceId: string,
  protocolId: string,
): Promise<Blob | null> => {
  const file = await getAssetById(resourceId, protocolId);
  if (file === undefined) return null;
  return typeof file.data === 'string' ? new Blob([file.data]) : file.data;
};

const historyOutcome = ({
  applied,
  navigatedTo,
}: TimelineOperationOutcome): Promise<HistoryOutcome> =>
  Promise.resolve({
    applied,
    movedTo: navigatedTo === null ? null : pathToPlace(navigatedTo, ''),
  });

const recordEvent = (event: EditorEvent) => {
  // `launchPreview` records this one itself, with more about the protocol.
  if (event.name === 'protocol_previewed') return;
  const { name, ...properties } = event;
  posthog.capture(name, properties);
};

const reviewStorage: EditorReviewStorage = {
  read: readReviewRecord,
  write: writeReviewRecord,
  readSettings: () => ({
    writer: readStoredProvider(),
    ownModel: readStoredOwnModel(),
  }),
  writeSettings: ({ writer, ownModel }) => {
    writeStoredProvider(writer);
    if (ownModel !== null) writeStoredOwnModel(ownModel);
  },
};

type ArchitectEditorHostOptions = Readonly<{
  store: ArchitectStore;
  adapter: ProtocolEditorHost['adapter'];
  /** The router's, so that its guards ask about unsaved work. */
  navigate: NavigateTo;
}>;

/**
 * What the pages of the protocol editor use in Architect: this tab's store,
 * the files in this browser and the addresses of Architect's own pages.
 */
export function createArchitectEditorHost({
  store,
  adapter,
  navigate,
}: ArchitectEditorHostOptions): ProtocolEditorHost {
  const protocol = readProtocol(store);
  const openProtocolId = () => protocol.getSnapshot().protocolId;

  const apply = (
    operation: ProtocolOperation,
    { inPreviousStep }: Readonly<{ inPreviousStep: boolean }>,
  ): EditOutcome => {
    const before = protocol.getSnapshot();
    if (before.access.state !== 'editing') {
      return { status: 'readOnly', reason: OPEN_IN_OTHER_TAB };
    }
    try {
      const result = applyProtocolOperation(before.protocol, operation, {
        revision: before.revision,
      });
      if (result.status === 'refused') return result;
      if (result.status === 'changed') {
        const applied = protocolOperationApplied(result.protocol);
        store.dispatch(
          inPreviousStep
            ? { ...applied, meta: { skipTimeline: true } }
            : applied,
        );
      }
      const after = protocol.getSnapshot();
      return {
        status: result.status === 'changed' ? 'saved' : 'unchanged',
        protocol: after.protocol,
        revision: after.revision,
      };
    } catch (error) {
      reportError(error, { operation: operation.type });
      return { status: 'failed', retryable: false };
    }
  };
  const edit: ProtocolEditorHost['edit'] = (operation) =>
    Promise.resolve(apply(operation, { inPreviousStep: false }));

  const history: EditorHistory = {
    state: readFromStore(store, (state) => ({
      canUndo: getCanUndo(state),
      canRedo: getCanRedo(state),
    })),
    undo: () => historyOutcome(store.dispatch(undoWithNavigation())),
    redo: () => historyOutcome(store.dispatch(redoWithNavigation())),
  };

  const importFile = async (
    input: AssetImport,
  ): Promise<ResourceImportOutcome> => {
    const result = await store.dispatch(importAssetAsync(input));
    if (importAssetAsync.fulfilled.match(result)) {
      const { id, duplicateCount } = result.payload;
      return {
        status: 'imported',
        resourceId: id,
        duplicateRows: duplicateCount,
      };
    }
    return failedImport(
      result.payload ?? getImportAssetErrorInfo(result.error, input.file.name),
    );
  };

  const replaceFile: EditorResources['replaceFile'] = async ({
    resourceId,
    file,
    mode,
  }) => {
    const { assetManifest = {} } = protocol.getSnapshot().protocol;
    const previous = Object.hasOwn(assetManifest, resourceId)
      ? assetManifest[resourceId]
      : undefined;
    const notReplaced = () =>
      failedImport(
        getImportAssetErrorInfo(
          new Error(`Resource ${resourceId} was not replaced`),
          file.name,
        ),
      );
    if (previous === undefined || previous.type === 'apikey') {
      return notReplaced();
    }
    if (mode === 'repairMissing') {
      return await importFile({
        file,
        name: previous.name,
        replaceAssetId: resourceId,
        expectedType: previous.type,
      });
    }
    const outcome = await importFile({ file, expectedType: previous.type });
    if (outcome.status === 'failed') return outcome;
    const replaced = apply(
      {
        type: 'replaceResource',
        resourceId,
        replacementId: outcome.resourceId,
      },
      { inPreviousStep: true },
    );
    // `unchanged`: nothing used the resource.
    return replaced.status === 'saved' || replaced.status === 'unchanged'
      ? outcome
      : notReplaced();
  };

  const resources: EditorResources = {
    // Without storage, a file is kept in memory until the tab closes.
    importUnavailable: { subscribe: () => () => {}, getSnapshot: () => null },
    importFile: ({ file }) => importFile({ file }),
    addApiKey: ({ name, value }) => {
      const refusal = refusedCommitMessage(
        getProtocolLockState(store.getState()),
        'api-key',
        getArchitectIntl(),
      );
      if (refusal !== null) {
        return Promise.resolve(
          failedImport({
            filename: name,
            code: 'PROTOCOL_NOT_OWNED_HERE',
            message: refusal,
          }),
        );
      }
      const added = store.dispatch(addApiKeyAsset(name, value));
      return Promise.resolve({
        status: 'imported',
        resourceId: added.payload.id,
        duplicateRows: 0,
      });
    },
    replaceFile,
    remove: (resourceId) => edit({ type: 'removeResource', resourceId }),
    openUrl: async (resourceId) => {
      const blob = await readBlob(resourceId, openProtocolId());
      if (blob === null) {
        // The media of the sample protocols comes with Architect.
        const asset =
          protocol.getSnapshot().protocol.assetManifest?.[resourceId];
        const url =
          asset === undefined || asset.type === 'apikey'
            ? null
            : await getBundledAssetUrl(asset.source);
        return url === null ? null : { url, release: () => {} };
      }
      const url = URL.createObjectURL(blob);
      return { url, release: () => URL.revokeObjectURL(url) };
    },
    readBlob: (resourceId) => readBlob(resourceId, openProtocolId()),
    missing: readMissingFiles(store),
    apiKeyOrigins: {
      subscribe: store.subscribe,
      getSnapshot: () => apiKeyOriginsOf(protocol.getSnapshot().protocol),
    },
  };

  const preview: EditorPreview = {
    options: readFromStore(store, (state) => ({
      useSyntheticData: getPreviewUseSyntheticData(state),
      earlierStageData: getPreviewEarlierStageData(state),
      respectSkipLogic: getPreviewRespectSkipLogic(state),
    })),
    setOptions: ({ useSyntheticData, earlierStageData, respectSkipLogic }) => {
      if (useSyntheticData !== undefined) {
        store.dispatch(setPreviewUseSyntheticData(useSyntheticData));
      }
      if (earlierStageData !== undefined) {
        store.dispatch(setPreviewEarlierStageData(earlierStageData));
      }
      if (respectSkipLogic !== undefined) {
        store.dispatch(setPreviewRespectSkipLogic(respectSkipLogic));
      }
    },
    // The browser allows the window only in the click itself, so a preview that
    // is known already does not wait.
    open: (launch) =>
      launch instanceof Promise
        ? launch.then((known) =>
            known === null ? { kind: 'withdrawn' } : launchPreview(known),
          )
        : launchPreview(launch),
  };

  const preferences: EditorPreferences = {
    dismissedMissingTranslations: readFromStore(store, (state) =>
      getDismissedMissingTranslations(state, openProtocolId()),
    ),
    dismissMissingTranslations: (count) => {
      store.dispatch(dismissMissingTranslations(openProtocolId(), count));
    },
    languageChooserNoteDismissed: readFromStore(store, (state) =>
      getLanguageChooserNoteDismissed(state, openProtocolId()),
    ),
    dismissLanguageChooserNote: () => {
      store.dispatch(dismissLanguageChooserNote(openProtocolId()));
    },
  };

  /** Another tab may have saved over what this one shows. */
  const protocolToDownload = async () => {
    const { protocol: shown, protocolId, access } = protocol.getSnapshot();
    if (access.state === 'editing') return { protocol: shown, protocolId };
    const row = await getStoredProtocol(protocolId);
    if (!row) throw new Error('No saved copy of the open protocol to export');
    return { protocol: row.protocol, protocolId };
  };

  const download = async (): Promise<DownloadOutcome> => {
    try {
      const result = await store
        .dispatch(exportNetcanvas(await protocolToDownload()))
        .unwrap();
      switch (result.status) {
        case 'download-refused':
          return { status: 'refused', refusals: [result.problem] };
        case 'unresolved-assets':
          return { status: 'missingFiles', names: result.assetNames };
        case 'exported':
        default:
          return { status: 'downloaded' };
      }
    } catch (error) {
      reportError(error, { operation: 'downloadProtocol' });
      return { status: 'failed' };
    }
  };

  return {
    appName: 'Architect',
    adapter,
    protocol,
    edit,
    history,
    links: {
      current: currentPlace,
      href: placeToPath,
      navigate: (place, options) =>
        goToPlace(navigate, place, options?.replace),
      leaveTranslations: () => leaveTranslations(navigate),
      Link: EditorLink,
    },
    resources,
    preview,
    preferences,
    review: { storage: reviewStorage },
    download,
    reportError: (error, context) => {
      reportError(error, { operation: context });
    },
    recordEvent,
  };
}
