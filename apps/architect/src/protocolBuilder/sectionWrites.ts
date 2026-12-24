import { Redacted } from 'effect';
import type { z } from 'zod';

import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import type { StageCodebookSection } from '@codaco/protocol-builder-core/contract/schemas';
import { retirableAssets } from '@codaco/protocol-builder-core/retired-assets';
import {
  canonicalize,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  layoutReferences,
  stageReferences,
  type SectionReference,
} from '@codaco/protocol-builder-core/sections/references';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
  type SectionRef,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  sectionShapeIssues,
  SettingsSectionSchema,
  StageOrderSectionSchema,
  toSectionIssues,
  type SectionIssue,
} from '@codaco/protocol-builder-core/sections/validation';
import { STAGE_ORDER_SECTION } from '@codaco/protocol-builder/host/protocolSections';
import {
  createEntityTypeId,
  createProtocolObjectId,
  EdgeDefinitionSchema,
  EgoDefinitionSchema,
  InterviewDefinitionSchema,
  createVariableId,
  isFinishSessionStage,
  LayoutDefinitionSchema,
  NodeDefinitionSchema,
  stageSchema,
  type CurrentProtocol,
  type EntityDefinition,
  type InterfaceTextUpdate,
} from '@codaco/protocol-validation';
import { actionCreators as protocolActionCreators } from '~/ducks/modules/activeProtocol';
import { deleteAsset } from '~/ducks/modules/protocol/assetManifest';
import {
  createEdgeAsync,
  createTypeAsync,
  deleteLayout,
  setInterview,
  setLayout,
  updateTypeAsync,
} from '~/ducks/modules/protocol/codebook';
import {
  commitStage,
  type CommittedCodebookSection,
} from '~/ducks/modules/protocol/commitStage';
import {
  isLastFinishStage,
  actionCreators as stageActionCreators,
} from '~/ducks/modules/protocol/stages';
import { getAssetManifest, getProtocol } from '~/selectors/protocol';

import type { ArchitectStore } from './architectStore.ts';

/**
 * `updateType` reads a type id for `node` and `edge` only; the ego definition
 * is the codebook's single `ego` key, so the value here is never read.
 */
const EGO_TYPE = 'ego';

export type SectionWrite =
  | Readonly<{ status: 'written' }>
  | Readonly<{ status: 'refused'; issues: SectionIssue[] }>;

export type SectionCreation =
  | Readonly<{ status: 'created'; sectionId: ProtocolSectionId }>
  | Readonly<{ status: 'exists'; sectionId: ProtocolSectionId }>
  | Readonly<{
      status: 'refused';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    }>;

export type CreatableSectionKind =
  | 'stage'
  | 'codebookNode'
  | 'codebookEdge'
  | 'codebookEgo'
  | 'codebookInterview'
  | 'codebookLayout';

function refuseParse(
  schema: z.ZodType,
  document: unknown,
  error: z.ZodError,
): SectionWrite & { status: 'refused' } {
  return {
    status: 'refused',
    issues: toSectionIssues(schema, document, error.issues),
  };
}

function refuse(
  message: string,
  path: (string | number)[] = [],
): SectionWrite & { status: 'refused' } {
  return { status: 'refused', issues: [{ path, message }] };
}

/**
 * The move `moveStage` would have to make to reach `next`, or `undefined` if
 * no single relocation does.
 *
 * A researcher reorders the timeline by dragging one stage, which is the move
 * Architect's only stage-order writer applies. Two orders one relocation apart
 * differ over a contiguous run, so the ends of that run are the only candidate
 * moves and applying one of them settles it.
 */
