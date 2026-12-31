import { Effect, Queue, Redacted, Stream } from 'effect';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import {
  InvalidShape,
  NotLockHolder,
  PromotionFailed,
  ProtocolNotFound,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ProtocolEvent,
  Revision,
  SubmitInputSchema,
} from '@codaco/protocol-builder-core/contract/schemas';
import {
  planDeleteEntityType,
  planDeleteLayout,
  planDeleteVariable,
  planSetEdgeTypeDirection,
} from '@codaco/protocol-builder-core/planning/codebookPlans';
import {
  planCreate,
  planDeleteStage,
  planSubmit,
} from '@codaco/protocol-builder-core/planning/sectionPlans';
import type {
  Blocked,
  InvalidSection,
  NotFound,
  PlanContext,
  PlannedWrites,
  Referenced,
} from '@codaco/protocol-builder-core/planning/types';
import { STAGE_ORDER_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { WriteLedger } from '@codaco/protocol-builder/host/writeLedger';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import { posthog } from '~/analytics';
import { protocolOperationApplied } from '~/ducks/modules/activeProtocol';
import { getActiveProtocolId, getProtocolLockState } from '~/ducks/modules/app';
import { nestedDrafts } from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';
import {
  assetImportSurface,
  refusedCommitError,
} from '~/utils/protocolLockMessages';

import type { ArchitectStore } from './architectStore.ts';
import {
  manifestEntriesOf,
  planContextOf,
  protocolAfter,
} from './plannedWrites.ts';
import { ProtocolRevisions, type LoggedEvent } from './protocolRevisions.ts';
import type { Promotion, ResourceBridge } from './resourceBridge.ts';

/** What a planner answers: the writes to make, or why there are none. */
type Plan = PlannedWrites | Readonly<{ status: string; writes?: undefined }>;

type Carrying = Pick<
  (typeof SubmitInputSchema)['Type'],
  'promote' | 'interfaceText' | 'codebook' | 'retire'
>;

const notFound = (refusal: NotFound) =>
  new SectionNotFound({ sectionId: refusal.sectionId });

const writeRefused = (refusal: Blocked | InvalidSection) =>
  refusal.status === 'blocked'
    ? new SectionsLocked({ blocked: refusal.blocked })
    : new InvalidShape({
        sectionId: refusal.sectionId,
        issues: refusal.issues,
      });

function removalRefused(refusal: NotFound | Referenced | Blocked) {
  if (refusal.status === 'referenced') {
    return new ReferencesRemain({ remaining: refusal.remaining });
  }
  return refusal.status === 'notFound'
    ? notFound(refusal)
    : new SectionsLocked({ blocked: refusal.blocked });
}

export const ArchitectHandlers = (
  store: ArchitectStore,
  otherTabName: () => string,
  resources: ResourceBridge,
) => {
  const isOpen = (protocolId: string) =>
    getActiveProtocolId(store.getState()) === protocolId;
  const requireOpen = (protocolId: string) =>
    isOpen(protocolId)
      ? Effect.void
      : Effect.fail(new ProtocolNotFound({ protocolId }));
  const otherTab = (): Presence | undefined =>
    getProtocolLockState(store.getState()) === 'owned'
      ? undefined
      : {
          sessionId: OTHER_TAB_SESSION,
          userId: OTHER_TAB_SESSION,
          displayName: Redacted.make(otherTabName()),
          mode: 'editing' as const,
        };
  /**
   * What a stage's write carries, for the planner. A staged resource is already
   * in the manifest, so the entries that a promotion adds are read from there.
   * A resource that an open edit has staged is that edit's to keep or discard,
   * so no write retires it.
   */
  const carriedBy = (
    { promote, interfaceText, codebook, retire }: Carrying,
    context: PlanContext,
  ) => ({
    assetEntries: promote && manifestEntriesOf(context, promote.resourceIds),
    interfaceText,
    codebook,
    retire: retire?.filter((id) => !resources.isStaged(id)),
  });
  /** `planned` with the promotion that comes with it, or why it cannot be made. */
  const promoting = <Planned extends PlannedWrites>(
    { promote }: Carrying,
    planned: Planned,
  ) => {
    const promotion =
      promote && resources.planPromotion(promote.editId, promote.resourceIds);
    return promotion?.status === 'failed'
      ? promotion
      : { ...planned, promotion: promotion?.data };
  };
  /** Completes the promotion of a write that is made, and answers with it. */
  const promotedBy = (promotion: Promotion | undefined) => {
    if (promotion === undefined) return {};
    resources.completePromotion(promotion.ids);
    return { promoted: promotion.promoted };
  };
  return ProtocolBuilderGroup.toLayer(
    Effect.gen(function* () {
      const revisions = yield* Effect.acquireRelease(
        Effect.sync(() => new ProtocolRevisions(store)),
        (watching) => Effect.sync(() => watching.dispose()),
      );
      // Keyed without a session: every call this host answers comes from the
      // one session its tab opened, so a request id can only meet its own
      // retries. Memory is enough, and durable storage would be wrong. This
      // host is the Redux store: the call never leaves the tab, so the only
      // answer that can go missing is one this process lost with it, and the
      // store it describes is gone by then too. A record outliving the store
      // would answer a later session with a revision that session's protocol
      // never had.
      const ledger = new WriteLedger();

      /**
       * Plans a change against the open protocol, and makes it unless the plan
       * refuses it. The plan is made in the change's turn in the queue, so that
       * it reads the protocol as every earlier change left it. The change is
       * one dispatch, so that it is one undo step.
       */
      const write = Effect.fnUntraced(function* <Made extends Plan>(
        protocolId: string,
        planFor: (context: PlanContext) => Made,
      ) {
        const { result: plan, changed } = yield* Effect.promise(() =>
          revisions.write(() => {
            const protocol = isOpen(protocolId)
              ? getProtocol(store.getState())
              : null;
            if (protocol === null) return undefined;
            const context = planContextOf(protocol, revisions);
            const planned = planFor(context);
            const next =
              planned.writes === undefined
                ? undefined
                : protocolAfter(protocol, context, planned.writes);
            if (next !== undefined) {
              store.dispatch(protocolOperationApplied(next));
            }
            return planned;
          }),
        );
        if (plan === undefined) {
          return yield* new ProtocolNotFound({ protocolId });
        }
        return { plan, changed };
      });

      return ProtocolBuilderGroup.of({
        AcquireLock: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const state = revisions.read(input.sectionId);
            if (state === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            const holder = otherTab();
            const document = Redacted.make(state.document);
            if (holder !== undefined) {
              return {
                lock: 'readOnly' as const,
                document,
                revision: state.revision,
                holder,
                reason: { kind: 'ownOtherTab' as const },
              };
            }
            revisions.acquire(input.sectionId);
            return {
              lock: 'held' as const,
              document,
              revision: state.revision,
            };
          }),

        ReleaseLock: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            revisions.release(input.sectionId);
          }),

        GetSection: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const state = revisions.read(input.sectionId);
            if (state === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            return {
              document: Redacted.make(state.document),
              revision: state.revision,
            };
          }),

        ListSections: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            return { sectionIds: revisions.sectionIds() };
          }),

        WatchProtocol: (input) =>
          isOpen(input.protocolId)
            ? watchProtocol(revisions, input.since)
            : Stream.fail(
                new ProtocolNotFound({ protocolId: input.protocolId }),
              ),

        Submit: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const key = {
              operation: 'submit' as const,
              requestId: input.requestId,
            };
            // A retry of a committed attempt: answered before the lock is
            // looked at, which the editor may already have given back.
            const already = ledger.completed(key);
            if (already !== undefined) {
              return {
                revision: already.revision,
                ...(already.promoted === undefined
                  ? {}
                  : { promoted: [...already.promoted] }),
              };
            }
            if (revisions.read(input.sectionId) === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            const holder = otherTab();
            if (holder !== undefined) {
              return yield* new NotLockHolder({
                sectionId: input.sectionId,
                holder,
              });
            }
            const { plan, changed } = yield* write(
              input.protocolId,
              (context) => {
                const planned = planSubmit(context, {
                  sectionId: input.sectionId,
                  document: Redacted.value(input.document),
                  ...carriedBy(input, context),
                });
                return planned.status === 'ok'
                  ? promoting(input, planned)
                  : planned;
              },
            );
            if (plan.status === 'notLockHolder') {
              return yield* new NotLockHolder({ sectionId: input.sectionId });
            }
            if (plan.status === 'failed') {
              return yield* new PromotionFailed({
                sectionId: input.sectionId,
                failure: plan.failure,
              });
            }
            if (plan.status === 'notFound') return yield* notFound(plan);
            if (plan.status !== 'ok') return yield* writeRefused(plan);
            // A write that leaves the interview's section empty removes it, so
            // its revision is then the one of the removal.
            const revision =
              revisions.read(input.sectionId)?.revision ??
              changed.get(input.sectionId);
            if (revision === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            const promoted = promotedBy(plan.promotion);
            ledger.record(key, { revision, ...promoted });
            return { revision, ...promoted };
          }),

        Create: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const key = {
              operation: 'create' as const,
              requestId: input.requestId,
            };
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
            const blocked = protocolHeldElsewhere(
              otherTab(),
              STAGE_ORDER_SECTION,
            );
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            const document = Redacted.value(input.document);
            const { plan } = yield* write(input.protocolId, (context) => {
              const planned = planCreate(context, {
                kind: input.kind,
                document,
                position: input.position,
                ...carriedBy(input, context),
                nextId: createProtocolObjectId,
              });
              return planned.status === 'ok'
                ? promoting(input, planned)
                : planned;
            });
            if (plan.status === 'exists') {
              return yield* new SectionExists({ sectionId: plan.sectionId });
            }
            if (plan.status === 'failed') {
              return yield* new PromotionFailed({ failure: plan.failure });
            }
            if (plan.status !== 'ok') return yield* writeRefused(plan);
            const { sectionId: createdSection } = plan;
            const created = revisions.read(createdSection);
            if (created === undefined) {
              return yield* Effect.die(
                new Error(`the store has no ${createdSection} after a create`),
              );
            }
            const { revision } = created;
            const promoted = promotedBy(plan.promotion);
            ledger.record(key, { revision, createdSection, ...promoted });
            if (input.kind === 'stage') {
              posthog.capture('stage_added', {
                stage_type: document.type ?? 'unknown',
                stage_index: input.position,
              });
            }
            return { sectionId: createdSection, revision, ...promoted };
          }),

        Delete: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const ref = parseSectionId(input.sectionId);
            if (
              (ref.kind !== 'stage' && ref.kind !== 'codebookLayout') ||
              revisions.read(input.sectionId) === undefined
            ) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            const blocked = protocolHeldElsewhere(otherTab(), input.sectionId);
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            const { plan, changed } = yield* write(
              input.protocolId,
              (context) =>
                ref.kind === 'stage'
                  ? planDeleteStage(context, ref.stageId)
                  : planDeleteLayout(context, ref.layoutId),
            );
            if (plan.status !== 'ok') return yield* removalRefused(plan);
            const [revision] = [...changed.values()];
            if (
              revision === undefined ||
              revisions.read(input.sectionId) !== undefined
            ) {
              return yield* Effect.die(
                new Error(`the store kept ${input.sectionId} after a delete`),
              );
            }
            const changedSections = [...changed.keys()].filter(
              (id) => id !== input.sectionId,
            );
            return {
              revision,
              changedSections: [input.sectionId, ...changedSections],
            };
          }),

        RefactorDeleteVariable: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const owner =
              input.subject.entity === 'ego'
                ? sectionId({ kind: 'codebookEgo' })
                : sectionId({
                    kind:
                      input.subject.entity === 'node'
                        ? 'codebookNode'
                        : 'codebookEdge',
                    typeId: input.subject.type,
                  });
            const blocked = protocolHeldElsewhere(otherTab(), owner);
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            const { plan, changed } = yield* write(
              input.protocolId,
              (context) =>
                planDeleteVariable(context, input.subject, input.variableId),
            );
            if (plan.status !== 'ok') return yield* removalRefused(plan);
            return refactorResult(revisions, changed, owner);
          }),

        RefactorDeleteEntityType: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const owner = sectionId({
              kind: input.entity === 'node' ? 'codebookNode' : 'codebookEdge',
              typeId: input.typeId,
            });
            const blocked = protocolHeldElsewhere(otherTab(), owner);
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            const { plan, changed } = yield* write(
              input.protocolId,
              (context) =>
                planDeleteEntityType(context, input.entity, input.typeId),
            );
            if (plan.status !== 'ok') return yield* removalRefused(plan);
            return refactorResult(revisions, changed, owner);
          }),

        RefactorSetEdgeTypeDirection: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const owner = sectionId({
              kind: 'codebookEdge',
              typeId: input.edgeTypeId,
            });
            if (revisions.read(owner) === undefined) {
              return yield* new SectionNotFound({ sectionId: owner });
            }
            const blocked = protocolHeldElsewhere(otherTab(), owner);
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            const {
              protocolId,
              requestId: _requestId,
              properties,
              ...change
            } = input;
            const { plan, changed } = yield* write(protocolId, (context) =>
              planSetEdgeTypeDirection(context, {
                ...change,
                ...(properties === undefined
                  ? {}
                  : { properties: Redacted.value(properties) }),
              }),
            );
            if (plan.status === 'invalidShape')
              return yield* writeRefused(plan);
            if (plan.status !== 'ok') return yield* removalRefused(plan);
            return refactorResult(revisions, changed, owner);
          }),

        ResourcesList: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            return resources.list(input);
          }),

        ResourcesStage: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const importRefusal = refusedCommitError(
              getProtocolLockState(store.getState()),
              assetImportSurface(nestedDrafts.hasOpen()),
            );
            if (importRefusal !== null) {
              return {
                status: 'failed' as const,
                failure: {
                  reason: 'read-only' as const,
                  message: importRefusal,
                  retryable: false,
                },
              };
            }
            const { result } = yield* Effect.promise(() =>
              revisions.write(() =>
                resources.stage(input.editId, input.requestId, input.request),
              ),
            );
            return result;
          }),

        ResourcesDiscard: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const { result } = yield* Effect.promise(() =>
              revisions.write(() =>
                resources.discard(input.editId, input.resourceId),
              ),
            );
            return result;
          }),

        ResourcesInspect: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            return yield* Effect.promise(() =>
              resources.inspect(input.resourceId, input.editId),
            );
          }),

        ResourcesPreview: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            return yield* Effect.promise(() =>
              resources.preview(input.resourceId, input.editId),
            );
          }),
      });
    }),
  );
};

