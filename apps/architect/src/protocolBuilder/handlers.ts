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
} from '@codaco/protocol-builder-core/contract/schemas';
import { contentHash } from '@codaco/protocol-builder-core/sections/apply';
import { edgeTypeAfterDirectionChange } from '@codaco/protocol-builder-core/sections/edge-type-direction';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  sectionReferenceAt,
  type SectionReference,
} from '@codaco/protocol-builder-core/sections/references';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  sectionShapeIssues,
  toSectionIssues,
} from '@codaco/protocol-builder-core/sections/validation';
import { WriteLedger } from '@codaco/protocol-builder/host/writeLedger';
import { EdgeDefinitionSchema } from '@codaco/protocol-validation';
import { getActiveProtocolId, getProtocolLockState } from '~/ducks/modules/app';
import {
  deleteTypeAsync,
  deleteVariableAsync,
} from '~/ducks/modules/protocol/codebook';
import {
  pedigreesRefusingDirection,
  setEdgeTypeDirection,
  stagesRewrittenByDirection,
} from '~/ducks/modules/protocol/setEdgeTypeDirection';
import type { RootState } from '~/ducks/modules/root';
import { nestedDrafts } from '~/protocolBuilder/editorDrafts';
import { getIsUsed } from '~/selectors/codebook/isUsed';
import {
  getEntityTypeUsageHitsById,
  getVariableUsageHits,
} from '~/selectors/indexes';
import { getProtocol } from '~/selectors/protocol';
import {
  assetImportSurface,
  refusedCommitError,
} from '~/utils/protocolLockMessages';