function singleRelocation(
  current: readonly string[],
  next: readonly string[],
): Readonly<{ oldIndex: number; newIndex: number }> | undefined {
  if (current.length !== next.length) return undefined;
  let first = 0;
  while (first < current.length && current[first] === next[first]) first += 1;
  if (first === current.length) return undefined;
  let last = current.length - 1;
  while (last > first && current[last] === next[last]) last -= 1;

  for (const move of [
    { oldIndex: first, newIndex: last },
    { oldIndex: last, newIndex: first },
  ]) {
    const moved = [...current];
    const [item] = moved.splice(move.oldIndex, 1);
    if (item === undefined) continue;
    moved.splice(move.newIndex, 0, item);
    if (moved.every((id, index) => id === next[index])) return move;
  }
  return undefined;
}

async function writeEntityDefinition(
  store: ArchitectStore,
  entity: 'node' | 'edge' | 'ego',
  type: string,
  configuration: Partial<EntityDefinition>,
): Promise<SectionWrite> {
  await store
    .dispatch(updateTypeAsync({ entity, type, configuration }))
    .unwrap();
  return { status: 'written' };
}

/** The protocol's shared words, as a stage's save writes them. */
type StageInterfaceText = NonNullable<CurrentProtocol['interfaceText']>;

/**
 * The protocol's shared words with the ones a saved stage brings in written
 * over them, as the settings would hold them, or why the settings could not:
 * what a stage's submit or create carries as `interfaceText`.
 */
export function stageInterfaceText(
  store: ArchitectStore,
  updates: readonly InterfaceTextUpdate[],
):
  | Readonly<{ status: 'written'; interfaceText: StageInterfaceText }>
  | Readonly<{ status: 'refused'; issues: SectionIssue[] }> {
  const schema = SettingsSectionSchema.shape.interfaceText;
  const words = interfaceTextWithUpdates(
    getProtocol(store.getState())?.interfaceText,
    updates,
  );
  const parsed = schema.safeParse(words);
  if (!parsed.success) {
    const refused = refuseParse(schema, words, parsed.error);
    return {
      status: 'refused',
      issues: refused.issues.map((issue) => ({
        ...issue,
        path: ['interfaceText', ...issue.path],
      })),
    };
  }
  return { status: 'written', interfaceText: parsed.data ?? {} };
}

/**
 * The codebook sections a stage's save carries, parsed as the codebook holds
 * them, or the first section that cannot be held: what a stage's submit or
 * create carries as `codebook`. Nothing is written here.
 */
export function stageCodebook(sections: readonly StageCodebookSection[]):
  | Readonly<{ status: 'written'; codebook: CommittedCodebookSection[] }>
  | Readonly<{
      status: 'refused';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    }> {
  const codebook: CommittedCodebookSection[] = [];
  for (const { sectionId: id, document: redacted } of sections) {
    const document = Redacted.value(redacted);
    const ref = parseSectionId(id);
    if (ref.kind === 'codebookNode') {
      const parsed = NodeDefinitionSchema.safeParse(document);
      if (!parsed.success) {
        return {
          ...refuseParse(NodeDefinitionSchema, document, parsed.error),
          sectionId: id,
        };
      }
      codebook.push({
        entity: 'node',
        type: ref.typeId,
        definition: parsed.data,
      });
    } else if (ref.kind === 'codebookEdge') {
      const parsed = EdgeDefinitionSchema.safeParse(document);
      if (!parsed.success) {
        return {
          ...refuseParse(EdgeDefinitionSchema, document, parsed.error),
          sectionId: id,
        };
      }
      codebook.push({
        entity: 'edge',
        type: ref.typeId,
        definition: parsed.data,
      });
    } else if (ref.kind === 'codebookEgo') {
      const parsed = EgoDefinitionSchema.safeParse(document);
      if (!parsed.success) {
        return {
          ...refuseParse(EgoDefinitionSchema, document, parsed.error),
          sectionId: id,
        };
      }
      codebook.push({ entity: 'ego', definition: parsed.data });
    } else if (ref.kind === 'codebookInterview') {
      const parsed = InterviewDefinitionSchema.safeParse(document);
      if (!parsed.success) {
        return {
          ...refuseParse(InterviewDefinitionSchema, document, parsed.error),
          sectionId: id,
        };
      }
      codebook.push({ entity: 'interview', definition: parsed.data });
    } else if (ref.kind === 'codebookLayout') {
      const parsed = LayoutDefinitionSchema.safeParse(document);
      if (!parsed.success) {
        return {
          ...refuseParse(LayoutDefinitionSchema, document, parsed.error),
          sectionId: id,
        };
      }
      codebook.push({
        entity: 'layout',
        layoutId: ref.layoutId,
        definition: parsed.data,
      });
    } else {
      return {
        ...refuse('not a codebook section'),
        sectionId: id,
      };
    }
    // The document parsed, so what is left to refuse is the section's own
    // identity: a type or layout id the client chose that is not a UUID.
    const issues = sectionShapeIssues(id, document);
    if (issues.length > 0) {
      return { status: 'refused', sectionId: id, issues };
    }
  }
  return { status: 'written', codebook };
}

