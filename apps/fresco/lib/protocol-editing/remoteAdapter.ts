import { createId } from '@paralleldrive/cuid2';
import { Effect, Queue, Redacted, Stream } from 'effect';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import {
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type { ProtocolEvent } from '@codaco/protocol-builder-core/contract/schemas';
import type { ReportCallFailure } from '@codaco/protocol-builder-core/host/callFailures';
import { fixedHostSession } from '@codaco/protocol-builder-core/host/fixedHostSession';
import {
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { makeInProcessHost } from '@codaco/protocol-builder/host/inProcess';

import type { DraftFeed } from './draftFeed';
import type { DraftWriter } from './draftWriter';
import { accessFor } from './leaseAccess';
import type { LeaseClient } from './leaseClient';
import { PAGE_CALLER } from './pageCaller';
import type { RemoteConnection } from './remoteConnection';
import { failed } from './resourceFailure';
import { stageFile } from './stageFile';

type RemoteAdapterOptions = Readonly<{
  connection: Pick<RemoteConnection, 'ask'>;
  feed: DraftFeed;
  lease: Pick<LeaseClient, 'view' | 'fence'>;
  write: DraftWriter['write'];
  reportFailure: ReportCallFailure;
}>;

type Lock = Readonly<{ fence: bigint; contentHash: string }>;

/**
 * What the shared editor calls. It reads from what this page already has, and
 * only a change or a resource goes to the server.
 */
export function createRemoteAdapter({
  connection,
  feed,
  lease,
  write,
  reportFailure,
}: RemoteAdapterOptions) {
  const { ask } = connection;
  const locks = new Map<ProtocolSectionId, Lock>();

  const sectionOf = (id: ProtocolSectionId) =>
    Effect.suspend(() => {
      const section = feed.sections().get(id);
      return section === undefined
        ? Effect.fail(new SectionNotFound({ sectionId: id }))
        : Effect.succeed({
            document: Redacted.make(section.document),
            revision: section.revision,
          });
    });

  /** The lease, once the server has said who has it. */
  const knownLease = Effect.promise(
    () =>
      new Promise<ReturnType<LeaseClient['view']['getSnapshot']>>((resolve) => {
        const settle = () => {
          const view = lease.view.getSnapshot();
          if (view.status === 'connecting') return;
          stop();
          resolve(view);
        };
        const stop = lease.view.subscribe(settle);
        settle();
      }),
  );

  /** This refusal keeps the text in an open stage. `NotLockHolder` drops it. */
  const locked = (id: ProtocolSectionId) => () => {
    const [holder] =
      lease.view.getSnapshot().status === 'following' ? feed.presence() : [];
    return new SectionsLocked({
      blocked: [{ sectionId: id, ...(holder && { holder }) }],
    });
  };

  /**
   * Whether a section was opened under an earlier lease and has changed since.
   * What the editor has is then older than what somebody else saved.
   */
  const isOutdated = (id: ProtocolSectionId) => {
    const lock = locks.get(id);
    return (
      lock !== undefined &&
      lock.fence !== lease.fence() &&
      lock.contentHash !== feed.sections().get(id)?.revision.contentHash
    );
  };
  const keepLocks = (ids: readonly ProtocolSectionId[]) =>
    Effect.sync(() => {
      const fence = lease.fence();
      for (const id of ids) {
        const section = feed.sections().get(id);
        if (!locks.has(id) || fence === null || section === undefined) continue;
        locks.set(id, { fence, contentHash: section.revision.contentHash });
      }
    });

  const events: Stream.Stream<ProtocolEvent> = Stream.callback((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        Queue.offerAllUnsafe(queue, feed.replay());
        return feed.subscribe((news) => {
          Queue.offerAllUnsafe(queue, news);
        });
      }),
      (stop) => Effect.sync(stop),
    ),
  );

  const handlers = ProtocolBuilderGroup.toLayer({
    AcquireLock: Effect.fnUntraced(function* ({ sectionId: id }) {
      const view = yield* knownLease;
      const section = yield* sectionOf(id);
      const fence = lease.fence();
      if (fence !== null) {
        locks.set(id, { fence, contentHash: section.revision.contentHash });
        return { lock: 'held' as const, ...section };
      }
      const access = accessFor(view);
      const [holder] = view.status === 'following' ? feed.presence() : [];
      return {
        lock: 'readOnly' as const,
        ...section,
        ...(holder && { holder }),
        reason:
          access.state === 'readOnly'
            ? access.reason
            : { kind: 'unavailable' as const },
      };
    }),

    ReleaseLock: ({ sectionId: id }) =>
      Effect.sync(() => {
        locks.delete(id);
      }),

    GetSection: ({ sectionId: id }) => sectionOf(id),

    ListSections: () =>
      Effect.sync(() => ({ sectionIds: Array.from(feed.sections().keys()) })),

    WatchProtocol: () => events,

    Submit: (input) =>
      Effect.suspend(() => {
        const written = [
          input.sectionId,
          ...(input.codebook ?? []).map(({ sectionId: id }) => id),
        ];
        const outdated = written.find(isOutdated);
        if (outdated !== undefined) return Effect.fail(locked(outdated)());
        return write(
          (client) => client('Submit', input),
          locked(input.sectionId),
        ).pipe(
          Effect.tap(() => keepLocks(written)),
          Effect.catchTag('NotLockHolder', ({ sectionId: id, holder }) =>
            Effect.fail(
              new SectionsLocked({
                blocked: [{ sectionId: id, ...(holder && { holder }) }],
              }),
            ),
          ),
        );
      }),

    // The section has no id yet, so the refusal names one that exists.
    Create: (input) =>
      write(
        (client) => client('Create', input),
        locked(input.kind === 'stage' ? STAGE_ORDER_SECTION : SETTINGS_SECTION),
      ),

    Delete: (input) =>
      write(
        (client) => client('Delete', { requestId: createId(), ...input }),
        locked(input.sectionId),
      ),

    RefactorDeleteVariable: (input) =>
      write(
        (client) =>
          client('RefactorDeleteVariable', { requestId: createId(), ...input }),
        locked(SETTINGS_SECTION),
      ),

    RefactorDeleteEntityType: (input) =>
      write(
        (client) =>
          client('RefactorDeleteEntityType', {
            requestId: createId(),
            ...input,
          }),
        locked(SETTINGS_SECTION),
      ),

    RefactorSetEdgeTypeDirection: (input) =>
      write(
        (client) =>
          client('RefactorSetEdgeTypeDirection', {
            requestId: createId(),
            ...input,
          }),
        locked(sectionId({ kind: 'codebookEdge', typeId: input.edgeTypeId })),
      ),

    ResourcesList: (input) => ask((client) => client('ResourcesList', input)),

    ResourcesStage: Effect.fnUntraced(function* (input) {
      const { request, ...edit } = input;
      if (request.kind === 'secret') {
        return yield* ask((client) => client('ResourcesStage', input));
      }
      if (lease.fence() === null) return failed('readOnly');
      const file = new File(
        [new Uint8Array(Redacted.value(request.bytes))],
        Redacted.value(request.source),
        { type: request.contentType },
      );
      return yield* stageFile(connection, file, {
        ...edit,
        contentKind: request.contentKind,
        name: request.name,
      });
    }),

    ResourcesDiscard: (input) =>
      ask((client) => client('ResourcesDiscard', input)),
    ResourcesInspect: (input) =>
      ask((client) => client('ResourcesInspect', input)),
    ResourcesPreview: (input) =>
      ask((client) => client('ResourcesPreview', input)),
  });

  return makeInProcessHost(handlers, fixedHostSession(PAGE_CALLER), {
    reportFailure,
  }).adapter;
}
