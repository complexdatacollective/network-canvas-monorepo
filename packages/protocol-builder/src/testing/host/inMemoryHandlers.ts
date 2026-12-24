import { Cause, Effect, Queue, Redacted, Stream } from 'effect';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import { ProtocolEditingGroup } from '@codaco/protocol-builder-core/contract/editingGroup';
import {
  type ApplyResult,
  type HistoryResult,
  protocolOperationOf,
} from '@codaco/protocol-builder-core/contract/editingSchemas';
import {
  InvalidShape,
  NotLockHolder,
  OperationRefused,
  PromotionFailed,
  ProtocolNotFound,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  ProtocolEvent,
  ResourceDescriptor,
} from '@codaco/protocol-builder-core/contract/schemas';
import { HostCaller } from '@codaco/protocol-builder-core/contract/session';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';

import { type WriteKey, WriteLedger } from '../../host/writeLedger.ts';
import type {
  HostPrincipal,
  InMemoryProtocolStore,
  LoggedEvent,
  RefactorOutcome,
} from './protocolStore.ts';
import type { EditScope, InMemoryResourceStore } from './resourceStore.ts';

export type InMemoryHandlers = ReturnType<typeof buildHandlers>;

type Refactored = Extract<RefactorOutcome, { status: 'applied' }>;

const callerPrincipal = Effect.gen(function* () {
  const caller = yield* HostCaller;
  const principal: HostPrincipal = {
    sessionId: caller.connectionId,
    userId: caller.userId,
    displayName: Redacted.value(caller.displayName),
  };
  return principal;
});

function eventOf(entry: LoggedEvent): ProtocolEvent {
  return entry.event.type === 'presence'
    ? entry.event
    : { ...entry.event, cursor: entry.cursor };
}

const refactorAnswer = Effect.fnUntraced(function* (outcome: RefactorOutcome) {
  if (outcome.status === 'blocked') {
    return yield* new SectionsLocked({ blocked: outcome.blocked });
  }
  if (outcome.status === 'notFound') {
    return yield* new SectionNotFound({ sectionId: outcome.sectionId });
  }
  if (outcome.status === 'referenced') {
    return yield* new ReferencesRemain({ remaining: outcome.remaining });
  }
  return outcome;
});

// Staging belongs to an edit in a session: the edit says which of a
// researcher's open editors imported the file, the session says whose.
const scopeOf = (principal: HostPrincipal, editId: string): EditScope => ({
  sessionId: principal.sessionId,
  editId,
});