function submitStage(
  store: ArchitectStore,
  stageId: string,
  document: SectionDoc,
  interfaceText: StageInterfaceText | undefined,
  codebook: readonly CommittedCodebookSection[] | undefined,
): SectionWrite {
  const parsed = stageSchema.safeParse(document);
  if (!parsed.success) return refuseParse(stageSchema, document, parsed.error);
  // A protocol always ends at its finish stages, which sit together at the
  // end, so a stage is never rewritten into one or out of one: either would
  // leave a stage no participant could reach, or none to end at. The reducer
  // would write either, and the protocol would then fail validation, so it is
  // refused here.
  const current = getProtocol(store.getState())?.stages.find(
    ({ id }) => id === stageId,
  );
  if (
    current !== undefined &&
    isFinishSessionStage(current) !== isFinishSessionStage(parsed.data)
  ) {
    return refuse(
      'A stage cannot be changed into the finish stage, or the finish stage into another kind of stage.',
      ['type'],
    );
  }
  store.dispatch(
    commitStage({
      stageId,
      stage: parsed.data,
      ...(interfaceText === undefined ? {} : { interfaceText }),
      ...(codebook === undefined ? {} : { codebook }),
    }),
  );
  return { status: 'written' };
}

function submitSettings(
  store: ArchitectStore,
  document: SectionDoc,
): SectionWrite {
  const parsed = SettingsSectionSchema.safeParse(document);
  if (!parsed.success)
    return refuseParse(SettingsSectionSchema, document, parsed.error);
  // The optional ones are named even when the document omits them: the
  // section is written whole, so a key the researcher cleared has to reach the
  // merging reducer as `undefined` rather than simply be absent.
  const settings: Partial<CurrentProtocol> = {
    name: parsed.data.name,
    schemaVersion: parsed.data.schemaVersion,
    description: parsed.data.description,
    localization: parsed.data.localization,
    experiments: parsed.data.experiments,
    interfaceText: parsed.data.interfaceText,
    lastModified: parsed.data.lastModified,
  };
  store.dispatch(protocolActionCreators.updateProtocol(settings));
  return { status: 'written' };
}

function submitStageOrder(
  store: ArchitectStore,
  document: SectionDoc,
): SectionWrite {
  const parsed = StageOrderSectionSchema.safeParse(document);
  if (!parsed.success)
    return refuseParse(StageOrderSectionSchema, document, parsed.error);
  const current = (getProtocol(store.getState())?.stages ?? []).map(
    (stage) => stage.id,
  );
  const move = singleRelocation(current, parsed.data.stages);
  if (move === undefined) {
    return refuse(
      'Architect reorders the stage index one stage at a time, and this order is not one move from the committed one',
      ['stages'],
    );
  }
  store.dispatch(stageActionCreators.moveStage(move.oldIndex, move.newIndex));
  // `moveStage` drops a reorder that would put a stage before the stage its
  // skip logic jumps to, and says nothing. Read the order back, so the refusal
  // reaches the caller rather than passing as a write that did nothing.
  const written = (getProtocol(store.getState())?.stages ?? []).map(
    (stage) => stage.id,
  );
  if (!written.every((id, index) => id === parsed.data.stages[index])) {
    return refuse(
      'this order would put a stage before the stage its skip logic jumps to',
      ['stages'],
    );
  }
  return { status: 'written' };
}

