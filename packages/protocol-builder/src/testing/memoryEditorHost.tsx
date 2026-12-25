import { Effect } from 'effect';
import { isEqual } from 'es-toolkit';
import type { MouseEvent } from 'react';
import { v4 as uuid } from 'uuid';

import { SectionsLocked } from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';
import { apiKeyOriginsOf } from '@codaco/protocol-builder-core/derived/issues';
import { applyProtocolOperation } from '@codaco/protocol-builder-core/operations/applyProtocolOperation';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import {
  emptyReviewRecord,
  type StoredReviewRecord,
} from '@codaco/protocol-builder-core/review/record';
import {
  protocolSections,
  SETTINGS_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type {
  EditOutcome,
  EditorAccess,
  EditorLinks,
  EditorPlace,
  EditorReview,
  HistoryOutcome,
  PreviewOptions,
  ProtocolEditorHost,
  ProtocolSnapshot,
  Readable,
  ResourceImportOutcome,
} from '../host/editorHost.ts';
import type { ReviewBrowserSettings } from '../review/reviewSession.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from './host/createInMemoryHost.ts';

export type MemoryEditorHostOptions = Readonly<{
  protocol: CurrentProtocol;
  /** The researcher may edit unless this says otherwise. */
  access?: EditorAccess;
  /** The app numbers its stages unless this says otherwise. */
  numbersStages?: boolean;
  /** The files of the protocol's resources, by resource id. */
  resources?: Readonly<Record<string, Blob>>;
  /**
   * What the protocol review starts from. Without a service, a review can only
   * be written by the researcher's own model.
   */
  review?: Pick<EditorReview, 'hosted' | 'feedback'> &
    Readonly<{
      record?: Omit<StoredReviewRecord, 'protocolId'>;
      settings?: ReviewBrowserSettings;
    }>;
}>;

export type MemoryEditorHost = ProtocolEditorHost & {
  /** Every place that a link or `navigate` led to, in order. */
  places: EditorPlace[];
  /** Every operation that `edit` was given while the host could write. */
  operations: ProtocolOperation[];
};

type Asset = NonNullable<CurrentProtocol['assetManifest']>[string];

type Step = Readonly<{ protocol: CurrentProtocol; place: EditorPlace | null }>;

const NOT_APPLIED: HistoryOutcome = { applied: false, movedTo: null };
const EDITING: EditorAccess = { state: 'editing' };

const href = (to: EditorPlace) => `#${encodeURIComponent(JSON.stringify(to))}`;

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

const createValue = <T,>(initial: T) => {
  const listeners = new Set<() => void>();
  let value = initial;
  const readable: Readable<T> = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => value,
  };
  return {
    readable,
    set: (next: T) => {
      value = next;
      for (const listener of Array.from(listeners)) listener();
    },
  };
};

const fileAssetType = (
  file: File,
): 'image' | 'audio' | 'video' | 'geojson' | 'network' | undefined => {
  for (const type of ['image', 'audio', 'video'] as const) {
    if (file.type.startsWith(`${type}/`)) return type;
  }
  if (/\.geojson$/iu.test(file.name)) return 'geojson';
  if (/\.(?:csv|json)$/iu.test(file.name)) return 'network';
  return undefined;
};

const importFailure = (
  file: File,
  code: string,
  message: string,
): ResourceImportOutcome => ({
  status: 'failed',
  failure: { fileName: file.name, code, message },
});

/**
 * A `ProtocolEditorHost` that keeps everything in memory, for tests and
 * stories. The protocol is in the in-memory section host, so a stage saved
 * through `adapter` and an operation given to `edit` change the same protocol.
 */
export function createMemoryEditorHost({
  protocol: initial,
  access = EDITING,
  numbersStages,
  resources: files = {},
  review = {},
}: MemoryEditorHostOptions): MemoryEditorHost {
  const seededAssets = Object.entries(initial.assetManifest ?? {});
  const host = createInMemoryHost({
    sections: Object.fromEntries(protocolSections(initial)),
    assetContent: Object.fromEntries(
      seededAssets.flatMap(([id, asset]) => {
        const file = files[id];
        return file !== undefined && asset.type !== 'apikey'
          ? [[asset.source, file]]
          : [];
      }),
    ),
  });
  return createEditorHostOver(host, {
    protocol: initial,
    access,
    numbersStages,
    review,
  });
}

