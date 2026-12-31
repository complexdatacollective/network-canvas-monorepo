import { Redacted } from 'effect';
import { produce } from 'immer';

import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import {
  creationIndex,
  type InterfaceTextUpdate,
  isFinishSessionStage,
} from '@codaco/protocol-validation';

import type {
  CreateInputSchema,
  StageCodebookSection,
} from '../contract/schemas.ts';
import { withoutVersionsForCodebookChange } from '../operations/removedOptionVersions.ts';
import { retirableAssetsInSections } from '../retiredAssets.ts';
import { canonicalize, type SectionDoc } from '../sections/apply.ts';
import { isEmptyInterviewSection } from '../sections/protocolDocument.ts';
import {
  ASSETS_SECTION,
  protocolSections,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '../sections/protocolSections.ts';
import { assembledProtocol, stageReferences } from '../sections/references.ts';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '../sections/taxonomy.ts';
import {
  sectionShapeIssues,
  type SectionIssue,
} from '../sections/validation.ts';
import { clearEncryptedAttributes } from '../stages/encryptedAttributes.ts';
import {
  isLastAnonymisationStage,
  isLastFinishStage,
  stagesBlockingMove,
} from '../stages/stageGuards.ts';
import { assembledCurrentProtocol } from './assembledCurrentProtocol.ts';
import { documentsAfter } from './documentsAfter.ts';
import { nodeTypeWrites } from './nodeTypeWrites.ts';
import { changedSections } from './operationPlans.ts';
import { stageAsStored, withEdgeTypeColors } from './storedDocuments.ts';
import type {
  Blocked,
  InvalidSection,
  NotFound,
  PlanContext,
  PlannedWrites,
  Referenced,
  SectionWrite,
} from './types.ts';
import { NOTHING_OWNED, unlessBlocked } from './unlessBlocked.ts';

type CreatableSectionKind = (typeof CreateInputSchema)['Type']['kind'];

/** What a stage or codebook write carries besides its own document. */
type CarriedChanges = Readonly<{
  /** The manifest entries of the resources that the write promotes. */
  assetEntries?: Readonly<Record<string, unknown>> | undefined;
  interfaceText?: readonly InterfaceTextUpdate[] | undefined;
  codebook?: readonly StageCodebookSection[] | undefined;
  retire?: readonly string[] | undefined;
}>;

export type SubmitRequest = CarriedChanges &
  Readonly<{ sectionId: ProtocolSectionId; document: SectionDoc }>;

export type CreateRequest = CarriedChanges &
  Readonly<{
    kind: CreatableSectionKind;
    document: SectionDoc;
    position?: number | undefined;
    /** Asked once, and only when nothing blocks the write. */
    nextId: () => string;
  }>;

const INTERVIEW_SECTION = sectionId({ kind: 'codebookInterview' });

const CODEBOOK_CHANGED_MESSAGE =
  'This codebook section changed since you read it, or was created by someone else. Review it and try again.';

/**
 * Writes a section, with the asset manifest entries, the shared words and the
 * codebook sections that come with it.
 *
 * The manifest and the settings are sections like any other, so an editor
 * that holds one refuses the write: its next whole-section submit would take
 * out what this write put in.
 */
export function planSubmit(
  { documents, access }: PlanContext,
  request: SubmitRequest,
):
  | PlannedWrites
  | NotFound
  | Readonly<{ status: 'notLockHolder' }>
  | Blocked
  | InvalidSection {
  const { sectionId: id, document, assetEntries, retire } = request;
  if (documents[id] === undefined) return { status: 'notFound', sectionId: id };
  if (!access.callerHolds(id)) return { status: 'notLockHolder' };
  const issues = submittedIssues(documents, id, document);
  if (issues.length > 0) {
    return { status: 'invalidShape', sectionId: id, issues };
  }
  const owned = new Set([id]);
  if (assetEntries !== undefined || retire !== undefined) {
    const blocked = access.blockedBy([ASSETS_SECTION], owned);
    if (blocked.length > 0) return { status: 'blocked', blocked };
  }
  if (request.interfaceText !== undefined) {
    const blocked = access.blockedBy([SETTINGS_SECTION], owned);
    if (blocked.length > 0) return { status: 'blocked', blocked };
  }
  return planCarried({ documents, access }, request, {
    target: id,
    writes: [submittedWrite(documents, id, document)],
    isStage: parseSectionId(id).kind === 'stage',
  });
}

/**
 * Creates a section and, for a stage, its place in the stage order.
 *
 * A create is not made under a lock, so an editor that holds any existing
 * section it writes refuses it, the caller's own editor included: a draft of
 * the stage order that does not name the new stage would take it out again.
 */
export function planCreate(
  { documents, access }: PlanContext,
  request: CreateRequest,
):
  | (PlannedWrites & Readonly<{ sectionId: ProtocolSectionId }>)
  | Readonly<{ status: 'exists'; sectionId: ProtocolSectionId }>
  | Blocked
  | InvalidSection {
  const { kind, document, position, assetEntries, retire } = request;
  const isStage = kind === 'stage';
  const touched = [
    ...(isStage ? [STAGE_ORDER_SECTION] : []),
    ...(assetEntries === undefined && retire === undefined
      ? []
      : [ASSETS_SECTION]),
    ...(request.interfaceText === undefined ? [] : [SETTINGS_SECTION]),
  ];
  const blocked = access.blockedBy(touched, NOTHING_OWNED);
  if (blocked.length > 0) return { status: 'blocked', blocked };

  // The ego's and the interview's sections are each the one of their kind, so
  // they have no id.
  const id =
    kind === 'codebookEgo' || kind === 'codebookInterview'
      ? undefined
      : request.nextId();
  const target = createdSectionId(kind, id);
  if (documents[target] !== undefined) {
    return { status: 'exists', sectionId: target };
  }
  const created = isStage && id !== undefined ? { ...document, id } : document;
  const issues = createdIssues(target, created);
  if (issues.length > 0) {
    return { status: 'invalidShape', sectionId: target, issues };
  }
  const writes: SectionWrite[] = [submittedWrite(documents, target, created)];
  if (isStage && id !== undefined) {
    writes.push([
      STAGE_ORDER_SECTION,
      orderWithStage(documents, id, created, position),
    ]);
  }
  const planned = planCarried({ documents, access }, request, {
    target,
    writes,
    isStage,
  });
  return planned.status === 'ok' ? { ...planned, sectionId: target } : planned;
}

/**
 * Removes a stage and its place in the stage order. With the last
 * Anonymisation stage goes the encryption of every attribute; while another
 * one remains, the codebook is not written.
 *
 * A stage that other stages name is refused, not swept: a skip destination,
 * or the pedigree that a stage describes, is a decision about that other
 * stage, which removing this one must not change.
 *
 * The interview has to end at a finish stage, so the last one stays. No other
 * section names it, so the refusal names its place in the stage order.
 */
export function planDeleteStage(
  { documents, access }: PlanContext,
  stageId: string,
): PlannedWrites | NotFound | Referenced | Blocked {
  const target = sectionId({ kind: 'stage', stageId });
  if (documents[target] === undefined) {
    return { status: 'notFound', sectionId: target };
  }
  const order = documents[STAGE_ORDER_SECTION];
  if (order === undefined) {
    return { status: 'notFound', sectionId: STAGE_ORDER_SECTION };
  }
  const remaining = stageReferences(assembledProtocol(documents), stageId);
  if (remaining.length > 0) return { status: 'referenced', remaining };
  const ordered = orderedStages(documents, order);
  if (isLastFinishStage(ordered, stageId)) {
    const index = ordered.findIndex(({ id }) => id === stageId);
    return {
      status: 'referenced',
      remaining: [{ sectionId: STAGE_ORDER_SECTION, path: ['stages', index] }],
    };
  }
  const stages = stageList(order).filter((entry) => entry !== stageId);
  return unlessBlocked(access, [
    [target, undefined],
    [STAGE_ORDER_SECTION, { ...order, stages }],
    ...(isLastAnonymisationStage(ordered, stageId)
      ? nodeTypeWrites(documents, produce(clearEncryptedAttributes))
      : []),
  ]);
}

function planCarried(
  { documents, access }: PlanContext,
  { assetEntries, interfaceText, codebook, retire }: CarriedChanges,
  {
    target,
    writes,
    isStage,
  }: Readonly<{
    target: ProtocolSectionId;
    writes: readonly SectionWrite[];
    isStage: boolean;
  }>,
): PlannedWrites | Blocked | InvalidSection {
  // What the write carries is added to the sections as its own document leaves
  // them, because that document can be the manifest or the settings.
  const written = documentsAfter(documents, writes);
  const settings =
    interfaceText === undefined
      ? undefined
      : settingsWith(written, interfaceText);
  if (settings !== undefined) {
    const issues = sectionShapeIssues(SETTINGS_SECTION, settings);
    if (issues.length > 0) {
      return { status: 'invalidShape', sectionId: SETTINGS_SECTION, issues };
    }
  }
  const carried =
    codebook === undefined
      ? { status: 'ok' as const, writes: [] }
      : planCodebook({ documents, access }, codebook, { target, isStage });
  if (carried.status !== 'ok') return carried;
  const manifest = manifestAfter(
    documentsAfter(written, carried.writes),
    assetEntries,
    retire,
  );
  const replaced = new Set([
    ...(manifest === undefined ? [] : [ASSETS_SECTION]),
    ...(settings === undefined ? [] : [SETTINGS_SECTION]),
  ]);
  return withoutRemovedOptions(
    { documents, access },
    withEdgeTypeColors(documents, [
      ...writes.filter(([id]) => !replaced.has(id)),
      ...(manifest === undefined ? [] : [[ASSETS_SECTION, manifest] as const]),
      ...(settings === undefined
        ? []
        : [[SETTINGS_SECTION, settings] as const]),
      ...carried.writes,
    ]),
  );
}

/** Why `document` cannot be created as the section `id`. */
function createdIssues(
  id: ProtocolSectionId,
  document: SectionDoc,
): SectionIssue[] {
  const issues = sectionShapeIssues(id, document);
  if (issues.length > 0) return issues;
  // The protocol contains the interview's section only while it has definitions.
  return id === INTERVIEW_SECTION && isEmptyInterviewSection(document)
    ? [{ path: [], message: 'An empty section cannot be created.' }]
    : [];
}

/** Why `document` cannot take the place of the section that is stored as `id`. */
function submittedIssues(
  documents: PlanContext['documents'],
  id: ProtocolSectionId,
  document: SectionDoc,
): SectionIssue[] {
  const { kind } = parseSectionId(id);
  if (kind === 'assets') return manifestIssues(documents[id] ?? {}, document);
  const issues = sectionShapeIssues(id, document);
  if (issues.length > 0) return issues;
  if (kind === 'stage') return stageTypeIssues(documents[id], document);
  if (kind === 'stageOrder') return stageOrderIssues(documents, document);
  return [];
}

/**
 * A submitted manifest can only leave entries out: a new entry comes with the
 * resource that a write promotes. Every other entry is the stored one, which
 * can be an API key stored without its value, so its shape is not checked.
 */
function manifestIssues(
  stored: SectionDoc,
  submitted: SectionDoc,
): SectionIssue[] {
  return Object.entries(submitted).flatMap(([assetId, entry]) => {
    if (!Object.hasOwn(stored, assetId)) {
      return [
        {
          path: [assetId],
          message: 'A resource cannot be added without its file or its value.',
        },
      ];
    }
    return canonicalize(entry) === canonicalize(stored[assetId])
      ? []
      : [{ path: [assetId], message: 'A stored resource cannot be changed.' }];
  });
}

/**
 * The finish stages sit together at the end of the interview, so changing the
 * type of a stage into or out of theirs would leave a stage that no participant
 * reaches, or no stage to end at.
 */
function stageTypeIssues(
  stored: SectionDoc | undefined,
  submitted: SectionDoc,
): SectionIssue[] {
  return isFinishSessionStage({ type: stageTypeOf(stored) }) ===
    isFinishSessionStage({ type: stageTypeOf(submitted) })
    ? []
    : [
        {
          path: ['type'],
          message:
            'A stage cannot be changed into the finish stage, or the finish stage into another kind of stage.',
        },
      ];
}

/**
 * A submitted order has each stage of the protocol once, and moves no stage to
 * a place that a stage may not have (see `stagesBlockingMove`).
 */
function stageOrderIssues(
  documents: PlanContext['documents'],
  submitted: SectionDoc,
): SectionIssue[] {
  const stored = stageList(documents[STAGE_ORDER_SECTION] ?? {});
  const next = stageList(submitted);
  if (
    next.length !== stored.length ||
    next.some((id) => !stored.includes(id))
  ) {
    return [
      {
        path: ['stages'],
        message:
          'The order of the stages must contain each stage of the protocol once.',
      },
    ];
  }
  const { stages } = assembledCurrentProtocol(documents, {
    tolerateStageOrder: true,
  });
  const reordered = next.flatMap((id) =>
    stages.filter((stage) => stage.id === id),
  );
  return stagesBlockingMove(stages, reordered).length === 0
    ? []
    : [
        {
          path: ['stages'],
          message:
            'A stage must come before the stage that its skip logic leads to, and the finish stages must come last.',
        },
      ];
}

/**
 * `writes`, and what else has to be written so that no text in the protocol has
 * a version for an option that they delete from the codebook (see
 * `withoutVersionsForCodebookChange`).
 */
function withoutRemovedOptions(
  { documents, access }: PlanContext,
  writes: readonly SectionWrite[],
): PlannedWrites | Blocked {
  if (!writes.some(([id]) => parseSectionId(id).kind.startsWith('codebook'))) {
    return { status: 'ok', writes };
  }
  const tolerant = { tolerateStageOrder: true };
  const next = documentsAfter(documents, writes);
  const { interfaceText } = next[SETTINGS_SECTION] ?? {};
  // Assembling a protocol leaves out the interface text that no stage shows,
  // which must stay stored.
  const after = {
    ...assembledCurrentProtocol(next, tolerant),
    ...(interfaceText === undefined ? {} : { interfaceText }),
  };
  const pruned = withoutVersionsForCodebookChange(
    assembledCurrentProtocol(documents, tolerant),
    after,
  );
  if (pruned === after) return { status: 'ok', writes };
  const changed = new Map(
    changedSections(protocolSections(after), protocolSections(pruned)),
  );
  const written = new Set(writes.map(([id]) => id));
  const others = [...changed].filter(([id]) => !written.has(id));
  const blocked = access.blockedBy(
    others.map(([id]) => id),
    written,
  );
  if (blocked.length > 0) return { status: 'blocked', blocked };
  return {
    status: 'ok',
    writes: [
      ...writes.map(([id, document]): SectionWrite => [
        id,
        changed.get(id) ?? document,
      ]),
      ...others,
    ],
  };
}

/**
 * The codebook sections that a stage's write carries, or why they cannot be
 * written. A section that the protocol does not have is created. One that it
 * has is written only by the editor that holds it, so a section that somebody
 * else created or changed since the writer read it is never overwritten.
 */
function planCodebook(
  { documents, access }: PlanContext,
  codebook: readonly StageCodebookSection[],
  {
    target,
    isStage,
  }: Readonly<{ target: ProtocolSectionId; isStage: boolean }>,
): PlannedWrites | Blocked | InvalidSection {
  if (!isStage) {
    return {
      status: 'invalidShape',
      sectionId: target,
      issues: [
        {
          path: ['codebook'],
          message: 'only a stage is written with codebook sections',
        },
      ],
    };
  }
  const writes = codebook.map(
    (entry) => [entry.sectionId, Redacted.value(entry.document)] as const,
  );
  for (const [id, document] of writes) {
    const issues = sectionShapeIssues(id, document);
    if (issues.length > 0) {
      return { status: 'invalidShape', sectionId: id, issues };
    }
  }
  const ids = writes.map(([id]) => id);
  const blocked = access.blockedBy(ids, new Set<ProtocolSectionId>(ids));
  if (blocked.length > 0) return { status: 'blocked', blocked };
  const unread = ids.find(
    (id) => documents[id] !== undefined && !access.callerHolds(id),
  );
  return unread === undefined
    ? {
        status: 'ok',
        // A new section of the interview that is empty is not stored.
        writes: writes
          .filter(
            ([id, document]) =>
              id !== INTERVIEW_SECTION ||
              documents[id] !== undefined ||
              !isEmptyInterviewSection(document),
          )
          .map(([id, document]) => submittedWrite(documents, id, document)),
      }
    : {
        status: 'invalidShape',
        sectionId: unread,
        issues: [{ path: ['codebook'], message: CODEBOOK_CHANGED_MESSAGE }],
      };
}

/**
 * The write of a section that an editor submitted, as it is stored. A document
 * that leaves the interview without definitions removes its section (see
 * `Submit`).
 */
function submittedWrite(
  documents: PlanContext['documents'],
  id: ProtocolSectionId,
  document: SectionDoc,
): SectionWrite {
  const removes =
    id === INTERVIEW_SECTION &&
    documents[id] !== undefined &&
    isEmptyInterviewSection(document);
  if (removes) return [id, undefined];
  return parseSectionId(id).kind === 'stage'
    ? [id, stageAsStored(id, document)]
    : [id, document];
}

/**
 * The manifest that a write leaves, where `documents` are the sections with the
 * write's own documents: `entries` added, and each retired resource that no
 * section names taken out, or `undefined` when neither changes it.
 */
function manifestAfter(
  documents: PlanContext['documents'],
  entries: Readonly<Record<string, unknown>> | undefined,
  retire: readonly string[] | undefined,
): SectionDoc | undefined {
  const next = { ...documents };
  if (entries !== undefined) {
    next[ASSETS_SECTION] = { ...documents[ASSETS_SECTION], ...entries };
  }
  const retired = new Set(
    retire === undefined ? [] : retirableAssetsInSections(next, retire),
  );
  if (retired.size === 0) {
    return entries === undefined ? undefined : next[ASSETS_SECTION];
  }
  return Object.fromEntries(
    Object.entries(next[ASSETS_SECTION] ?? {}).filter(
      ([assetId]) => !retired.has(assetId),
    ),
  );
}

function settingsWith(
  documents: PlanContext['documents'],
  updates: readonly InterfaceTextUpdate[],
): SectionDoc {
  const settings = documents[SETTINGS_SECTION] ?? {};
  return {
    ...settings,
    interfaceText: interfaceTextWithUpdates(settings.interfaceText, updates),
  };
}

/** The stage order with a new stage placed where every host places one. */
function orderWithStage(
  documents: PlanContext['documents'],
  stageId: string,
  stage: SectionDoc,
  position: number | undefined,
): SectionDoc {
  const order = documents[STAGE_ORDER_SECTION] ?? {};
  const stages = stageList(order);
  const index = creationIndex(
    orderedStages(documents, order),
    { type: stageTypeOf(stage) },
    position,
  );
  return { ...order, stages: stages.toSpliced(index, 0, stageId) };
}

function createdSectionId(
  kind: CreatableSectionKind,
  id: string | undefined,
): ProtocolSectionId {
  if (kind === 'codebookEgo' || kind === 'codebookInterview') {
    return sectionId({ kind });
  }
  if (id === undefined) throw new Error(`a ${kind} section needs an id`);
  if (kind === 'stage') return sectionId({ kind: 'stage', stageId: id });
  if (kind === 'codebookLayout') {
    return sectionId({ kind: 'codebookLayout', layoutId: id });
  }
  return sectionId({ kind, typeId: id });
}

/** The id and the type of each stage, in the stage order. */
function orderedStages(documents: PlanContext['documents'], order: SectionDoc) {
  return stageList(order).map((id) => ({
    id,
    type: stageTypeOf(documents[sectionId({ kind: 'stage', stageId: id })]),
  }));
}

function stageTypeOf(stage: SectionDoc | undefined): string {
  return typeof stage?.type === 'string' ? stage.type : '';
}

function stageList(order: SectionDoc): string[] {
  return Array.isArray(order.stages)
    ? order.stages.filter((entry): entry is string => typeof entry === 'string')
    : [];
}