/** The contract, served from the stores of one protocol. */
export function buildHandlers(
  protocolId: string,
  store: InMemoryProtocolStore,
  resources: InMemoryResourceStore,
  ledger: WriteLedger,
) {
  const refactored = new WriteLedger<Refactored>();
  /** Makes a change once for its request id, when it has one. */
  const once = Effect.fnUntraced(function* <E, R>(
    operation: WriteKey['operation'],
    requestId: string | undefined,
    change: Effect.Effect<Refactored, E, R>,
  ) {
    if (requestId === undefined) return yield* change;
    const { sessionId } = yield* callerPrincipal;
    const key = { sessionId, operation, requestId };
    const already = refactored.completed(key);
    if (already !== undefined) return already;
    const result = yield* change;
    refactored.record(key, result);
    return result;
  });
  const assets = (): SectionDoc => store.read(ASSETS_SECTION).document;
  // Resources are scoped by protocol like everything else here: this host's
  // staged files and its asset manifest belong to one protocol, so a caller
  // naming another one is asking a host that does not exist.
  const inProtocol = (input: Readonly<{ protocolId: string }>) =>
    input.protocolId === protocolId
      ? Effect.void
      : Effect.fail(new ProtocolNotFound({ protocolId: input.protocolId }));
  const inSection = (id: ProtocolSectionId) =>
    store.has(id)
      ? Effect.void
      : Effect.fail(new SectionNotFound({ sectionId: id }));
  return ProtocolBuilderGroup.of({
    AcquireLock: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      yield* inSection(input.sectionId);
      return store.acquire(input.sectionId, yield* callerPrincipal);
    }),

    ReleaseLock: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      store.release(input.sectionId, yield* callerPrincipal);
    }),

    GetSection: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      yield* inSection(input.sectionId);
      const { document, revision } = store.read(input.sectionId);
      return { document: Redacted.make(document), revision };
    }),

    ListSections: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      return { sectionIds: store.sectionIds() };
    }),

    // `store.watch` subscribes before reading its backlog, so an event
    // published between the two is delivered once.
    WatchProtocol: (input) =>
      Stream.unwrap(
        Effect.gen(function* () {
          yield* inProtocol(input);
          const principal = yield* callerPrincipal;
          return Stream.callback<ProtocolEvent>((queue) =>
            Effect.gen(function* () {
              const controller = new AbortController();
              yield* Effect.addFinalizer(() =>
                Effect.sync(() => controller.abort()),
              );
              void (async () => {
                try {
                  for await (const entry of store.watch(
                    principal,
                    input.since,
                    controller.signal,
                  )) {
                    Queue.offerUnsafe(queue, eventOf(entry));
                  }
                  Queue.endUnsafe(queue);
                } catch (error: unknown) {
                  Queue.failCauseUnsafe(queue, Cause.die(error));
                }
              })();
            }),
          );
        }),
      ),

    Submit: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      yield* inSection(input.sectionId);
      const principal = yield* callerPrincipal;
      const key = {
        sessionId: principal.sessionId,
        operation: 'submit',
        requestId: input.requestId,
      } as const;
      // This request id's attempt is already committed, so this call is the
      // retry of an answer that was lost: it is told what that attempt wrote.
      const already = ledger.completed(key);
      if (already !== undefined) {
        return {
          revision: already.revision,
          ...(already.promoted === undefined
            ? {}
            : { promoted: [...already.promoted] }),
        };
      }
      // The manifest is worked out before anything is written and committed
      // in the section's own revision, so a refused submit leaves the staged
      // resources staged and the protocol as it was.
      const promotion = input.promote;
      let entries: Record<string, unknown> | undefined;
      let promoted: ResourceDescriptor[] | undefined;
      if (promotion !== undefined) {
        const manifest = resources.manifestFor(
          scopeOf(principal, promotion.editId),
          promotion.resourceIds,
        );
        if (manifest.status === 'failed') {
          return yield* new PromotionFailed({
            sectionId: input.sectionId,
            failure: manifest.failure,
          });
        }
        entries = manifest.data.entries;
        promoted = manifest.data.promoted;
      }
      const outcome = store.submit(
        {
          sectionId: input.sectionId,
          document: Redacted.value(input.document),
          assetEntries: entries,
          interfaceText: input.interfaceText,
          codebook: input.codebook,
          retire: input.retire,
        },
        principal,
      );
      if (outcome.status === 'notFound') {
        return yield* new SectionNotFound({ sectionId: outcome.sectionId });
      }
      if (outcome.status === 'notLockHolder') {
        return yield* new NotLockHolder({
          sectionId: input.sectionId,
          ...(outcome.holder === undefined ? {} : { holder: outcome.holder }),
        });
      }
      if (outcome.status === 'blocked') {
        return yield* new SectionsLocked({ blocked: outcome.blocked });
      }
      if (outcome.status === 'invalidShape') {
        return yield* new InvalidShape({
          sectionId: outcome.sectionId,
          issues: outcome.issues,
        });
      }
      if (promotion !== undefined) {
        resources.commitPromotion(promoted ?? [], promotion.resourceIds);
      }
      ledger.record(key, {
        revision: outcome.revision,
        ...(promoted === undefined ? {} : { promoted }),
      });
      return {
        revision: outcome.revision,
        ...(promoted === undefined ? {} : { promoted }),
      };
    }),

    Create: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      const key = {
        sessionId: principal.sessionId,
        operation: 'create',
        requestId: input.requestId,
      } as const;
      // This request id's attempt is already committed, so this call is the
      // retry of an answer that was lost: it is told what that attempt made.
      // The section is named from the record rather than minted again, because
      // a second create would put a second copy of the stage in the protocol
      // and the retry would never learn about the first.
      const already = ledger.completed(key);
      if (already?.createdSection !== undefined) {
        return {
          sectionId: already.createdSection,
          revision: already.revision,
          ...(already.promoted === undefined
            ? {}
            : { promoted: [...already.promoted] }),
        };
      }
      // The manifest is worked out before anything is written, so a promotion
      // that cannot be committed leaves the protocol without the section and
      // the staged resources staged.
      const promotion = input.promote;
      let entries: Record<string, unknown> | undefined;
      let promoted: ResourceDescriptor[] | undefined;
      if (promotion !== undefined) {
        const manifest = resources.manifestFor(
          scopeOf(principal, promotion.editId),
          promotion.resourceIds,
        );
        if (manifest.status === 'failed') {
          return yield* new PromotionFailed({ failure: manifest.failure });
        }
        entries = manifest.data.entries;
        promoted = manifest.data.promoted;
      }
      const outcome = store.create(
        {
          kind: input.kind,
          document: Redacted.value(input.document),
          position: input.position,
          assetEntries: entries,
          interfaceText: input.interfaceText,
          codebook: input.codebook,
          retire: input.retire,
        },
        principal,
      );
      if (outcome.status === 'exists') {
        return yield* new SectionExists({ sectionId: outcome.sectionId });
      }
      if (outcome.status === 'blocked') {
        return yield* new SectionsLocked({ blocked: outcome.blocked });
      }
      if (outcome.status === 'invalidShape') {
        return yield* new InvalidShape({
          sectionId: outcome.sectionId,
          issues: outcome.issues,
        });
      }
      if (promotion !== undefined) {
        resources.commitPromotion(promoted ?? [], promotion.resourceIds);
      }
      ledger.record(key, {
        revision: outcome.revision,
        createdSection: outcome.sectionId,
        ...(promoted === undefined ? {} : { promoted }),
      });
      return {
        sectionId: outcome.sectionId,
        revision: outcome.revision,
        ...(promoted === undefined ? {} : { promoted }),
      };
    }),

    Delete: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const ref = parseSectionId(input.sectionId);
      return yield* once(
        'delete',
        input.requestId,
        Effect.gen(function* () {
          yield* inSection(input.sectionId);
          const principal = yield* callerPrincipal;
          if (ref.kind === 'codebookLayout') {
            return yield* refactorAnswer(
              store.deleteLayout(ref.layoutId, principal),
            );
          }
          if (ref.kind !== 'stage') {
            return yield* new SectionNotFound({ sectionId: input.sectionId });
          }
          return yield* refactorAnswer(
            store.deleteStage(ref.stageId, principal),
          );
        }),
      );
    }),

    RefactorDeleteVariable: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      return yield* once(
        'deleteVariable',
        input.requestId,
        Effect.flatMap(callerPrincipal, (principal) =>
          refactorAnswer(
            store.deleteVariable(input.subject, input.variableId, principal),
          ),
        ),
      );
    }),

    RefactorDeleteEntityType: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      return yield* once(
        'deleteEntityType',
        input.requestId,
        Effect.flatMap(callerPrincipal, (principal) =>
          refactorAnswer(
            store.deleteEntityType(input.entity, input.typeId, principal),
          ),
        ),
      );
    }),

    RefactorSetEdgeTypeDirection: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const { edgeTypeId, directed, properties } = input;
      return yield* once(
        'setEdgeTypeDirection',
        input.requestId,
        Effect.gen(function* () {
          const outcome = store.setEdgeTypeDirection(
            {
              edgeTypeId,
              directed,
              ...(properties === undefined
                ? {}
                : { properties: Redacted.value(properties) }),
            },
            yield* callerPrincipal,
          );
          if (outcome.status === 'invalidShape') {
            return yield* new InvalidShape({
              sectionId: outcome.sectionId,
              issues: outcome.issues,
            });
          }
          return yield* refactorAnswer(outcome);
        }),
      );
    }),

    ResourcesList: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      const all = [
        ...resources.committedDescriptors(assets()),
        ...(input.editId === undefined
          ? []
          : resources.stagedDescriptors(scopeOf(principal, input.editId))),
      ].filter(
        (descriptor) =>
          (input.kinds === undefined ||
            input.kinds.includes(descriptor.kind)) &&
          (input.status === undefined || descriptor.status === input.status),
      );
      return { status: 'ok' as const, data: { resources: all } };
    }),

    ResourcesStage: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      const { request } = input;
      const held =
        request.kind === 'content'
          ? {
              ...request,
              bytes: new Blob([new Uint8Array(Redacted.value(request.bytes))], {
                type: request.contentType,
              }),
            }
          : request;
      return yield* Effect.promise(() =>
        resources.stage(
          scopeOf(principal, input.editId),
          input.requestId,
          held,
        ),
      );
    }),

    ResourcesDiscard: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      return resources.discard(
        scopeOf(yield* callerPrincipal, input.editId),
        input.resourceId,
      );
    }),

    ResourcesInspect: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      return yield* Effect.promise(() =>
        resources.inspect(
          assets(),
          input.resourceId,
          input.editId === undefined
            ? undefined
            : scopeOf(principal, input.editId),
        ),
      );
    }),

    ResourcesPreview: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      return yield* Effect.promise(() =>
        resources.preview(
          assets(),
          input.resourceId,
          input.editId === undefined
            ? undefined
            : scopeOf(principal, input.editId),
        ),
      );
    }),
  });
}