/**
 * A `ProtocolEditorHost` over a section host that exists already, so that a
 * stage editor and the pages around it change the same protocol.
 */
export function createEditorHostOver(
  host: InMemoryHost,
  {
    protocol: madeFrom,
    access = EDITING,
    numbersStages = true,
    review = {},
    tolerateStageOrder,
  }: Pick<MemoryEditorHostOptions, 'access' | 'numbersStages' | 'review'> &
    Readonly<{
      /** The protocol that the sections were made from, when there is one. */
      protocol?: CurrentProtocol;
      /**
       * Leaves out a stage that the stage order does not name, for a test that
       * writes a stage as a collaborator before the order names it.
       */
      tolerateStageOrder?: boolean;
    }> = {},
): MemoryEditorHost {
  const { store, protocolId } = host;

  const assembled = (): CurrentProtocol =>
    assembledCurrentProtocol(
      Object.fromEntries(
        store.sectionIds().map((id) => [id, store.read(id).document]),
      ),
      { tolerateStageOrder },
    );
  const initial = madeFrom ?? assembled();

  const places: EditorPlace[] = [];
  const operations: ProtocolOperation[] = [];
  const reasonForReadOnly: ReadOnlyReason | null =
    access.state === 'editing'
      ? null
      : access.state === 'readOnly'
        ? access.reason
        : { kind: 'unavailable' };

  let revision = 0;
  const snapshot = createValue<ProtocolSnapshot>({
    protocolId,
    revision: '0',
    protocol: initial,
    access,
  });
  const historyState = createValue({ canUndo: false, canRedo: false });
  const place = createValue<EditorPlace | null>(null);
  let visited: (EditorPlace | null)[] = [null];
  let past: Step[] = [];
  let future: Step[] = [];
  /** The protocol that is being written, when it is known whole. */
  let writing: CurrentProtocol | null = null;
  /** Whether a write is part of a step that the history has already. */
  let inKnownStep = false;

  const currentProtocol = () => snapshot.readable.getSnapshot().protocol;

  store.subscribe(() => {
    const protocol = writing ?? assembled();
    if (!inKnownStep) {
      past = [
        ...past,
        { protocol: currentProtocol(), place: place.readable.getSnapshot() },
      ];
      future = [];
    }
    revision += 1;
    snapshot.set({
      protocolId,
      revision: String(revision),
      protocol,
      access,
    });
    historyState.set({
      canUndo: past.length > 0,
      canRedo: future.length > 0,
    });
  });

  const write = (protocol: CurrentProtocol) => {
    writing = protocol;
    try {
      store.replaceSections(protocolSections(protocol));
    } finally {
      writing = null;
    }
  };

  const edit = (operation: ProtocolOperation): Promise<EditOutcome> => {
    if (reasonForReadOnly !== null) {
      return Promise.resolve({ status: 'readOnly', reason: reasonForReadOnly });
    }
    operations.push(operation);
    const before = snapshot.readable.getSnapshot();
    const result = applyProtocolOperation(before.protocol, operation, {
      revision: before.revision,
    });
    if (result.status === 'refused') return Promise.resolve(result);
    if (result.status === 'changed') write(result.protocol);
    const after = snapshot.readable.getSnapshot();
    return Promise.resolve({
      status: result.status === 'changed' ? 'saved' : 'unchanged',
      protocol: after.protocol,
      revision: after.revision,
    });
  };

  const goTo = (next: EditorPlace, replace = false) => {
    places.push(next);
    visited = [...(replace ? visited.slice(0, -1) : visited), next];
    place.set(next);
  };

  const step = (
    from: readonly Step[],
    move: (taken: Step) => void,
  ): HistoryOutcome => {
    const taken = from.at(-1);
    if (reasonForReadOnly !== null || taken === undefined) return NOT_APPLIED;
    move(taken);
    inKnownStep = true;
    try {
      write(taken.protocol);
    } finally {
      inKnownStep = false;
    }
    const movedTo =
      taken.place === null || isEqual(taken.place, place.readable.getSnapshot())
        ? null
        : taken.place;
    if (movedTo !== null) goTo(movedTo);
    return { applied: true, movedTo };
  };

  const Link: EditorLinks['Link'] = ({
    place: to,
    className,
    onClick,
    children,
  }) => (
    <a
      href={href(to)}
      className={className}
      onClick={(event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        onClick?.();
        goTo(to);
      }}
    >
      {children}
    </a>
  );

  const fileOf = (protocol: CurrentProtocol, id: string): Blob | null => {
    const asset = protocol.assetManifest?.[id];
    return asset === undefined || asset.type === 'apikey'
      ? null
      : (host.resources.content(asset.source) ?? null);
  };

  const missingFrom = (protocol: CurrentProtocol): ReadonlySet<string> =>
    new Set(
      Object.entries(protocol.assetManifest ?? {}).flatMap(([id, asset]) =>
        asset.type !== 'apikey' && fileOf(protocol, id) === null ? [id] : [],
      ),
    );
  const missing = createValue(missingFrom(initial));
  const refreshMissing = () => {
    const next = missingFrom(currentProtocol());
    if (!isEqual(next, missing.readable.getSnapshot())) missing.set(next);
  };
  snapshot.readable.subscribe(refreshMissing);

  const withAsset = (id: string, asset: Asset): CurrentProtocol => {
    const protocol = currentProtocol();
    return {
      ...protocol,
      assetManifest: { ...protocol.assetManifest, [id]: asset },
    };
  };

  const storeFile = async (
    file: File,
    { id, expected }: Readonly<{ id: string; expected?: string }>,
  ): Promise<ResourceImportOutcome> => {
    if (reasonForReadOnly !== null) {
      return importFailure(
        file,
        'READ_ONLY',
        'You can only read this protocol.',
      );
    }
    const type = fileAssetType(file);
    if (type === undefined) {
      return importFailure(
        file,
        'UNSUPPORTED_TYPE',
        'This type of file is not supported.',
      );
    }
    if (expected !== undefined && type !== expected) {
      return importFailure(
        file,
        'REPLACEMENT_TYPE_MISMATCH',
        'The new file must be the same type as the file it replaces.',
      );
    }
    const source = await host.resources.commitContent(file, file.name);
    write(withAsset(id, { type, name: file.name, source }));
    refreshMissing();
    return { status: 'imported', resourceId: id, duplicateRows: 0 };
  };

  const previewOptions = createValue<PreviewOptions>({
    useSyntheticData: true,
    earlierStageData: true,
    respectSkipLogic: true,
  });
  const dismissedMissing = createValue<number | null>(null);
  const noteDismissed = createValue(false);
  const reviews = new Map<string, StoredReviewRecord>(
    review.record && [[protocolId, { protocolId, ...review.record }]],
  );
  let reviewSettings: ReviewBrowserSettings = review.settings ?? {
    writer: 'own',
    ownModel: null,
  };

  return {
    appName: 'Example app',
    numbersStages,
    adapter:
      reasonForReadOnly === null
        ? host.adapter
        : readOnlyAdapter(host, reasonForReadOnly),
    protocol: snapshot.readable,
    edit,
    history: {
      state: historyState.readable,
      undo: () =>
        Promise.resolve(
          step(past, (taken) => {
            past = past.slice(0, -1);
            future = [
              ...future,
              { protocol: currentProtocol(), place: taken.place },
            ];
          }),
        ),
      redo: () =>
        Promise.resolve(
          step(future, (taken) => {
            future = future.slice(0, -1);
            past = [
              ...past,
              { protocol: currentProtocol(), place: taken.place },
            ];
          }),
        ),
    },
    links: {
      current: place.readable,
      href,
      navigate: (to, options) => goTo(to, options?.replace),
      leaveTranslations: () => {
        if (visited.at(-2)?.page !== 'languages') {
          goTo({ page: 'languages' }, true);
          return;
        }
        visited = visited.slice(0, -1);
        places.push({ page: 'languages' });
        place.set({ page: 'languages' });
      },
      Link,
    },
    resources: {
      importUnavailable: createValue<string | null>(null).readable,
      importFile: ({ file }) => storeFile(file, { id: uuid() }),
      addApiKey: ({ name, value }) => {
        if (reasonForReadOnly !== null) {
          return Promise.resolve({
            status: 'failed',
            failure: {
              fileName: name,
              code: 'READ_ONLY',
              message: 'You can only read this protocol.',
            },
          });
        }
        const resourceId = uuid();
        write(withAsset(resourceId, { type: 'apikey', name, value }));
        return Promise.resolve({
          status: 'imported',
          resourceId,
          duplicateRows: 0,
        });
      },
      replaceFile: async ({ resourceId, file, mode }) => {
        const expected = currentProtocol().assetManifest?.[resourceId]?.type;
        if (expected === undefined) {
          return importFailure(file, 'NOT_FOUND', 'The resource was removed.');
        }
        if (mode === 'repairMissing') {
          return await storeFile(file, { id: resourceId, expected });
        }
        const outcome = await storeFile(file, { id: uuid(), expected });
        if (outcome.status === 'failed') return outcome;
        inKnownStep = true;
        const replacing = edit({
          type: 'replaceResource',
          resourceId,
          replacementId: outcome.resourceId,
        });
        inKnownStep = false;
        const replaced = await replacing;
        // `unchanged`: nothing used the resource.
        return replaced.status === 'saved' || replaced.status === 'unchanged'
          ? outcome
          : importFailure(file, 'NOT_REPLACED', 'The file was not replaced.');
      },
      remove: (resourceId) => edit({ type: 'removeResource', resourceId }),
      openUrl: (resourceId) => {
        const file = fileOf(currentProtocol(), resourceId);
        if (file === null) return Promise.resolve(null);
        const url = URL.createObjectURL(file);
        return Promise.resolve({
          url,
          release: () => URL.revokeObjectURL(url),
        });
      },
      readBlob: (resourceId) =>
        Promise.resolve(fileOf(currentProtocol(), resourceId)),
      missing: missing.readable,
      apiKeyOrigins: {
        subscribe: snapshot.readable.subscribe,
        getSnapshot: () => apiKeyOriginsOf(currentProtocol()),
      },
    },
    preview: {
      options: previewOptions.readable,
      setOptions: (change) =>
        previewOptions.set({
          ...previewOptions.readable.getSnapshot(),
          ...change,
        }),
      open: async (launch) => ({
        kind: (await launch) === null ? 'withdrawn' : 'delivered',
      }),
    },
    preferences: {
      dismissedMissingTranslations: dismissedMissing.readable,
      dismissMissingTranslations: (count) => dismissedMissing.set(count),
      languageChooserNoteDismissed: noteDismissed.readable,
      dismissLanguageChooserNote: () => noteDismissed.set(true),
    },
    review: {
      storage: {
        read: (id) => Promise.resolve(reviews.get(id) ?? emptyReviewRecord(id)),
        write: (record) => {
          reviews.set(record.protocolId, record);
          return Promise.resolve();
        },
        readSettings: () => reviewSettings,
        writeSettings: (settings) => {
          reviewSettings = settings;
        },
      },
      hosted: review.hosted,
      feedback: review.feedback,
    },
    download: () => Promise.resolve({ status: 'downloaded' }),
    reportError: () => undefined,
    recordEvent: () => undefined,
    places,
    operations,
  };
}