function submitAssets(
  store: ArchitectStore,
  document: SectionDoc,
): SectionWrite {
  const current = getAssetManifest(store.getState());
  for (const [id, entry] of Object.entries(document)) {
    const committed = current[id];
    if (committed === undefined) {
      return refuse(
        'Architect imports a resource through the resource procedures, which write its bytes; a manifest entry cannot be added on its own',
        [id],
      );
    }
    if (canonicalize(entry) !== canonicalize(committed)) {
      return refuse(
        'Architect has no writer that edits a committed manifest entry in place',
        [id],
      );
    }
  }
  for (const id of Object.keys(current)) {
    if (document[id] === undefined) store.dispatch(deleteAsset(id));
  }
  return { status: 'written' };
}

/** The newest point in the undo history, which changes when a write records one. */
export const newestUndoStep = (store: ArchitectStore): string | undefined =>
  store.getState().activeProtocol.timeline.at(-1)?.id;

/**
 * Deletes each retired resource that nothing in the protocol names now that
 * the submit is written, through the action the Resource Library deletes with.
 * A resource another edit has staged is in the manifest without being named
 * yet, and is that edit's to keep or discard.
 *
 * The deletions join the undo step that the submit recorded after
 * `stepBefore`, so one Undo restores the edit and its resources together. A
 * submit that changed nothing else leaves the first deletion to record the
 * step, and the rest join it.
 */
export function retireAssets(
  store: ArchitectStore,
  retire: readonly string[],
  isStaged: (id: string) => boolean,
  stepBefore: string | undefined,
): void {
  for (const id of retirableAssets(getProtocol(store.getState()), retire)) {
    if (isStaged(id)) continue;
    const deletion = deleteAsset(id);
    store.dispatch(
      newestUndoStep(store) === stepBefore
        ? deletion
        : { ...deletion, meta: { skipTimeline: true } },
    );
  }
}

/**
 * Dispatches the reducer path that writes one section whole, with the shared
 * words a stage brings in (`stageInterfaceText`) in the same dispatch.
 */
export function submitSection(
  store: ArchitectStore,
  ref: SectionRef,
  document: SectionDoc,
  interfaceText?: StageInterfaceText,
  codebook?: readonly CommittedCodebookSection[],
): SectionWrite | Promise<SectionWrite> {
  switch (ref.kind) {
    case 'stage':
      return submitStage(store, ref.stageId, document, interfaceText, codebook);
    case 'codebookNode': {
      const parsed = NodeDefinitionSchema.safeParse(document);
      if (!parsed.success)
        return refuseParse(NodeDefinitionSchema, document, parsed.error);
      return writeEntityDefinition(store, 'node', ref.typeId, parsed.data);
    }
    case 'codebookEdge': {
      const parsed = EdgeDefinitionSchema.safeParse(document);
      if (!parsed.success)
        return refuseParse(EdgeDefinitionSchema, document, parsed.error);
      return writeEntityDefinition(store, 'edge', ref.typeId, parsed.data);
    }
    case 'codebookEgo': {
      const parsed = EgoDefinitionSchema.safeParse(document);
      if (!parsed.success)
        return refuseParse(EgoDefinitionSchema, document, parsed.error);
      return writeEntityDefinition(store, 'ego', EGO_TYPE, parsed.data);
    }
    case 'codebookInterview': {
      const parsed = InterviewDefinitionSchema.safeParse(document);
      if (!parsed.success)
        return refuseParse(InterviewDefinitionSchema, document, parsed.error);
      store.dispatch(setInterview({ definition: parsed.data }));
      return { status: 'written' };
    }
    case 'codebookLayout': {
      const parsed = LayoutDefinitionSchema.safeParse(document);
      if (!parsed.success)
        return refuseParse(LayoutDefinitionSchema, document, parsed.error);
      store.dispatch(
        setLayout({ layoutId: ref.layoutId, definition: parsed.data }),
      );
      return { status: 'written' };
    }
    case 'settings':
      return submitSettings(store, document);
    case 'stageOrder':
      return submitStageOrder(store, document);
    case 'assets':
      return submitAssets(store, document);
    default: {
      const unhandled: never = ref;
      throw new Error('Unhandled section kind', { cause: unhandled });
    }
  }
}

