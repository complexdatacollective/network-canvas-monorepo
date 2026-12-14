import { Predicate, Redacted } from 'effect';

import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import {
  InvalidShape,
  NotLockHolder,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  CodebookSubject,
  StageCodebookSection,
} from '@codaco/protocol-builder-core/contract/schemas';
import { retirableAssetsInSections } from '@codaco/protocol-builder-core/retired-assets';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder/host/protocolSections';
import type { SectionHolder } from '@codaco/protocol-builder/state/hooks';
import {
  createEntityTypeId,
  createProtocolObjectId,
  findTimelineStructureProblems,
  isFinishSessionStage,
  type InterfaceTextUpdate,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import {
  assembledProtocol,
  entityTypeReferences,
  stageReferences,
  sweepReferences,
  variableReferences,
  type SectionReference,
} from '@codaco/studio-sync/section-references';
import { sectionShapeIssues } from '@codaco/studio-sync/section-validation';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/studio-sync/taxonomy';

import {
  codebookSectionId,
  stageList,
  type RedcapProtocolStore,
  type SectionWrite,
  type WritePlan,
} from './protocolStore.ts';

export type SubmitRefusal =
  | InvalidShape
  | NotLockHolder
  | SectionNotFound
  | SectionsLocked;

export type CreateRefusal = InvalidShape | SectionExists | SectionsLocked;

export type RefactorRefusal =
  | ReferencesRemain
  | SectionNotFound
  | SectionsLocked;

type Plan<R> = WritePlan<R>;

const CODEBOOK_CHANGED_MESSAGE =
  'This codebook section changed since you read it, or was created by someone else. Review it and try again.';

const refuse = <R>(refusal: R): Plan<R> => ({ status: 'refuse', refusal });

const invalid = (
  id: ProtocolSectionId,
  message: string,
  path: (string | number)[] = [],
): Plan<InvalidShape> =>
  refuse(new InvalidShape({ sectionId: id, issues: [{ path, message }] }));

// An editor holding a section would submit its whole draft next and undo the write.
function blockedBy(
  store: RedcapProtocolStore,
  ids: readonly ProtocolSectionId[],
  owned: ReadonlySet<ProtocolSectionId> = new Set<ProtocolSectionId>(),
): SectionHolder[] {
  return ids.flatMap((id) => {
    if (owned.has(id)) return [];
    const holder = store.holderOf(id);
    return holder === undefined ? [] : [{ sectionId: id, holder }];
  });
}

export type Extras = Readonly<{
  entries?: Readonly<Record<string, unknown>>;
  interfaceText?: readonly InterfaceTextUpdate[];
  codebook?: readonly StageCodebookSection[];
  retire?: readonly string[];
}>;

function planExtras(
  store: RedcapProtocolStore,
  target: ProtocolSectionId,
  isStage: boolean,
  base: readonly SectionWrite[],
  extras: Extras,
):
  | Readonly<{ status: 'ok'; writes: SectionWrite[] }>
  | Readonly<{ status: 'refuse'; refusal: InvalidShape }> {
  const writes: SectionWrite[] = [...base];
  if (extras.interfaceText !== undefined) {
    const settings = store.read(SETTINGS_SECTION)?.document ?? {};
    const next = {
      ...settings,
      interfaceText: interfaceTextWithUpdates(
        settings.interfaceText,
        extras.interfaceText,
      ),
    };
    const issues = sectionShapeIssues(SETTINGS_SECTION, next);
    if (issues.length > 0)
      return {
        status: 'refuse',
        refusal: new InvalidShape({ sectionId: SETTINGS_SECTION, issues }),
      };
    writes.push([SETTINGS_SECTION, next]);
  }
  if (extras.codebook !== undefined) {
    if (!isStage)
      return {
        status: 'refuse',
        refusal: new InvalidShape({
          sectionId: target,
          issues: [
            {
              path: ['codebook'],
              message: 'only a stage is written with codebook sections',
            },
          ],
        }),
      };
    for (const { sectionId: id, document } of extras.codebook) {
      const issues = sectionShapeIssues(id, Redacted.value(document));
      if (issues.length > 0)
        return {
          status: 'refuse',
          refusal: new InvalidShape({ sectionId: id, issues }),
        };
    }
    // Existing sections are written only under this window's lock, so concurrent changes are never overwritten.
    for (const { sectionId: id } of extras.codebook) {
      if (!store.has(id) || store.isHeld(id)) continue;
      return {
        status: 'refuse',
        refusal: new InvalidShape({
          sectionId: id,
          issues: [{ path: ['codebook'], message: CODEBOOK_CHANGED_MESSAGE }],
        }),
      };
    }
    for (const { sectionId: id, document } of extras.codebook)
      writes.push([id, Redacted.value(document)]);
  }
  if (extras.entries !== undefined)
    writes.push([
      ASSETS_SECTION,
      { ...store.documents(writes)[ASSETS_SECTION], ...extras.entries },
    ]);
  if (extras.retire !== undefined) {
    const retired = new Set(
      retirableAssetsInSections(store.documents(writes), extras.retire),
    );
    if (retired.size > 0) {
      const manifest = store.documents(writes)[ASSETS_SECTION] ?? {};
      writes.push([
        ASSETS_SECTION,
        Object.fromEntries(
          Object.entries(manifest).filter(([id]) => !retired.has(id)),
        ),
      ]);
    }
  }
  return { status: 'ok', writes };
}

function extrasTouch(extras: Extras): ProtocolSectionId[] {
  return [
    ...(extras.entries === undefined && extras.retire === undefined
      ? []
      : [ASSETS_SECTION]),
    ...(extras.interfaceText === undefined ? [] : [SETTINGS_SECTION]),
  ];
}

type TimelineStage = Readonly<{ type: string }>;

const timelineStageOf = (document: SectionDoc | undefined): TimelineStage => ({
  type: typeof document?.type === 'string' ? document.type : '',
});

function timeline(
  documents: Readonly<Record<string, SectionDoc>>,
  order: readonly string[],
): TimelineStage[] {
  return order.map((stageId) =>
    timelineStageOf(documents[sectionId({ kind: 'stage', stageId })]),
  );
}

function creationIndex(
  stages: readonly TimelineStage[],
  stage: TimelineStage,
  requested: number,
): number {
  const firstFinish = stages.findIndex(isFinishSessionStage);
  if (isFinishSessionStage(stage))
    return firstFinish === -1
      ? stages.length
      : Math.max(requested, firstFinish);
  return firstFinish === -1 ? requested : Math.min(requested, firstFinish);
}

const addsTimelineProblems = (
  current: readonly TimelineStage[],
  proposed: readonly TimelineStage[],
): boolean =>
  findTimelineStructureProblems(proposed).length >
  findTimelineStructureProblems(current).length;

export function planSubmit(
  store: RedcapProtocolStore,
  id: ProtocolSectionId,
  document: SectionDoc,
  extras: Extras,
): Plan<SubmitRefusal> {
  const before = store.read(id);
  if (before === undefined)
    return refuse(new SectionNotFound({ sectionId: id }));
  if (!store.isHeld(id)) return refuse(new NotLockHolder({ sectionId: id }));
  const issues = sectionShapeIssues(id, document);
  if (issues.length > 0)
    return refuse(new InvalidShape({ sectionId: id, issues }));
  const ref = parseSectionId(id);
  if (
    ref.kind === 'stage' &&
    isFinishSessionStage(timelineStageOf(before.document)) !==
      isFinishSessionStage(timelineStageOf(document))
  )
    return invalid(
      id,
      'A stage cannot be changed into the finish stage, or the finish stage into another kind of stage.',
      ['type'],
    );
  if (ref.kind === 'stageOrder') {
    const current = stageList(before.document);
    const next = stageList(document);
    if (
      current.length !== next.length ||
      current.some((stageId) => !next.includes(stageId))
    )
      return invalid(
        id,
        'A stage order lists every stage of the protocol, and only those.',
        ['stages'],
      );
    const documents = store.documents();
    if (
      addsTimelineProblems(
        timeline(documents, current),
        timeline(documents, next),
      )
    )
      return invalid(
        id,
        'The interview has to end with its finish stage, so a stage cannot move after it.',
        ['stages'],
      );
  }
  const blocked = blockedBy(store, extrasTouch(extras), new Set([id]));
  if (blocked.length > 0) return refuse(new SectionsLocked({ blocked }));
  if (extras.codebook !== undefined) {
    const ids = extras.codebook.map(({ sectionId: codebookId }) => codebookId);
    const held = blockedBy(store, ids, new Set(ids));
    if (held.length > 0) return refuse(new SectionsLocked({ blocked: held }));
  }
  const planned = planExtras(
    store,
    id,
    ref.kind === 'stage',
    [[id, document]],
    extras,
  );
  if (planned.status === 'refuse') return planned;
  return { status: 'write', writes: planned.writes };
}

export type CreatableSectionKind =
  | 'stage'
  | 'codebookNode'
  | 'codebookEdge'
  | 'codebookEgo';

function createdSectionId(
  kind: CreatableSectionKind,
  minted: string,
): ProtocolSectionId {
  if (kind === 'codebookEgo') return sectionId({ kind });
  if (kind === 'stage') return sectionId({ kind, stageId: minted });
  return sectionId({ kind, typeId: minted });
}

export type CreatedSection = Readonly<{
  kind: CreatableSectionKind;
  target: ProtocolSectionId;
  minted: string;
}>;

export function mintSection(kind: CreatableSectionKind): CreatedSection {
  const minted =
    kind === 'stage' ? createProtocolObjectId() : createEntityTypeId();
  return { kind, target: createdSectionId(kind, minted), minted };
}

export function planCreate(
  store: RedcapProtocolStore,
  { kind, target, minted }: CreatedSection,
  document: SectionDoc,
  position: number | undefined,
  extras: Extras,
): Plan<CreateRefusal> {
  // A create holds no lock: an editor's whole-section draft of these would undo it.
  const blocked = blockedBy(store, [
    ...(kind === 'stage' ? [STAGE_ORDER_SECTION] : []),
    ...extrasTouch(extras),
  ]);
  if (blocked.length > 0) return refuse(new SectionsLocked({ blocked }));
  if (store.has(target))
    return refuse(new SectionExists({ sectionId: target }));
  const created: SectionDoc =
    kind === 'stage' ? { ...document, id: minted } : document;
  const issues = sectionShapeIssues(target, created);
  if (issues.length > 0)
    return refuse(new InvalidShape({ sectionId: target, issues }));
  if (extras.codebook !== undefined) {
    const ids = extras.codebook.map(({ sectionId: codebookId }) => codebookId);
    const held = blockedBy(store, ids, new Set(ids));
    if (held.length > 0) return refuse(new SectionsLocked({ blocked: held }));
  }
  const base: SectionWrite[] = [[target, created]];
  if (kind === 'stage') {
    const order = store.read(STAGE_ORDER_SECTION)?.document ?? { stages: [] };
    const stages = stageList(order);
    const at = creationIndex(
      timeline(store.documents(), stages),
      timelineStageOf(created),
      Math.min(position ?? stages.length, stages.length),
    );
    stages.splice(at, 0, minted);
    base.push([STAGE_ORDER_SECTION, { ...order, stages }]);
  }
  const planned = planExtras(store, target, kind === 'stage', base, extras);
  if (planned.status === 'refuse') return planned;
  return { status: 'write', writes: planned.writes };
}

export function planDeleteStage(
  store: RedcapProtocolStore,
  stageId: string,
): Plan<RefactorRefusal> {
  const target = sectionId({ kind: 'stage', stageId });
  if (!store.has(target))
    return refuse(new SectionNotFound({ sectionId: target }));
  const documents = store.documents();
  const remaining = stageReferences(assembledProtocol(documents), stageId);
  if (remaining.length > 0) return refuse(new ReferencesRemain({ remaining }));
  const order = store.read(STAGE_ORDER_SECTION)?.document ?? { stages: [] };
  const stages = stageList(order);
  const kinds = timeline(documents, stages);
  const finishIds = stages.filter((_, index) =>
    isFinishSessionStage(kinds[index]),
  );
  if (finishIds.length === 1 && finishIds[0] === stageId)
    return refuse(
      new ReferencesRemain({
        remaining: [
          {
            sectionId: STAGE_ORDER_SECTION,
            path: ['stages', stages.indexOf(stageId)],
          },
        ],
      }),
    );
  // The stage's own editor may hold it: the deletion is asked for from it.
  const blocked = blockedBy(
    store,
    [target, STAGE_ORDER_SECTION],
    new Set([target]),
  );
  if (blocked.length > 0) return refuse(new SectionsLocked({ blocked }));
  return {
    status: 'write',
    writes: [
      [target, undefined],
      [
        STAGE_ORDER_SECTION,
        { ...order, stages: stages.filter((entry) => entry !== stageId) },
      ],
    ],
  };
}

function planRefactor(
  store: RedcapProtocolStore,
  seed: readonly SectionWrite[],
  referencesTo: (
    assembled: ReturnType<typeof assembledProtocol>,
  ) => SectionReference[],
): Plan<RefactorRefusal> {
  const sweep = sweepReferences(store.documents(seed), (documents) =>
    referencesTo(assembledProtocol(documents)),
  );
  if (sweep.remaining.length > 0)
    return refuse(new ReferencesRemain({ remaining: sweep.remaining }));
  const writes: SectionWrite[] = [...seed, ...sweep.rewritten];
  const blocked = blockedBy(
    store,
    writes.map(([id]) => id),
    new Set(seed.map(([id]) => id)),
  );
  if (blocked.length > 0) return refuse(new SectionsLocked({ blocked }));
  return { status: 'write', writes };
}

export function planDeleteVariable(
  store: RedcapProtocolStore,
  subject: CodebookSubject,
  variableId: string,
): Plan<RefactorRefusal> {
  const owner = codebookSectionId(subject);
  const state = store.read(owner);
  if (state === undefined)
    return refuse(new SectionNotFound({ sectionId: owner }));
  const { variables } = state.document;
  const kept = Predicate.isObject(variables)
    ? Object.fromEntries(
        Object.entries(variables).filter(([id]) => id !== variableId),
      )
    : {};
  return planRefactor(
    store,
    [[owner, { ...state.document, variables: kept }]],
    (assembled) => variableReferences(assembled, subject, variableId),
  );
}

export function planDeleteEntityType(
  store: RedcapProtocolStore,
  entity: 'node' | 'edge',
  typeId: string,
): Plan<RefactorRefusal> {
  const owner = codebookSectionId({ entity, type: typeId });
  if (!store.has(owner))
    return refuse(new SectionNotFound({ sectionId: owner }));
  return planRefactor(store, [[owner, undefined]], (assembled) =>
    entityTypeReferences(assembled, entity, typeId),
  );
}
