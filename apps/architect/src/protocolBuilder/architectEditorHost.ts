import { isEqual } from 'es-toolkit';

import { apiKeyOriginsOf } from '@codaco/protocol-builder-core/derived/issues';
import type {
  DownloadOutcome,
  EditorEvent,
  EditorHistory,
  EditorPreferences,
  EditorPreview,
  EditorResources,
  HistoryOutcome,
  ProtocolEditorHost,
  Readable,
  ResourceImportOutcome,
} from '@codaco/protocol-builder/host/editorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { posthog } from '~/analytics';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import {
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
import { protocolReview } from '~/ducks/modules/protocolReview';
import type { RootState } from '~/ducks/modules/root';
import { exportNetcanvas } from '~/ducks/modules/userActions/userActions';
import { getArchitectIntl } from '~/i18n/imperative';
import { getCanRedo, getCanUndo, getProtocol } from '~/selectors/protocol';
import { getBundledAssetUrl } from '~/templates/bundled-asset-url';
import {
  getAssetById,
  getAssetStoreVersion,
  getUnresolvedAssetIds,
  subscribeToAssetStore,
} from '~/utils/assetUtils';
import { getStoredProtocol } from '~/utils/protocolLibrary';
import { refusedCommitMessage } from '~/utils/protocolLockMessages';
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
import { createProtocolEditing } from './protocolEditing.ts';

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
  const { protocol, apply, edit } = createProtocolEditing(store);
  const openProtocolId = () => protocol.getSnapshot().protocolId;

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
    numbersStages: true,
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
    review: protocolReview,
    download,
    reportError: (error, context) => {
      reportError(error, { operation: context });
    },
    recordEvent,
  };
}