export type SectionDeletion =
  | Readonly<{ status: 'deleted' }>
  | Readonly<{ status: 'referenced'; remaining: SectionReference[] }>;

/**
 * Removes a stage and its place in the stage order in one dispatch.
 *
 * `deleteStage` is the action Architect already deletes a stage with, and the
 * stage order is derived from the stage list, so both changes are one write.
 * The action drops a deletion another stage depends on and says nothing, so
 * the dependants are read here first: the caller gets a refusal naming where
 * the stage is still named rather than a success that deleted nothing.
 *
 * They come from the schema's own stage-reference tags rather than from the
 * two dependencies the timeline happens to guard, so a stage type that gains a
 * pointer at another stage is covered the moment its schema is tagged.
 */
export async function deleteStageSection(
  store: ArchitectStore,
  stageId: string,
): Promise<SectionDeletion> {
  const protocol = getProtocol(store.getState());
  const remaining =
    protocol === null
      ? []
      : stageReferences(
          { protocol, stageIds: protocol.stages.map((stage) => stage.id) },
          stageId,
        );
  if (remaining.length > 0) return { status: 'referenced', remaining };
  // The interview has to end at a finish stage, so the last one stays. The
  // contract has no refusal of its own for that, and the stage order naming
  // the stage is the reference that is not taken out, so it is the one the
  // refusal names.
  const stages = protocol?.stages ?? [];
  if (isLastFinishStage(stages, stageId)) {
    return {
      status: 'referenced',
      remaining: [
        {
          sectionId: STAGE_ORDER_SECTION,
          path: ['stages', stages.findIndex(({ id }) => id === stageId)],
        },
      ],
    };
  }
  await store.dispatch(stageActionCreators.deleteStage(stageId)).unwrap();
  return { status: 'deleted' };
}

/**
 * Removes a layout from the codebook, refusing while anything names it.
 *
 * A Sociogram, a Network Composer or a Narrative preset that stores or shows
 * positions in the layout refuses it, and so does a filter rule naming it.
 * The in-memory host removes such a rule with the layout, but
 * Architect's `deleteLayout` action writes the codebook alone, so the rule is
 * named in the refusal for the researcher to remove.
 */
export function deleteLayoutSection(
  store: ArchitectStore,
  layoutId: string,
): SectionDeletion {
  const protocol = getProtocol(store.getState());
  if (protocol !== null) {
    const { stages, rules } = layoutReferences(
      { protocol, stageIds: protocol.stages.map((stage) => stage.id) },
      layoutId,
    );
    const remaining = [...stages, ...rules];
    if (remaining.length > 0) return { status: 'referenced', remaining };
  }
  store.dispatch(deleteLayout({ layoutId }));
  return { status: 'deleted' };
}

/**
 * Creates a section and registers its pointer in the same dispatch.
 *
 * A created stage rides `commitStage` with a null `stageId`, which
 * is what Architect already uses for exactly this: the stages reducer splices
 * it in at `index`, so the stage and its place in the order land together.
 */
