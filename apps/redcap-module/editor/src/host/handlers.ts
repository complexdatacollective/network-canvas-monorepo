import { Effect, Queue, Redacted, Stream } from 'effect';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import {
  InvalidShape,
  NotLockHolder,
  PromotionFailed,
  ProtocolNotFound,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ProtocolEvent,
  Revision,
} from '@codaco/protocol-builder-core/contract/schemas';
import { STAGE_ORDER_SECTION } from '@codaco/protocol-builder/host/protocolSections';
import { WriteLedger } from '@codaco/protocol-builder/host/writeLedger';
import { contentHash } from '@codaco/studio-sync/apply';
import {
  parseSectionId,
  type ProtocolSectionId,
} from '@codaco/studio-sync/taxonomy';

import {
  codebookSectionId,
  type LoggedEvent,
  type Persist,
  type RedcapProtocolStore,
  type WritePlan,
} from './protocolStore.ts';
import type { RedcapProject } from './redcapProject.ts';
import type { RedcapIssue } from './redcapRules.ts';
import type { PlannedPromotion, RedcapResources } from './resources.ts';
import {
  mintSection,
  planCreate,
  planDeleteEntityType,
  planDeleteStage,
  planDeleteVariable,
  planSubmit,
  type Extras,
  type RefactorRefusal,
} from './sectionPlans.ts';

export type RedcapHostParts = Readonly<{
  protocolId: string;
  store: RedcapProtocolStore;
  project: RedcapProject;
  resources: RedcapResources;
  otherWindow: Presence;
}>;

function refusedByRedcap(
  issues: readonly RedcapIssue[],
  written: ProtocolSectionId,
): InvalidShape {
  const sectionId = issues[0]?.sectionId ?? written;
  return new InvalidShape({
    sectionId,
    issues: issues
      .filter((problem) => (problem.sectionId ?? written) === sectionId)
      .map(({ issue }) => issue),
  });
}

export function persistWith<R>(
  project: RedcapProject,
  onConflict: () => R,
  onRefused: (issues: readonly RedcapIssue[]) => R,
): Persist<R> {
  return async (documents) => {
    const saved = await project.save(documents);
    if (saved.status === 'saved')
      return { status: 'stored', sequence: BigInt(saved.revision) };
    return {
      status: 'refused',
      refusal:
        saved.status === 'conflict' ? onConflict() : onRefused(saved.issues),
    };
  };
}

function unanswered(issues: readonly RedcapIssue[]): never {
  throw new Error(issues.map(({ issue }) => issue.message).join(' '));
}

function revisionOf(
  changed: ReadonlyMap<ProtocolSectionId, Revision>,
  id: ProtocolSectionId,
): Revision {
  const revision = changed.get(id) ?? changed.values().next().value;
  if (revision === undefined) throw new Error('a write changed nothing');
  return revision;
}

function extrasOf(
  input: Pick<Extras, 'interfaceText' | 'codebook' | 'retire'>,
  promotion: PlannedPromotion | undefined,
): Extras {
  return {
    ...(promotion === undefined ? {} : { entries: promotion.entries }),
    ...(input.interfaceText === undefined
      ? {}
      : { interfaceText: input.interfaceText }),
    ...(input.codebook === undefined ? {} : { codebook: input.codebook }),
    ...(input.retire === undefined ? {} : { retire: input.retire }),
  };
}

