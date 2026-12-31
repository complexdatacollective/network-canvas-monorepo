import { createId } from '@paralleldrive/cuid2';
import { Effect, Layer, Redacted, Stream } from 'effect';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import { ProtocolEditingGroup } from '@codaco/protocol-builder-core/contract/editingGroup';
import { protocolOperationOf } from '@codaco/protocol-builder-core/contract/editingSchemas';
import {
  InvalidShape,
  NotLockHolder,
  OperationRefused,
  ProtocolNotFound,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import {
  planDeleteEntityType,
  planDeleteLayout,
  planDeleteVariable,
  planSetEdgeTypeDirection,
} from '@codaco/protocol-builder-core/planning/codebookPlans';
import {
  planCommitResources,
  planOperation,
} from '@codaco/protocol-builder-core/planning/operationPlans';
import {
  planCreate,
  planDeleteStage,
  planSubmit,
} from '@codaco/protocol-builder-core/planning/sectionPlans';
import type {
  Blocked,
  InvalidSection,
  NotFound,
  Referenced,
} from '@codaco/protocol-builder-core/planning/types';
import { contentHash } from '@codaco/protocol-builder-core/sections/apply';
import {
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import {
  applyToDraft,
  type Draft,
  hasDraft,
  planContextOf,
  readDraft,
  redoDraft,
  undoDraft,
  undoState,
} from '~/lib/protocol-draft/draftStore';
import {
  acquireLease,
  answerLeaseRequest,
  type LeaseHolder,
  type LeaseState,
  readHolder,
  readLease,
  releaseLease,
  renewLease,
  requestLease,
} from '~/lib/protocol-draft/lease';
import type { Editor, Person } from '~/lib/protocol-draft/types';
import { presenceOf, watchDraft } from '~/lib/protocol-draft/watchDraft';
import {
  callingEditor,
  callingPerson,
  holderOf,
  notEditing,
  ownLease,
  promotedIn,
  promotesNothing,
  promotionFailed,
  sectionLocked,
  settle,
  unexpected,
} from '~/lib/protocol-editing/draftWrites';
import {
  FrescoEditingGroup,
  type LeaseAnswer,
} from '~/lib/protocol-editing/frescoRpcGroup';
import { failed } from '~/lib/protocol-editing/resourceFailure';
import {
  discardResources,
  inspectResource,
  listResources,
  previewResource,
  readResourceOwner,
  stageApiKey,
  stageUploadedFile,
} from '~/lib/protocol-editing/resourceHandlers';
import { runOnServer } from '~/lib/protocol-editing/runOnServer';

// In Fresco the id of a protocol is the id of its lineage, and this route
// serves the draft of it.

const draftOf = Effect.fnUntraced(function* (protocolId: string) {
  const draft = yield* runOnServer(() => readDraft(protocolId));
  return draft ?? (yield* new ProtocolNotFound({ protocolId }));
});

const resourceOwner = Effect.fnUntraced(function* (protocolId: string) {
  const owner = yield* runOnServer(() => readResourceOwner(protocolId));
  return owner ?? (yield* new ProtocolNotFound({ protocolId }));
});

const requireDraft = (protocolId: string) =>
  runOnServer(() => hasDraft(protocolId)).pipe(
    Effect.filterOrFail(
      (exists) => exists,
      () => new ProtocolNotFound({ protocolId }),
    ),
    Effect.asVoid,
  );

const sectionOf = Effect.fnUntraced(function* (
  draft: Draft,
  id: ProtocolSectionId,
) {
  const section = draft.sections[id];
  if (!section) return yield* new SectionNotFound({ sectionId: id });
  return {
    document: Redacted.make(section.document),
    revision: {
      sequence: BigInt(section.sequence),
      contentHash: contentHash(section.document),
    },
  };
});

function readOnlyReason(
  person: Person,
  holder: LeaseHolder | null,
): ReadOnlyReason {
  if (!holder) return { kind: 'unavailable' };
  return holder.userId === person.userId
    ? { kind: 'ownOtherTab' }
    : { kind: 'person', displayName: Redacted.make(holder.username) };
}

const blocked = (refusal: Blocked) =>
  new SectionsLocked({ blocked: refusal.blocked });
const notFound = (refusal: NotFound) =>
  new SectionNotFound({ sectionId: refusal.sectionId });
const invalidShape = ({ sectionId: id, issues }: InvalidSection) =>
  new InvalidShape({ sectionId: id, issues });

function removalRefused(refusal: NotFound | Referenced | Blocked) {
  if (refusal.status === 'blocked') return blocked(refusal);
  if (refusal.status === 'notFound') return notFound(refusal);
  return new ReferencesRemain({ remaining: refusal.remaining });
}

type Removal = ReturnType<typeof planDeleteStage>;

/** Removes something from the protocol, with everything that referred to it. */
const remove = Effect.fnUntraced(function* (
  input: Readonly<{ protocolId: string; requestId?: string }>,
  operation: 'delete' | 'deleteVariable' | 'deleteEntityType',
  id: ProtocolSectionId,
  plan: (draft: Draft) => Removal,
) {
  const { protocolId, requestId = createId() } = input;
  const editor = yield* callingEditor;
  const { revision, changedSections } = yield* settle(
    protocolId,
    () =>
      applyToDraft({
        lineageId: protocolId,
        editor,
        requestId,
        operation,
        plan,
      }),
    {
      refused: removalRefused,
      leaseLost: () => sectionLocked(protocolId, id),
      promotionFailed: promotesNothing,
    },
  );
  return { revision, changedSections };
});

const builderHandlers = ProtocolBuilderGroup.toLayer({
  // The lease covers the whole draft, so the section of the tab that has the
  // lease is locked, and nothing is stored for it.
  AcquireLock: Effect.fnUntraced(function* ({ protocolId, sectionId: id }) {
    const person = yield* callingPerson;
    const holder = yield* runOnServer(() => readHolder(protocolId));
    const section = yield* sectionOf(yield* draftOf(protocolId), id);
    if (holder?.userId === person.userId && holder.tabId === person.tabId) {
      return { lock: 'held' as const, ...section };
    }
    return {
      lock: 'readOnly' as const,
      ...section,
      ...(holder ? { holder: presenceOf(holder) } : {}),
      reason: readOnlyReason(person, holder),
    };
  }),

  ReleaseLock: ({ protocolId }) => requireDraft(protocolId),

  GetSection: Effect.fnUntraced(function* ({ protocolId, sectionId: id }) {
    return yield* sectionOf(yield* draftOf(protocolId), id);
  }),

  ListSections: Effect.fnUntraced(function* ({ protocolId }) {
    const { sections } = yield* draftOf(protocolId);
    return {
      sectionIds: Object.keys(sections).map((id) =>
        sectionId(parseSectionId(id)),
      ),
    };
  }),

  // It ends after one answer. A stream that stays open would occupy the server
  // for as long as somebody follows the draft.
  WatchProtocol: ({ protocolId, since }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const events = yield* runOnServer(() =>
          watchDraft({ lineageId: protocolId, since }),
        );
        if (!events) return yield* new ProtocolNotFound({ protocolId });
        return Stream.fromIterable(events);
      }),
    ),

  Submit: Effect.fnUntraced(function* (input) {
    const { protocolId, requestId, sectionId: id, promote } = input;
    const editor = yield* callingEditor;
    const result = yield* settle(
      protocolId,
      () =>
        applyToDraft({
          lineageId: protocolId,
          editor,
          requestId,
          operation: 'submit',
          promote,
          plan: (draft, entries) => {
            const plan = planSubmit(planContextOf(draft), {
              sectionId: id,
              document: Redacted.value(input.document),
              assetEntries: promote && entries,
              interfaceText: input.interfaceText,
              codebook: input.codebook,
              retire: input.retire,
            });
            return plan.status === 'ok' ? { ...plan, sectionId: id } : plan;
          },
        }),
      {
        refused: (refusal) => {
          if (refusal.status === 'blocked') return blocked(refusal);
          if (refusal.status === 'notFound') return notFound(refusal);
          if (refusal.status === 'invalidShape') return invalidShape(refusal);
          return new NotLockHolder({ sectionId: id });
        },
        leaseLost: Effect.fnUntraced(function* () {
          const holder = yield* holderOf(protocolId);
          return yield* new NotLockHolder({ sectionId: id, ...holder });
        }),
        promotionFailed: promotionFailed(id),
      },
    );
    return { revision: result.revision, ...promotedIn(result) };
  }),

  Create: Effect.fnUntraced(function* (input) {
    const { protocolId, requestId, kind, promote } = input;
    const editor = yield* callingEditor;
    const result = yield* settle(
      protocolId,
      () =>
        applyToDraft({
          lineageId: protocolId,
          editor,
          requestId,
          operation: 'create',
          promote,
          plan: (draft, entries) =>
            planCreate(planContextOf(draft), {
              kind,
              document: Redacted.value(input.document),
              position: input.position,
              assetEntries: promote && entries,
              interfaceText: input.interfaceText,
              codebook: input.codebook,
              retire: input.retire,
              nextId: createProtocolObjectId,
            }),
        }),
      {
        refused: (refusal) => {
          if (refusal.status === 'blocked') return blocked(refusal);
          if (refusal.status === 'invalidShape') return invalidShape(refusal);
          return new SectionExists({ sectionId: refusal.sectionId });
        },
        // The section has no id yet, so the refusal names one that exists.
        leaseLost: () =>
          sectionLocked(
            protocolId,
            kind === 'stage' ? STAGE_ORDER_SECTION : SETTINGS_SECTION,
          ),
        promotionFailed: promotionFailed(),
      },
    );
    if (!result.sectionId) {
      return yield* Effect.die(new Error('A new section has no id'));
    }
    return {
      sectionId: result.sectionId,
      revision: result.revision,
      ...promotedIn(result),
    };
  }),

  Delete: Effect.fnUntraced(function* (input) {
    const { sectionId: id } = input;
    const ref = parseSectionId(id);
    return yield* remove(input, 'delete', id, (draft): Removal => {
      const context = planContextOf(draft);
      if (ref.kind === 'stage') return planDeleteStage(context, ref.stageId);
      if (ref.kind === 'codebookLayout') {
        return planDeleteLayout(context, ref.layoutId);
      }
      return { status: 'notFound', sectionId: id };
    });
  }),

  RefactorDeleteVariable: (input) =>
    remove(input, 'deleteVariable', sectionOfSubject(input.subject), (draft) =>
      planDeleteVariable(planContextOf(draft), input.subject, input.variableId),
    ),

  RefactorDeleteEntityType: (input) =>
    remove(
      input,
      'deleteEntityType',
      sectionOfSubject({ entity: input.entity, type: input.typeId }),
      (draft) =>
        planDeleteEntityType(planContextOf(draft), input.entity, input.typeId),
    ),

  RefactorSetEdgeTypeDirection: Effect.fnUntraced(function* (input) {
    const { protocolId, edgeTypeId, directed, properties } = input;
    const editor = yield* callingEditor;
    const { revision, changedSections } = yield* settle(
      protocolId,
      () =>
        applyToDraft({
          lineageId: protocolId,
          editor,
          requestId: input.requestId ?? createId(),
          operation: 'setEdgeTypeDirection',
          plan: (draft) =>
            planSetEdgeTypeDirection(planContextOf(draft), {
              edgeTypeId,
              directed,
              ...(properties && { properties: Redacted.value(properties) }),
            }),
        }),
      {
        refused: (refusal) =>
          refusal.status === 'invalidShape'
            ? invalidShape(refusal)
            : removalRefused(refusal),
        leaseLost: () =>
          sectionLocked(
            protocolId,
            sectionId({ kind: 'codebookEdge', typeId: edgeTypeId }),
          ),
        promotionFailed: promotesNothing,
      },
    );
    return { revision, changedSections };
  }),

  ResourcesList: Effect.fnUntraced(function* (input) {
    return yield* listResources(yield* resourceOwner(input.protocolId), input);
  }),

  ResourcesStage: Effect.fnUntraced(function* (input) {
    yield* requireDraft(input.protocolId);
    return input.request.kind === 'secret'
      ? yield* stageApiKey(input, input.request)
      : failed('bytesInRequest');
  }),

  ResourcesDiscard: Effect.fnUntraced(function* (input) {
    yield* requireDraft(input.protocolId);
    return yield* discardResources(input);
  }),

  ResourcesInspect: Effect.fnUntraced(function* (input) {
    return yield* inspectResource(
      yield* resourceOwner(input.protocolId),
      input,
    );
  }),

  ResourcesPreview: Effect.fnUntraced(function* (input) {
    return yield* previewResource(
      yield* resourceOwner(input.protocolId),
      input,
    );
  }),
});