/** The operations on the whole protocol, served from the same stores. */
export function buildEditingHandlers(
  protocolId: string,
  store: InMemoryProtocolStore,
  resources: InMemoryResourceStore,
) {
  const applied = new WriteLedger<ApplyResult>();
  const moved = new WriteLedger<HistoryResult>();

  const inProtocol = (input: { protocolId: string }) =>
    input.protocolId === protocolId
      ? Effect.void
      : Effect.fail(new ProtocolNotFound({ protocolId: input.protocolId }));

  const move = (operation: 'undo' | 'redo') =>
    Effect.fnUntraced(function* (input: {
      protocolId: string;
      requestId: string;
    }) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      const { sessionId } = principal;
      const key = { sessionId, operation, requestId: input.requestId };
      const already = moved.completed(key);
      if (already !== undefined) return already;
      const outcome = store[operation](principal);
      if (outcome.status === 'blocked') {
        return yield* new SectionsLocked({ blocked: outcome.blocked });
      }
      const { status: _status, ...result } = outcome;
      moved.record(key, result);
      return result;
    });

  return ProtocolEditingGroup.of({
    Apply: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      const principal = yield* callerPrincipal;
      const { operation } = input;
      const key = {
        sessionId: principal.sessionId,
        operation: 'apply',
        requestId: input.requestId,
      } as const;
      const already = applied.completed(key);
      if (already !== undefined) return already;

      let promoted: ResourceDescriptor[] = [];
      let outcome;
      if (operation.type === 'commitResources') {
        const manifest = resources.manifestFor(
          scopeOf(principal, operation.editId),
          operation.resourceIds,
        );
        if (manifest.status === 'failed') {
          return yield* new PromotionFailed({ failure: manifest.failure });
        }
        promoted = manifest.data.promoted;
        outcome = store.commitResources(manifest.data.entries, principal);
      } else {
        outcome = store.applyOperation(
          protocolOperationOf(operation),
          principal,
        );
      }
      if (outcome.status === 'refused') {
        return yield* new OperationRefused({ refusal: outcome.refusal });
      }
      if (outcome.status === 'blocked') {
        return yield* new SectionsLocked({ blocked: outcome.blocked });
      }
      if (outcome.status === 'invalidShape') {
        return yield* new InvalidShape({
          sectionId: outcome.sectionId,
          issues: outcome.issues,
        });
      }
      if (operation.type === 'commitResources') {
        resources.commitPromotion(promoted, operation.resourceIds);
      }
      const { revision, changedSections } = outcome;
      const result = { revision, changedSections };
      applied.record(key, result);
      return result;
    }),

    Undo: move('undo'),
    Redo: move('redo'),

    GetHistory: Effect.fnUntraced(function* (input) {
      yield* inProtocol(input);
      return store.historyState(yield* callerPrincipal);
    }),
  });
}
