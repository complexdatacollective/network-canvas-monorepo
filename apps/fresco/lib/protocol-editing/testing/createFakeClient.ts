import { isEqual } from 'es-toolkit';

import { createValue } from '@codaco/protocol-builder/host/createValue';
import type { EditorAccess } from '@codaco/protocol-builder/host/editorHost';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '@codaco/protocol-builder/testing/memoryEditorHost';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { ProtocolEditingClient } from '../client';
import { accessFor } from '../leaseAccess';
import type {
  LeaseView,
  Outcome,
  PublishReview,
  SaveState,
  SourceId,
} from '../viewModels';

type FakeClientOptions = Readonly<{
  /** The protocol of the draft, and of a version that is not in `versions`. */
  protocol: CurrentProtocol;
  versions?: Readonly<Partial<Record<SourceId, CurrentProtocol>>>;
  /** The files of the protocol's resources, by resource id. */
  resources?: Readonly<Record<string, Blob>>;
  /** This tab is editing unless this says otherwise. */
  lease?: LeaseView;
  saves?: SaveState;
  review?: Partial<Omit<PublishReview, 'sequence'>>;
  /**
   * What the published versions contain, by the id of the row. Null is a
   * version of an older schema. Any other version is the same as `protocol`.
   */
  published?: Readonly<Record<string, CurrentProtocol | null>>;
}>;

type FakeClient = Omit<ProtocolEditingClient, 'host'> &
  Readonly<{
    host: (source: SourceId) => MemoryEditorHost;
    /** What the server would report, such as that another person edits. */
    setLease: (lease: LeaseView) => void;
    setSaves: (saves: SaveState) => void;
    /** What another person has saved in the draft. */
    setProtocol: (protocol: CurrentProtocol) => void;
  }>;

const DONE: Outcome<null> = { data: null, error: null };
const EDITING: LeaseView = { status: 'editing', request: null };

/**
 * A `ProtocolEditingClient` that keeps everything in memory, for tests and
 * stories. When the lease changes, `host('draft')` returns a new host with the
 * stored protocol, because the access of a memory host never changes. A host
 * that was read before stays as it was, and the new one has only the files in
 * `resources`, without those that were imported since.
 */
export function createFakeClient({
  protocol,
  versions = {},
  resources,
  lease: initialLease = EDITING,
  saves: initialSaves = 'saved',
  review = {},
  published = {},
}: FakeClientOptions): FakeClient {
  const lease = createValue(initialLease);
  const saves = createValue(initialSaves);
  const versionHosts = new Map<SourceId, MemoryEditorHost>();
  let sequence = 0;

  const createDraftHost = (stored: CurrentProtocol, access: EditorAccess) => {
    const host = createMemoryEditorHost({
      protocol: stored,
      access,
      numbersStages: false,
      resources,
    });
    host.protocol.subscribe(() => {
      sequence += 1;
    });
    return host;
  };
  let draftHost = createDraftHost(protocol, accessFor(initialLease));

  const setLease = (next: LeaseView) => {
    const wasEditing = lease.readable.getSnapshot().status === 'editing';
    if (!wasEditing || next.status !== 'editing') {
      // Before the listeners are told, so that they read the new host.
      draftHost = createDraftHost(
        draftHost.protocol.getSnapshot().protocol,
        accessFor(next),
      );
    }
    lease.set(next);
  };

  const setProtocol = (next: CurrentProtocol) => {
    const current = lease.readable.getSnapshot();
    draftHost = createDraftHost(next, accessFor(current));
    lease.set({ ...current });
  };

  const versionHost = (source: SourceId) => {
    const existing = versionHosts.get(source);
    if (existing !== undefined) return existing;
    const host = createMemoryEditorHost({
      protocol: versions[source] ?? protocol,
      access: {
        state: 'readOnly',
        reason: {
          kind: 'publishedVersion',
          versionNumber: Number(source.slice(1)),
        },
      },
      numbersStages: false,
      resources,
    });
    versionHosts.set(source, host);
    return host;
  };

  const currentReview = (): PublishReview => ({
    nextVersion: 1,
    liveVersion: null,
    unchanged: false,
    issues: [],
    changes: [],
    dataChanges: [],
    basedOnOlderThanLive: null,
    staying: [],
    ...review,
    sequence,
  });

  return {
    host: (source) => (source === 'draft' ? draftHost : versionHost(source)),
    lease: {
      ...lease.readable,
      watch: () => undefined,
      acquire: () => {
        if (lease.readable.getSnapshot().status === 'free') setLease(EDITING);
      },
      release: () => {
        if (lease.readable.getSnapshot().status === 'editing') {
          setLease({ status: 'free' });
        }
      },
      request: () => {
        const current = lease.readable.getSnapshot();
        if (current.status === 'following') {
          setLease({ ...current, requested: true });
        }
        return Promise.resolve(DONE);
      },
      answer: (request, give) => {
        const current = lease.readable.getSnapshot();
        if (current.status === 'editing' && isEqual(current.request, request)) {
          setLease(
            give
              ? {
                  status: 'following',
                  editor: request.person,
                  tab: 'other-user',
                  openStageId: null,
                  savedAt: null,
                  canStartNow: false,
                  requested: false,
                }
              : EDITING,
          );
        }
        return Promise.resolve(DONE);
      },
      startNow: () => {
        setLease(EDITING);
        return Promise.resolve(DONE);
      },
      reportActivity: () => undefined,
      reportOpenStage: () => undefined,
    },
    saves: {
      ...saves.readable,
      settled: () =>
        Promise.resolve(typeof saves.readable.getSnapshot() === 'string'),
    },
    publish: {
      review: () => Promise.resolve({ data: currentReview(), error: null }),
      confirm: ({ reviewedSequence }) => {
        if (lease.readable.getSnapshot().status !== 'editing') {
          return Promise.resolve({ data: null, error: 'not-editor' });
        }
        const { sequence: latest, nextVersion } = currentReview();
        return Promise.resolve(
          reviewedSequence === latest
            ? { data: { versionNumber: nextVersion }, error: null }
            : { data: null, error: 'draft-changed' },
        );
      },
    },
    versions: {
      read: (rowId) => {
        const version = published[rowId];
        return Promise.resolve({
          data: version === undefined ? protocol : version,
          error: null,
        });
      },
      makeLive: () => Promise.resolve(DONE),
      editFrom: () =>
        Promise.resolve({ data: { status: 'open' }, error: null }),
      duplicate: () =>
        Promise.resolve({ data: { lineageId: 'copy' }, error: null }),
      discard: () => Promise.resolve({ data: 'discarded', error: null }),
    },
    setLease,
    setSaves: saves.set,
    setProtocol,
  };
}