const sectionOfSubject = (
  subject: Parameters<typeof planDeleteVariable>[1],
): ProtocolSectionId => {
  if (subject.entity === 'ego') return sectionId({ kind: 'codebookEgo' });
  const kind = subject.entity === 'node' ? 'codebookNode' : 'codebookEdge';
  return sectionId({ kind, typeId: subject.type });
};

const move = (write: typeof undoDraft) =>
  Effect.fnUntraced(function* ({
    protocolId,
    requestId,
  }: Readonly<{ protocolId: string; requestId: string }>) {
    const editor = yield* callingEditor;
    const outcome = yield* runOnServer(() =>
      write({ lineageId: protocolId, editor, requestId }),
    );
    if (outcome.status === 'applied' || outcome.status === 'repeated') {
      const { changedSections, canUndo, canRedo } = outcome.result;
      return { applied: true, changedSections, canUndo, canRedo };
    }
    if (outcome.status === 'nothing') {
      const state = yield* runOnServer(() => undoState(protocolId, editor));
      return { applied: false, changedSections: [], ...state };
    }
    if (outcome.status === 'leaseLost') {
      return yield* notEditing(outcome.lease);
    }
    if (outcome.status === 'noDraft') {
      return yield* new ProtocolNotFound({ protocolId });
    }
    return yield* unexpected(outcome.status);
  });