export async function createSection(
  store: ArchitectStore,
  kind: CreatableSectionKind,
  document: SectionDoc,
  position: number | undefined,
  interfaceText?: StageInterfaceText,
  codebook?: readonly CommittedCodebookSection[],
): Promise<SectionCreation> {
  if (kind === 'stage') {
    const stageId = createProtocolObjectId();
    const target = sectionId({ kind, stageId });
    const stage = { ...document, id: stageId };
    const parsed = stageSchema.safeParse(stage);
    if (!parsed.success)
      return {
        ...refuseParse(stageSchema, stage, parsed.error),
        sectionId: target,
      };
    store.dispatch(
      commitStage({
        stageId: null,
        stage: parsed.data,
        ...(position === undefined ? {} : { index: position }),
        ...(interfaceText === undefined ? {} : { interfaceText }),
        ...(codebook === undefined ? {} : { codebook }),
      }),
    );
    return { status: 'created', sectionId: target };
  }

  // The sections of the participant and of the interview are singletons that
  // can be created: a protocol whose participant has no attributes yet, or
  // whose interview has no dynamic attributes, has no such section, and adding
  // the first one is what creates it.
  if (kind === 'codebookInterview') {
    const target = sectionId({ kind });
    if (getProtocol(store.getState())?.codebook.interview !== undefined) {
      return { status: 'exists', sectionId: target };
    }
    const parsed = InterviewDefinitionSchema.safeParse(document);
    if (!parsed.success)
      return {
        ...refuseParse(InterviewDefinitionSchema, document, parsed.error),
        sectionId: target,
      };
    store.dispatch(setInterview({ definition: parsed.data }));
    return { status: 'created', sectionId: target };
  }
  if (kind === 'codebookEgo') {
    const target = sectionId({ kind });
    if (getProtocol(store.getState())?.codebook.ego !== undefined) {
      return { status: 'exists', sectionId: target };
    }
    const parsed = EgoDefinitionSchema.safeParse(document);
    if (!parsed.success)
      return {
        ...refuseParse(EgoDefinitionSchema, document, parsed.error),
        sectionId: target,
      };
    await writeEntityDefinition(store, 'ego', EGO_TYPE, parsed.data);
    return { status: 'created', sectionId: target };
  }

  // A layout's id is a variable id: layouts and attributes share one
  // namespace, since a node keeps its position in a layout under that id.
  if (kind === 'codebookLayout') {
    const layoutId = createVariableId();
    const target = sectionId({ kind, layoutId });
    const parsed = LayoutDefinitionSchema.safeParse(document);
    if (!parsed.success)
      return {
        ...refuseParse(LayoutDefinitionSchema, document, parsed.error),
        sectionId: target,
      };
    store.dispatch(setLayout({ layoutId, definition: parsed.data }));
    return { status: 'created', sectionId: target };
  }

  // The codebook thunks mint the type id themselves, so a refusal is named
  // with one this call would have taken — as the in-memory host's is.
  const target = sectionId({ kind, typeId: createEntityTypeId() });
  if (kind === 'codebookNode') {
    const parsed = NodeDefinitionSchema.safeParse(document);
    if (!parsed.success)
      return {
        ...refuseParse(NodeDefinitionSchema, document, parsed.error),
        sectionId: target,
      };
    const created = await store
      .dispatch(createTypeAsync({ entity: 'node', configuration: parsed.data }))
      .unwrap();
    return {
      status: 'created',
      sectionId: sectionId({ kind, typeId: created.type }),
    };
  }

  const parsed = EdgeDefinitionSchema.safeParse(document);
  if (!parsed.success)
    return {
      ...refuseParse(EdgeDefinitionSchema, document, parsed.error),
      sectionId: target,
    };
  const created = await store.dispatch(createEdgeAsync(parsed.data)).unwrap();
  return {
    status: 'created',
    sectionId: sectionId({ kind, typeId: created.type }),
  };
}