export const RedcapHandlers = ({
  protocolId,
  store,
  project,
  resources,
  otherWindow,
}: RedcapHostParts) => {
  const requireOpen = (input: Readonly<{ protocolId: string }>) =>
    input.protocolId === protocolId
      ? Effect.void
      : Effect.fail(new ProtocolNotFound({ protocolId: input.protocolId }));
  const heldElsewhere = (id: ProtocolSectionId) =>
    new SectionsLocked({ blocked: [{ sectionId: id, holder: otherWindow }] });

  const refactor = (
    plan: () => WritePlan<RefactorRefusal>,
    owner: ProtocolSectionId,
  ) =>
    Effect.gen(function* () {
      if (project.conflict) return yield* heldElsewhere(owner);
      const outcome = yield* Effect.promise(() =>
        store.write(
          plan,
          persistWith<RefactorRefusal>(
            project,
            () => heldElsewhere(owner),
            unanswered,
          ),
          (changed) => ({
            revision: revisionOf(changed, owner),
            changedSections: [...changed.keys()],
          }),
        ),
      );
      if (outcome.status === 'refused') return yield* outcome.refusal;
      return outcome.result;
    });

  return ProtocolBuilderGroup.toLayer(
    Effect.sync(() => {
      // Keyed without a session: every call comes from this window.
      const ledger = new WriteLedger();

      return ProtocolBuilderGroup.of({
        AcquireLock: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          const state = store.read(input.sectionId);
          if (state === undefined)
            return yield* new SectionNotFound({ sectionId: input.sectionId });
          const document = Redacted.make(state.document);
          if (project.conflict)
            return {
              lock: 'readOnly' as const,
              document,
              revision: state.revision,
              holder: otherWindow,
            };
          store.acquire(input.sectionId);
          return { lock: 'held' as const, document, revision: state.revision };
        }),

        ReleaseLock: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          store.release(input.sectionId);
        }),

        GetSection: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          const state = store.read(input.sectionId);
          if (state === undefined)
            return yield* new SectionNotFound({ sectionId: input.sectionId });
          return {
            document: Redacted.make(state.document),
            revision: state.revision,
          };
        }),

        ListSections: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return { sectionIds: store.sectionIds() };
        }),

        WatchProtocol: (input) =>
          input.protocolId === protocolId
            ? watchProtocol(store, input.since)
            : Stream.fail(
                new ProtocolNotFound({ protocolId: input.protocolId }),
              ),

        Submit: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          const key = {
            operation: 'submit' as const,
            requestId: input.requestId,
          };
          // Answered before the lock check: the editor may already have released it.
          const already = ledger.completed(key);
          if (already !== undefined)
            return {
              revision: already.revision,
              ...(already.promoted === undefined
                ? {}
                : { promoted: [...already.promoted] }),
            };
          if (project.conflict)
            return yield* new NotLockHolder({
              sectionId: input.sectionId,
              holder: otherWindow,
            });
          const document = Redacted.value(input.document);
          const promotion = input.promote;
          const planned =
            promotion === undefined
              ? undefined
              : resources.planPromotion(
                  promotion.editId,
                  promotion.resourceIds,
                );
          if (planned?.status === 'failed')
            return yield* new PromotionFailed({
              sectionId: input.sectionId,
              failure: planned.failure,
            });
          const promoted = planned?.data.promoted;
          const before = store.read(input.sectionId);
          if (
            before !== undefined &&
            store.isHeld(input.sectionId) &&
            planned === undefined &&
            input.interfaceText === undefined &&
            input.codebook === undefined &&
            input.retire === undefined &&
            contentHash(document) === before.revision.contentHash
          ) {
            ledger.record(key, { revision: before.revision });
            return { revision: before.revision };
          }
          const outcome = yield* Effect.promise(() =>
            store.write(
              () =>
                planSubmit(
                  store,
                  input.sectionId,
                  document,
                  extrasOf(input, planned?.data),
                ),
              persistWith<NotLockHolder | InvalidShape>(
                project,
                () =>
                  new NotLockHolder({
                    sectionId: input.sectionId,
                    holder: otherWindow,
                  }),
                (issues) => refusedByRedcap(issues, input.sectionId),
              ),
              (changed) => revisionOf(changed, input.sectionId),
            ),
          );
          if (outcome.status === 'refused') return yield* outcome.refusal;
          const revision = outcome.result;
          if (promotion !== undefined)
            resources.completePromotion(promotion.resourceIds);
          ledger.record(key, {
            revision,
            ...(promoted === undefined ? {} : { promoted }),
          });
          return {
            revision,
            ...(promoted === undefined ? {} : { promoted: [...promoted] }),
          };
        }),

        Create: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          const key = {
            operation: 'create' as const,
            requestId: input.requestId,
          };
          const already = ledger.completed(key);
          if (already?.createdSection !== undefined)
            return {
              sectionId: already.createdSection,
              revision: already.revision,
              ...(already.promoted === undefined
                ? {}
                : { promoted: [...already.promoted] }),
            };
          const created = mintSection(input.kind);
          const target = created.target;
          if (project.conflict)
            return yield* heldElsewhere(
              input.kind === 'stage' ? STAGE_ORDER_SECTION : target,
            );
          const promotion = input.promote;
          const planned =
            promotion === undefined
              ? undefined
              : resources.planPromotion(
                  promotion.editId,
                  promotion.resourceIds,
                );
          if (planned?.status === 'failed')
            return yield* new PromotionFailed({ failure: planned.failure });
          const promoted = planned?.data.promoted;
          const outcome = yield* Effect.promise(() =>
            store.write(
              () =>
                planCreate(
                  store,
                  created,
                  Redacted.value(input.document),
                  input.position,
                  extrasOf(input, planned?.data),
                ),
              persistWith<SectionsLocked | InvalidShape>(
                project,
                () => heldElsewhere(target),
                (issues) => refusedByRedcap(issues, target),
              ),
              (changed) => revisionOf(changed, target),
            ),
          );
          if (outcome.status === 'refused') return yield* outcome.refusal;
          const revision = outcome.result;
          if (promotion !== undefined)
            resources.completePromotion(promotion.resourceIds);
          ledger.record(key, {
            revision,
            createdSection: target,
            ...(promoted === undefined ? {} : { promoted }),
          });
          return {
            sectionId: target,
            revision,
            ...(promoted === undefined ? {} : { promoted: [...promoted] }),
          };
        }),

        Delete: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          const ref = parseSectionId(input.sectionId);
          if (ref.kind !== 'stage' || !store.has(input.sectionId))
            return yield* new SectionNotFound({ sectionId: input.sectionId });
          return yield* refactor(
            () => planDeleteStage(store, ref.stageId),
            input.sectionId,
          );
        }),

        RefactorDeleteVariable: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* refactor(
            () => planDeleteVariable(store, input.subject, input.variableId),
            codebookSectionId(input.subject),
          );
        }),

        RefactorDeleteEntityType: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* refactor(
            () => planDeleteEntityType(store, input.entity, input.typeId),
            codebookSectionId({ entity: input.entity, type: input.typeId }),
          );
        }),

        ResourcesList: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* Effect.promise(() => resources.list(input));
        }),

        ResourcesStage: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          if (project.conflict)
            return {
              status: 'failed' as const,
              failure: {
                reason: 'read-only' as const,
                message:
                  'The protocol was saved in another window. Reload this page to go on editing it.',
                retryable: false,
              },
            };
          return yield* Effect.promise(() => resources.stage(input));
        }),

        ResourcesDiscard: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* Effect.promise(() => resources.discard(input));
        }),

        ResourcesInspect: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* Effect.promise(() => resources.inspect(input));
        }),

        ResourcesPreview: Effect.fnUntraced(function* (input) {
          yield* requireOpen(input);
          return yield* Effect.promise(() => resources.preview(input));
        }),
      });
    }),
  );
};

// Ended via the abort signal: a generator awaiting its next event cannot be returned from.
const watchProtocol = (store: RedcapProtocolStore, since?: string) =>
  Stream.callback<ProtocolEvent>((queue) =>
    Effect.promise(async (signal) => {
      for await (const entry of store.watch(since, signal))
        Queue.offerUnsafe(queue, eventOf(entry));
      Queue.endUnsafe(queue);
    }).pipe(Effect.catchCause((cause) => Queue.failCause(queue, cause))),
  );

const eventOf = ({ event }: LoggedEvent): ProtocolEvent => event;