const editingHandlers = ProtocolEditingGroup.toLayer({
  Apply: Effect.fnUntraced(function* ({ protocolId, requestId, operation }) {
    const editor = yield* callingEditor;
    const commits = operation.type === 'commitResources';
    const { revision, changedSections } = yield* settle(
      protocolId,
      () =>
        applyToDraft({
          lineageId: protocolId,
          editor,
          requestId,
          operation: 'apply',
          promote: commits ? operation : undefined,
          plan: (draft, entries) =>
            commits
              ? planCommitResources(planContextOf(draft), entries)
              : planOperation(
                  planContextOf(draft),
                  protocolOperationOf(operation),
                  String(draft.sequence),
                ),
        }),
      {
        refused: (refusal) => {
          if (refusal.status === 'blocked') return blocked(refusal);
          if (refusal.status === 'invalidShape') return invalidShape(refusal);
          return new OperationRefused({ refusal: refusal.refusal });
        },
        leaseLost: notEditing,
        promotionFailed: promotionFailed(),
      },
    );
    return { revision, changedSections };
  }),

  Undo: move(undoDraft),
  Redo: move(redoDraft),

  GetHistory: Effect.fnUntraced(function* ({ protocolId }) {
    yield* requireDraft(protocolId);
    const person = yield* callingPerson;
    return yield* runOnServer(() => undoState(protocolId, person));
  }),
});