/**
 * The watcher is ended through its abort signal rather than by returning its
 * iterator: a generator waiting for the next event cannot be returned from
 * until one arrives.
 */
const watchProtocol = (revisions: ProtocolRevisions, since?: string) =>
  Stream.callback<ProtocolEvent>((queue) =>
    Effect.promise(async (signal) => {
      for await (const entry of revisions.watch(since, signal)) {
        Queue.offerUnsafe(queue, withCursor(entry));
      }
      Queue.endUnsafe(queue);
    }).pipe(Effect.catchCause((cause) => Queue.failCause(queue, cause))),
  );

function withCursor({ cursor, event }: LoggedEvent): ProtocolEvent {
  return event.type === 'presence' ? event : { ...event, cursor };
}

const OTHER_TAB_SESSION = 'protocol-held-in-another-tab';

type SectionHolder = Readonly<{
  sectionId: ProtocolSectionId;
  holder?: Presence;
}>;

function protocolHeldElsewhere(
  holder: Presence | undefined,
  writing: ProtocolSectionId,
): Readonly<{ blocked: SectionHolder[] }> | undefined {
  return holder === undefined
    ? undefined
    : { blocked: [{ sectionId: writing, holder }] };
}

function refactorResult(
  revisions: ProtocolRevisions,
  changed: ReadonlyMap<ProtocolSectionId, Revision>,
  owner: ProtocolSectionId,
) {
  const changedSections = [...changed.keys()];
  const [revision] = [...changed.values()];
  if (revision !== undefined) return { revision, changedSections };
  const state = revisions.read(owner);
  if (state === undefined) {
    throw new Error(`no revision for ${owner} after a refactor`);
  }
  return { revision: state.revision, changedSections };
}