import type { ArchitectStore } from './architectStore.ts';
import { ProtocolRevisions, type LoggedEvent } from './protocolRevisions.ts';
import type { ResourceBridge } from './resourceBridge.ts';
import {
  createSection,
  deleteLayoutSection,
  deleteStageSection,
  newestUndoStep,
  retireAssets,
  stageCodebook,
  stageInterfaceText,
  submitSection,
} from './sectionWrites.ts';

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
            const before = revisions.read(input.sectionId);
            if (before === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            const holder = otherTab();
            if (holder !== undefined) {
              return yield* new NotLockHolder({
                sectionId: input.sectionId,
                holder,
              });
            }
            const promotion = input.promote;
            const document = Redacted.value(input.document);
            if (revisions.holderOf(input.sectionId) === undefined) {
              return yield* new NotLockHolder({ sectionId: input.sectionId });
            }
            const issues = sectionShapeIssues(input.sectionId, document);
            if (issues.length > 0) {
              return yield* new InvalidShape({
                sectionId: input.sectionId,
                issues,
              });
            }
            const codebook = yield* codebookOfStage(
              revisions,
              input.codebook,
              parseSectionId(input.sectionId).kind === 'stage',
              input.sectionId,
            );
            // The settings are taken on the terms the manifest is: an editor
            // holding them would submit them whole next, without these words.
            const held = heldSections(
              revisions,
              [
                ...(promotion === undefined && input.retire === undefined
                  ? []
                  : [ASSETS_SECTION]),
                ...(input.interfaceText === undefined
                  ? []
                  : [SETTINGS_SECTION]),
              ],
              input.sectionId,
            );
            if (held.length > 0) {
              return yield* new SectionsLocked({ blocked: held });
            }
            const words =
              input.interfaceText === undefined
                ? undefined
                : stageInterfaceText(store, input.interfaceText);
            if (words?.status === 'refused') {
              return yield* new InvalidShape({
                sectionId: SETTINGS_SECTION,
                issues: words.issues,
              });
            }
            // Settled before anything is written, so the protocol never points
            // at bytes that are not there.
            const planned =
              promotion === undefined
                ? undefined
                : resources.planPromotion(
                    promotion.editId,
                    promotion.resourceIds,
                  );
            if (planned?.status === 'failed') {
              return yield* new PromotionFailed({
                sectionId: input.sectionId,
                failure: planned.failure,
              });
            }
            const promoted = planned?.data.promoted;
            const complete = (revision: Revision) => {
              ledger.record(key, {
                revision,
                ...(promoted === undefined ? {} : { promoted }),
              });
              if (planned === undefined) return;
              resources.completePromotion(planned.data.ids);
            };
            if (
              words === undefined &&
              codebook === undefined &&
              input.retire === undefined &&
              contentHash(document) === before.revision.contentHash
            ) {
              complete(before.revision);
              return {
                revision: before.revision,
                ...(promoted === undefined ? {} : { promoted }),
              };
            }
            const retire = input.retire;
            const { result, changed } = yield* Effect.promise(() =>
              revisions.write(async () => {
                const stepBefore = newestUndoStep(store);
                const written = await submitSection(
                  store,
                  parseSectionId(input.sectionId),
                  document,
                  words?.interfaceText,
                  codebook,
                );
                if (written.status === 'written' && retire !== undefined) {
                  retireAssets(
                    store,
                    retire,
                    (id) => resources.isStaged(id),
                    stepBefore,
                  );
                }
                return written;
              }),
            );
            if (result.status === 'refused') {
              return yield* new InvalidShape({
                sectionId: input.sectionId,
                issues: result.issues,
              });
            }
            // A write that leaves the interview's section empty removes it, so
            // its revision is then the one of the removal.
            const revision =
              revisions.read(input.sectionId)?.revision ??
              changed.get(input.sectionId);
            if (revision === undefined) {
              return yield* new SectionNotFound({ sectionId: input.sectionId });
            }
            complete(revision);
            return {
              revision,
              ...(promoted === undefined ? {} : { promoted }),
            };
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
            const codebook = yield* codebookOfStage(
              revisions,
              input.codebook,
              input.kind === 'stage',
              undefined,
            );
            const promotion = input.promote;
            const held = heldSections(revisions, [
              ...(input.kind === 'stage' ? [STAGE_ORDER_SECTION] : []),
              ...(promotion === undefined && input.retire === undefined
                ? []
                : [ASSETS_SECTION]),
              ...(input.interfaceText === undefined ? [] : [SETTINGS_SECTION]),
            ]);
            if (held.length > 0) {
              return yield* new SectionsLocked({ blocked: held });
            }
            const words =
              input.interfaceText === undefined
                ? undefined
                : stageInterfaceText(store, input.interfaceText);
            if (words?.status === 'refused') {
              return yield* new InvalidShape({
                sectionId: SETTINGS_SECTION,
                issues: words.issues,
              });
            }
            const planned =
              promotion === undefined
                ? undefined
                : resources.planPromotion(
                    promotion.editId,
                    promotion.resourceIds,
                  );
            if (planned?.status === 'failed') {
              return yield* new PromotionFailed({ failure: planned.failure });
            }
            const retire = input.retire;
            const { result } = yield* Effect.promise(() =>
              revisions.write(async () => {
                const stepBefore = newestUndoStep(store);
                const created = await createSection(
                  store,
                  input.kind,
                  Redacted.value(input.document),
                  input.position,
                  words?.interfaceText,
                  codebook,
                );
                if (created.status === 'created' && retire !== undefined) {
                  retireAssets(
                    store,
                    retire,
                    (id) => resources.isStaged(id),
                    stepBefore,
                  );
                }
                return created;
              }),
            );
            if (result.status === 'exists') {
              return yield* new SectionExists({ sectionId: result.sectionId });
            }
            if (result.status === 'refused') {
              return yield* new InvalidShape({
                sectionId: result.sectionId,
                issues: result.issues,
              });
            }
            const created = revisions.read(result.sectionId);
            if (created === undefined) {
              return yield* new InvalidShape({
                sectionId: result.sectionId,
                issues: [
                  {
                    path: [],
                    message: 'the protocol store refused this section',
                  },
                ],
              });
            }
            if (planned !== undefined) {
              resources.completePromotion(planned.data.ids);
            }
            ledger.record(key, {
              revision: created.revision,
              createdSection: result.sectionId,
              ...(planned === undefined
                ? {}
                : { promoted: planned.data.promoted }),
            });
            return {
              sectionId: result.sectionId,
              revision: created.revision,
              ...(planned === undefined
                ? {}
                : { promoted: planned.data.promoted }),
            };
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
            const held = heldSections(
              revisions,
              ref.kind === 'stage'
                ? [input.sectionId, STAGE_ORDER_SECTION]
                : [input.sectionId],
            );
            if (held.length > 0) {
              return yield* new SectionsLocked({ blocked: held });
            }
            const { result, changed } = yield* Effect.promise(() =>
              revisions.write(async () =>
                ref.kind === 'stage'
                  ? deleteStageSection(store, ref.stageId)
                  : deleteLayoutSection(store, ref.layoutId),
              ),
            );
            if (result.status === 'referenced') {
              return yield* new ReferencesRemain({
                remaining: result.remaining,
              });
            }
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
            const subject = input.subject;
            return yield* Effect.tryPromise({
              try: async () => {
                const { changed } = await revisions.write(() =>
                  store
                    .dispatch(
                      deleteVariableAsync({
                        entity: subject.entity,
                        ...(subject.entity === 'ego'
                          ? {}
                          : { type: subject.type }),
                        variable: input.variableId,
                      }),
                    )
                    .unwrap(),
                );
                return refactorResult(revisions, changed, owner);
              },
              catch: (error) => error,
            }).pipe(
              Effect.catch((error) => {
                const state = store.getState();
                if (getIsUsed(state)[input.variableId] !== true) {
                  return Effect.die(error);
                }
                return Effect.fail(
                  new ReferencesRemain({
                    remaining: remainingReferences(
                      state,
                      getVariableUsageHits(state, input.variableId),
                    ),
                  }),
                );
              }),
            );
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
            return yield* Effect.tryPromise({
              try: async () => {
                const { changed } = await revisions.write(() =>
                  store
                    .dispatch(
                      deleteTypeAsync({
                        entity: input.entity,
                        type: input.typeId,
                      }),
                    )
                    .unwrap(),
                );
                return refactorResult(revisions, changed, owner);
              },
              catch: (error) => error,
            }).pipe(
              Effect.catch((error) => {
                const state = store.getState();
                const hits = (
                  getEntityTypeUsageHitsById(state).get(input.typeId) ?? []
                ).filter((hit) => hit.entity === input.entity);
                if (hits.length === 0) return Effect.die(error);
                return Effect.fail(
                  new ReferencesRemain({
                    remaining: remainingReferences(state, hits),
                  }),
                );
              }),
            );
          }),

        RefactorSetEdgeTypeDirection: (input) =>
          Effect.gen(function* () {
            yield* requireOpen(input.protocolId);
            const owner = sectionId({
              kind: 'codebookEdge',
              typeId: input.edgeTypeId,
            });
            const stored = revisions.read(owner);
            if (stored === undefined) {
              return yield* new SectionNotFound({ sectionId: owner });
            }
            const blocked = protocolHeldElsewhere(otherTab(), owner);
            if (blocked !== undefined) {
              return yield* new SectionsLocked(blocked);
            }
            // A Family Pedigree's refusal comes before the shape checks, as in
            // protocol-builder-core's planEdgeTypeDirection, so that every host
            // answers a request failing both with the same error.
            const state = store.getState();
            const stages = getProtocol(state)?.stages ?? [];
            const pedigrees = pedigreesRefusingDirection(stages, input);
            if (pedigrees.length > 0) {
              return yield* new ReferencesRemain({
                remaining: remainingReferences(state, pedigrees),
              });
            }
            const { protocolId: _protocolId, properties, ...change } = input;
            const document = edgeTypeAfterDirectionChange(stored.document, {
              ...change,
              ...(properties === undefined
                ? {}
                : { properties: Redacted.value(properties) }),
            });
            const issues = sectionShapeIssues(owner, document);
            if (issues.length > 0) {
              return yield* new InvalidShape({ sectionId: owner, issues });
            }
            const definition = EdgeDefinitionSchema.safeParse(document);
            if (!definition.success) {
              return yield* new InvalidShape({
                sectionId: owner,
                issues: toSectionIssues(
                  EdgeDefinitionSchema,
                  document,
                  definition.error.issues,
                ),
              });
            }
            const held = heldSections(
              revisions,
              stagesRewrittenByDirection(stages, input).map((stageId) =>
                sectionId({ kind: 'stage', stageId }),
              ),
            );
            if (held.length > 0) {
              return yield* new SectionsLocked({ blocked: held });
            }
            const { changed } = yield* Effect.promise(() =>
              revisions.write(() => {
                store.dispatch(
                  setEdgeTypeDirection({
                    ...change,
                    definition: definition.data,
                  }),
                );
              }),
            );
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

/**
 * The codebook sections a stage's write carries, parsed, or the refusal. Every
 * lock this host grants is the one tab's own, which is how a client keeps
 * collaborators out between reading a section and writing it; another tab's
 * hold refuses the write before this is reached. A section that exists is
 * written only by the tab holding it, so one created or changed since the
 * client read it is never overwritten unseen; one that does not exist is
 * created.
 */
function codebookOfStage(
  revisions: ProtocolRevisions,
  sections: Parameters<typeof stageCodebook>[0] | undefined,
  isStage: boolean,
  target: ProtocolSectionId | undefined,
) {
  return Effect.gen(function* () {
    if (sections === undefined) return undefined;
    if (!isStage) {
      return yield* new InvalidShape({
        sectionId: target ?? SETTINGS_SECTION,
        issues: [
          {
            path: ['codebook'],
            message: 'only a stage is written with codebook sections',
          },
        ],
      });
    }
    const parsed = stageCodebook(sections);
    if (parsed.status === 'refused') {
      return yield* new InvalidShape({
        sectionId: parsed.sectionId,
        issues: parsed.issues,
      });
    }
    for (const { sectionId: id } of sections) {
      if (revisions.read(id) === undefined || revisions.holderOf(id)) continue;
      return yield* new InvalidShape({
        sectionId: id,
        issues: [
          {
            path: ['codebook'],
            message:
              'This codebook section changed since you read it, or was created by someone else. Review it and try again.',
          },
        ],
      });
    }
    return parsed.codebook;
  });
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

function heldSections(
  revisions: ProtocolRevisions,
  ids: readonly ProtocolSectionId[],
  writing?: ProtocolSectionId,
): SectionHolder[] {
  const blocked: SectionHolder[] = [];
  for (const id of ids) {
    if (id === writing) continue;
    const holder = revisions.holderOf(id);
    if (holder === undefined) continue;
    blocked.push({ sectionId: id, holder });
  }
  return blocked;
}

function remainingReferences(
  state: RootState,
  hits: readonly { path: (string | number)[] }[],
): SectionReference[] {
  const stageIds = (getProtocol(state)?.stages ?? []).map((stage) => stage.id);
  return hits.map((hit) => sectionReferenceAt(hit.path, stageIds));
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