/** Makes one call about the lease, and says who has it afterwards. */
const leaseCall = Effect.fnUntraced(function* (
  protocolId: string,
  call: (editor: Editor) => Promise<LeaseState>,
) {
  yield* requireDraft(protocolId);
  const editor = yield* callingEditor;
  const lease = yield* runOnServer(() => call(editor));
  const own = lease.holder?.sameTab ? yield* ownLease(protocolId) : null;
  const answer: LeaseAnswer = { lease, fence: own?.fence ?? null };
  return answer;
});

const frescoHandlers = FrescoEditingGroup.toLayer({
  AcquireLease: ({ protocolId, takeOver }) =>
    leaseCall(protocolId, async (person) => {
      const outcome = await acquireLease(protocolId, person, { takeOver });
      return outcome.status === 'held'
        ? outcome.lease
        : readLease(protocolId, person);
    }),

  RenewLease: ({ protocolId, ...activity }) =>
    leaseCall(protocolId, async (editor) => {
      const { lease } = await renewLease(protocolId, editor, activity);
      return lease;
    }),

  ReleaseLease: ({ protocolId }) =>
    leaseCall(protocolId, async (editor) => {
      await releaseLease(protocolId, editor);
      return readLease(protocolId, editor);
    }),

  RequestLease: ({ protocolId }) =>
    leaseCall(protocolId, (person) => requestLease(protocolId, person)),

  AnswerLeaseRequest: ({ protocolId, request, answer }) =>
    leaseCall(protocolId, async (editor) => {
      const { lease } = await answerLeaseRequest(
        protocolId,
        editor,
        request,
        answer,
      );
      return lease;
    }),

  StageUpload: Effect.fnUntraced(function* (input) {
    yield* requireDraft(input.protocolId);
    return yield* stageUploadedFile(input);
  }),
});

/** What answers every procedure of `FrescoRpcGroup`. */
export const protocolHandlers = () =>
  Layer.mergeAll(builderHandlers, editingHandlers, frescoHandlers);