/** The protocol to read, with every write refused for `reason`. */
function readOnlyAdapter(
  { adapterWith, handle }: ReturnType<typeof createInMemoryHost>,
  reason: ReadOnlyReason,
) {
  const holder = holderFor(reason);
  const named = holder === undefined ? {} : { holder };
  const refuse = () =>
    Effect.fail(
      new SectionsLocked({
        blocked: [{ sectionId: SETTINGS_SECTION, ...named }],
      }),
    );
  return adapterWith({
    AcquireLock: (input) =>
      Effect.map(handle.GetSection(input), (section) => ({
        lock: 'readOnly',
        ...section,
        ...named,
        reason,
      })),
    Create: refuse,
    Delete: refuse,
    RefactorDeleteVariable: refuse,
    RefactorDeleteEntityType: refuse,
    RefactorSetEdgeTypeDirection: refuse,
  });
}

/** Whoever is editing instead, for a reason that names a person. */
function holderFor(reason: ReadOnlyReason): Presence | undefined {
  if (reason.kind !== 'person' && reason.kind !== 'leaseLost') return undefined;
  return reason.displayName === undefined
    ? undefined
    : {
        sessionId: 'another-session',
        userId: 'another-user',
        displayName: reason.displayName,
        mode: 'editing',
      };
}
