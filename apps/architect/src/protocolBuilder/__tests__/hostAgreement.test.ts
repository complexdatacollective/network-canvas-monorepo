import { configureStore } from '@reduxjs/toolkit';
import { Redacted } from 'effect';
import { isEqual } from 'es-toolkit';
import { describe, expect, it, onTestFinished } from 'vitest';

import type { RpcAdapter } from '@codaco/effect-query/types';
import type { ProtocolBuilderRpcs } from '@codaco/protocol-builder-core/contract';
import type { SubmitInputSchema } from '@codaco/protocol-builder-core/contract/schemas';
import { normalizeAfterChange } from '@codaco/protocol-builder-core/operations/normalizeAfterChange';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  ASSETS_SECTION,
  protocolSections,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { createInMemoryHost } from '@codaco/protocol-builder/testing/host/createInMemoryHost';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  CurrentProtocolSchema,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { isRecord } from '@codaco/shared-consts';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

import { createArchitectClient } from '../client.ts';

/**
 * Architect and the in-memory host, which Fresco's rules are the same as,
 * decide every write with the planning of `@codaco/protocol-builder-core`.
 * Each operation here is made against both, from the same protocol, and has to
 * be answered alike and leave the same protocol.
 */
const PROTOCOL_ID = 'protocol-1';

const protocol = CurrentProtocolSchema.parse(allInterfaces);
const documents: Readonly<Record<string, SectionDoc>> = Object.fromEntries(
  protocolSections(protocol),
);
const documentOf = (id: ProtocolSectionId): SectionDoc => {
  const document = documents[id];
  if (document === undefined) throw new Error(`No section ${id}`);
  return document;
};

const stageSection = (stageId: string) => sectionId({ kind: 'stage', stageId });
const INFORMATION_ID = fixtureStageId('information-1');
const INFORMATION = stageSection(INFORMATION_ID);
const FINISH_ID = fixtureStageId('finish');
const FINISH = stageSection(FINISH_ID);
const fixtureStage = (name: Parameters<typeof fixtureStageId>[0]) =>
  stageSection(fixtureStageId(name));
const CATEGORICAL_BIN = fixtureStage('categorical-bin-1');
const FAMILY_PEDIGREE = fixtureStage('family-pedigree-1');
const ROSTER = fixtureStage('name-generator-roster-1');
const GEOSPATIAL_ID = fixtureStageId('geospatial-1');
const GEOSPATIAL = stageSection(GEOSPATIAL_ID);
const PERSON_TYPE = fixtureTypeId('node', 'person');
const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });
const NAME_ATTRIBUTE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'name',
);
const INTERVIEW = sectionId({ kind: 'codebookInterview' });
const LAYOUT = sectionId({
  kind: 'codebookLayout',
  layoutId: fixtureLayoutId('layout'),
});
const UNKNOWN = stageSection(testId('unknown'));
const ORDER = protocol.stages.map(({ id }) => id);
const [FIRST = '', SECOND = '', ...OTHERS] = ORDER;
const KNOWS = fixtureTypeId('edge', 'knows');
const DIRECTED = fixtureTypeId('edge', 'asks_for_advice');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const edgeSection = (typeId: string) =>
  sectionId({ kind: 'codebookEdge', typeId });

const personRule = (
  name: string,
  options: Readonly<Record<string, unknown>>,
): SectionDoc => ({ type: 'node', id: testId(name), options });

/** A stage that is skipped when one of `rules` is true. */
const skippedBy = (
  id: ProtocolSectionId,
  rules: readonly SectionDoc[],
  destination?: string,
): SectionDoc => ({
  ...documentOf(id),
  skipLogic: {
    action: 'SKIP',
    filter: { ...(rules.length > 1 ? { join: 'OR' } : {}), rules },
    ...(destination === undefined
      ? {}
      : { destination: { type: 'stage', stageId: destination } }),
  },
});

const skippingTo = (stageId: string): SectionDoc =>
  skippedBy(
    stageSection(FIRST),
    [personRule('exists', { operator: 'EXISTS' })],
    stageId,
  );

const variablesOf = (id: ProtocolSectionId): SectionDoc => {
  const { variables } = documentOf(id);
  return isRecord(variables) ? variables : {};
};

const promptsOf = (id: ProtocolSectionId): SectionDoc[] => {
  const { prompts } = documentOf(id);
  return Array.isArray(prompts) ? prompts.filter(isRecord) : [];
};

const withoutId = ({ id: _id, ...document }: SectionDoc): SectionDoc =>
  document;

type Call = RpcAdapter<ProtocolBuilderRpcs>['rpcCall'];

type Operation = (call: Call) => Promise<unknown>;

/** Every write is its own intent, as one from an editor is. */
let requests = 0;
const request = () => ({
  protocolId: PROTOCOL_ID,
  requestId: `request-${++requests}`,
});

type Carried = Partial<
  Pick<(typeof SubmitInputSchema)['Type'], 'codebook' | 'retire'>
>;

const submits =
  (
    id: ProtocolSectionId,
    document: SectionDoc,
    carried: Carried = {},
  ): Operation =>
  async (call) => {
    const section = { protocolId: PROTOCOL_ID, sectionId: id };
    const { revision } = await call('AcquireLock', section);
    const answer = await call('Submit', {
      ...request(),
      ...section,
      ...carried,
      document: Redacted.make(document),
      revision,
    });
    await call('ReleaseLock', section);
    return answer;
  };

type CreateKind =
  | 'stage'
  | 'codebookEdge'
  | 'codebookNode'
  | 'codebookEgo'
  | 'codebookInterview';

const creates =
  (kind: CreateKind, document: SectionDoc, position?: number): Operation =>
  (call) =>
    call('Create', {
      ...request(),
      kind,
      document: Redacted.make(document),
      ...(position === undefined ? {} : { position }),
    });

const deletes =
  (id: ProtocolSectionId): Operation =>
  (call) =>
    call('Delete', { protocolId: PROTOCOL_ID, sectionId: id });

const directs =
  (edgeTypeId: string, directed: boolean, properties?: SectionDoc): Operation =>
  (call) =>
    call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId,
      directed,
      ...(properties === undefined
        ? {}
        : { properties: Redacted.make(properties) }),
    });

const reorders = (stages: readonly string[]) =>
  submits(STAGE_ORDER_SECTION, { stages });

type Host = Readonly<{ call: Call; stored: () => CurrentProtocol }>;

function architectHost(): Host {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(protocol));
  const { adapter, runtime } = createArchitectClient(store, 'Another tab');
  onTestFinished(() => runtime.dispose());
  return {
    call: adapter.rpcCall,
    stored: () => {
      const present = getProtocol(store.getState());
      if (!present) throw new Error('No protocol is open');
      return present;
    },
  };
}

function inMemoryHost(): Host {
  const host = createInMemoryHost({
    protocolId: PROTOCOL_ID,
    sections: documents,
  });
  return {
    call: host.adapter.rpcCall,
    stored: () =>
      assembledCurrentProtocol(
        Object.fromEntries(
          host.store
            .sectionIds()
            .map((id) => [id, host.store.read(id).document] as const),
        ),
      ),
  };
}

/** `value` without the id that a host made up for what it created. */
const comparable = (value: unknown, createdId: string | undefined): unknown => {
  const json = JSON.stringify(value);
  return JSON.parse(
    createdId === undefined ? json : json.replaceAll(createdId, 'created'),
  );
};

type Answer = Readonly<{
  error?: string;
  sectionId?: string;
  detail: unknown;
}>;

/**
 * What an answer says that is the same in every host. Hosts count revisions in
 * their own way, name their own lock holders, and list the sections that a
 * write changed in their own order.
 */
const answerOf = (value: object, error?: string): Answer => {
  const about: unknown = Reflect.get(value, 'sectionId');
  const changed: unknown = Reflect.get(value, 'changedSections');
  const blocked: unknown = Reflect.get(value, 'blocked');
  return {
    ...(error === undefined ? {} : { error }),
    ...(typeof about === 'string' ? { sectionId: about } : {}),
    detail: {
      issues: Reflect.get(value, 'issues'),
      remaining: Reflect.get(value, 'remaining'),
      changedSections: Array.isArray(changed)
        ? changed.map(String).toSorted()
        : undefined,
      blocked: Array.isArray(blocked)
        ? blocked.map((entry: object) => Reflect.get(entry, 'sectionId'))
        : undefined,
    },
  };
};

const answerTo = async (operation: Operation, call: Call): Promise<Answer> => {
  try {
    const success = await operation(call);
    if (typeof success !== 'object' || success === null) {
      throw new TypeError('The host answered nothing');
    }
    return answerOf(success);
  } catch (error) {
    const tag: unknown =
      error instanceof Error ? Reflect.get(error, '_tag') : undefined;
    if (!(error instanceof Error) || typeof tag !== 'string') throw error;
    return answerOf(error, tag);
  }
};

type Case = Readonly<{
  /** The tag of the error that both hosts answer with, or none for a success. */
  error?: string;
  /** Whether a write that succeeds leaves the protocol as it was. */
  unchanged?: true;
  /** Changes that the protocol has before the write, made in the same host. */
  before?: readonly Operation[];
  /** The sections that other editors of the same session have open. */
  held?: readonly ProtocolSectionId[];
  write: Operation;
}>;

async function outcomeOf(
  { call, stored }: Host,
  { before = [], write, held = [] }: Case,
) {
  for (const operation of before) await operation(call);
  for (const id of held) {
    await call('AcquireLock', { protocolId: PROTOCOL_ID, sectionId: id });
  }
  const opened = stored();
  const answer = await answerTo(write, call);
  const createdId = answer.sectionId?.split(':').at(-1);
  const protocolAfter = normalizeAfterChange(opened, stored());
  // Assembling a protocol leaves out a section that is stored empty.
  const { sectionIds } = await call('ListSections', {
    protocolId: PROTOCOL_ID,
  });
  return {
    error: answer.error,
    changed: !isEqual(
      protocolSections(opened),
      protocolSections(protocolAfter),
    ),
    answer: comparable(answer, createdId),
    protocol: comparable(protocolAfter, createdId),
    sectionIds: sectionIds
      .map((id) => comparable(id, createdId))
      .map(String)
      .toSorted(),
  };
}

const information = documentOf(INFORMATION);
const finish = documentOf(FINISH);
const manifest = documentOf(ASSETS_SECTION);
const GEO_DATA = 'geo_data';
const { [GEO_DATA]: _geoData, ...manifestWithoutGeoData } = manifest;
const newImage = { type: 'image', name: 'A', source: 'a.png' };
const newStage = withoutId(information);
const renamed = { ...information, label: 'Renamed' };

const SPARE_TYPE = testTypeId('spare');
const SPARE = sectionId({ kind: 'codebookNode', typeId: SPARE_TYPE });
const SPARE_ATTRIBUTE = testVariableId('spare');
const SPARE_LAYOUT_ID = testVariableId('spare layout');
const SPARE_LAYOUT = sectionId({
  kind: 'codebookLayout',
  layoutId: SPARE_LAYOUT_ID,
});

/**
 * Adds a node type, a layout and an attribute that no part of the protocol
 * names to it.
 */
const addsSpares = submits(INFORMATION, information, {
  codebook: [
    {
      sectionId: SPARE,
      document: Redacted.make({
        ...nodeTypeFixture({ name: 'Spare' }),
        variables: { [SPARE_ATTRIBUTE]: { name: 'spare', type: 'text' } },
      }),
    },
    {
      sectionId: SPARE_LAYOUT,
      document: Redacted.make({ name: 'Spare layout' }),
    },
  ],
});

/** Makes the Information stage name `options` in one of the rules it has. */
const namesInRule = (options: Readonly<Record<string, unknown>>) =>
  submits(
    INFORMATION,
    skippedBy(INFORMATION, [
      personRule('kept', { type: PERSON_TYPE, operator: 'EXISTS' }),
      personRule('removed', { operator: 'EXISTS', ...options }),
    ]),
  );

const SPARE_IN_RULE = {
  type: [addsSpares, namesInRule({ type: SPARE_TYPE })],
  attribute: [
    addsSpares,
    namesInRule({ type: SPARE_TYPE, attribute: SPARE_ATTRIBUTE }),
  ],
  layout: [
    addsSpares,
    namesInRule({ type: PERSON_TYPE, attribute: SPARE_LAYOUT_ID }),
  ],
};

/** Sorts the nodes of the Categorical Bin by an attribute that it adds. */
const spareInSortRule = [
  submits(PERSON, {
    ...documentOf(PERSON),
    variables: {
      ...variablesOf(PERSON),
      [SPARE_ATTRIBUTE]: { name: 'spare', type: 'text' },
    },
  }),
  submits(CATEGORICAL_BIN, {
    ...documentOf(CATEGORICAL_BIN),
    prompts: promptsOf(CATEGORICAL_BIN).map((prompt, index) =>
      index === 0
        ? {
            ...prompt,
            bucketSortOrder: [
              {
                id: testId('sorted by spare'),
                property: SPARE_ATTRIBUTE,
                direction: 'asc',
              },
            ],
          }
        : prompt,
    ),
  }),
];

const deletesType =
  (typeId: string, entity: 'node' | 'edge' = 'node'): Operation =>
  (call) =>
    call('RefactorDeleteEntityType', {
      protocolId: PROTOCOL_ID,
      entity,
      typeId,
    });

const deletesAttribute =
  (type: string, variableId: string): Operation =>
  (call) =>
    call('RefactorDeleteVariable', {
      protocolId: PROTOCOL_ID,
      subject: { entity: 'node', type },
      variableId,
    });

const CASES: Readonly<Record<string, Case>> = {
  'submits a stage': { write: submits(INFORMATION, renamed) },
  'submits a stage that has no changes': {
    unchanged: true,
    write: submits(INFORMATION, information),
  },
  'submits a stage with parts that are empty': {
    write: submits(ROSTER, {
      ...documentOf(ROSTER),
      skipLogic: undefined,
      cardOptions: {},
    }),
  },
  'submits a stage that is not valid': {
    error: 'InvalidShape',
    write: submits(INFORMATION, { ...information, label: 42 }),
  },
  'changes a stage into the finish stage': {
    error: 'InvalidShape',
    write: submits(INFORMATION, { ...finish, id: INFORMATION_ID }),
  },
  'changes the finish stage into another kind of stage': {
    error: 'InvalidShape',
    write: submits(FINISH, { ...information, id: FINISH_ID }),
  },
  'submits a stage with a new edge type that has no color': {
    write: submits(INFORMATION, information, {
      codebook: [
        {
          sectionId: edgeSection(testTypeId('carried')),
          document: Redacted.make({ name: 'Carried', variables: {} }),
        },
      ],
    }),
  },
  'submits a stage with a codebook section that nobody holds': {
    error: 'InvalidShape',
    write: submits(INFORMATION, renamed, {
      codebook: [
        { sectionId: PERSON, document: Redacted.make(documentOf(PERSON)) },
      ],
    }),
  },
  'submits a stage and retires a resource that it no longer uses': {
    write: submits(
      GEOSPATIAL,
      { ...information, id: GEOSPATIAL_ID },
      { retire: [GEO_DATA] },
    ),
  },
  'submits a stage and retires a resource that another stage uses': {
    write: submits(INFORMATION, renamed, { retire: [GEO_DATA] }),
  },
  'deletes a stage': { write: deletes(INFORMATION) },
  'deletes the last Anonymisation stage': {
    write: deletes(fixtureStage('anonymisation-1')),
  },
  'deletes a stage that does not exist': {
    error: 'SectionNotFound',
    write: deletes(UNKNOWN),
  },
  'deletes the last finish stage': {
    error: 'ReferencesRemain',
    write: deletes(FINISH),
  },
  'deletes a stage that skip logic leads to': {
    error: 'ReferencesRemain',
    before: [submits(stageSection(FIRST), skippingTo(INFORMATION_ID))],
    write: deletes(INFORMATION),
  },
  'deletes the pedigree of a Narrative Pedigree': {
    error: 'ReferencesRemain',
    write: deletes(FAMILY_PEDIGREE),
  },
  'reorders the stages': { write: reorders([SECOND, FIRST, ...OTHERS]) },
  'puts a stage before one that skips to it': {
    error: 'InvalidShape',
    before: [submits(stageSection(FIRST), skippingTo(SECOND))],
    write: reorders([SECOND, FIRST, ...OTHERS]),
  },
  'puts a stage after the finish stage': {
    error: 'InvalidShape',
    write: reorders([SECOND, ...OTHERS, FIRST]),
  },
  'leaves a stage out of the order': {
    error: 'InvalidShape',
    write: reorders(ORDER.slice(1)),
  },
  'orders a stage that does not exist': {
    error: 'InvalidShape',
    write: reorders([testId('unknown'), ...ORDER.slice(1)]),
  },
  'adds a resource to the manifest': {
    error: 'InvalidShape',
    write: submits(ASSETS_SECTION, { ...manifest, added: newImage }),
  },
  'changes a resource in the manifest': {
    error: 'InvalidShape',
    write: submits(ASSETS_SECTION, { ...manifest, [GEO_DATA]: newImage }),
  },
  'removes a resource from the manifest': {
    write: submits(ASSETS_SECTION, manifestWithoutGeoData),
  },
  'creates a stage at a position': { write: creates('stage', newStage, 2) },
  'creates a stage after the finish stage': {
    write: creates('stage', newStage, ORDER.length),
  },
  'creates a finish stage at the start': {
    write: creates('stage', withoutId(finish), 0),
  },
  'creates a stage that is not valid': {
    error: 'InvalidShape',
    write: creates('stage', { ...newStage, label: 42 }),
  },
  'creates an edge type that has no color': {
    write: creates('codebookEdge', { name: 'Created', variables: {} }),
  },
  'creates the ego section that exists': {
    error: 'SectionExists',
    write: creates('codebookEgo', { variables: {} }),
  },
  'creates an empty section of the interview': {
    error: 'InvalidShape',
    write: creates('codebookInterview', {}),
  },
  'submits a stage with a new section of the interview that is empty': {
    write: submits(INFORMATION, renamed, {
      codebook: [{ sectionId: INTERVIEW, document: Redacted.make({}) }],
    }),
  },
  'makes an edge type undirected': { write: directs(DIRECTED, false) },
  'makes an edge type directed': { write: directs(KNOWS, true) },
  'makes an edge type directed and renames it': {
    write: directs(KNOWS, true, {
      ...documentOf(edgeSection(KNOWS)),
      name: 'renamed',
    }),
  },
  'makes the edge type of a pedigree directed': {
    error: 'ReferencesRemain',
    write: directs(FAMILY_EDGE, true),
  },
  'makes an edge type directed that does not exist': {
    error: 'SectionNotFound',
    write: directs(testTypeId('unknown'), true),
  },
  'deletes a layout that a filter rule names': {
    before: SPARE_IN_RULE.layout,
    write: deletes(SPARE_LAYOUT),
  },
  'deletes a layout that the only rule of a filter names': {
    error: 'ReferencesRemain',
    before: [
      addsSpares,
      submits(
        INFORMATION,
        skippedBy(INFORMATION, [
          personRule('only', {
            type: PERSON_TYPE,
            attribute: SPARE_LAYOUT_ID,
            operator: 'EXISTS',
          }),
        ]),
      ),
    ],
    write: deletes(SPARE_LAYOUT),
  },
  'deletes a layout that a stage shows': {
    error: 'ReferencesRemain',
    write: deletes(LAYOUT),
  },
  'deletes an attribute that a filter rule names': {
    before: SPARE_IN_RULE.attribute,
    write: deletesAttribute(SPARE_TYPE, SPARE_ATTRIBUTE),
  },
  'deletes an attribute that a sort rule names': {
    before: spareInSortRule,
    write: deletesAttribute(PERSON_TYPE, SPARE_ATTRIBUTE),
  },
  'deletes an attribute that is the only field of a form': {
    error: 'ReferencesRemain',
    write: deletesAttribute(PERSON_TYPE, NAME_ATTRIBUTE),
  },
  'deletes a node type that a filter rule names': {
    before: SPARE_IN_RULE.type,
    write: deletesType(SPARE_TYPE),
  },
  'deletes a node type that stages are about': {
    error: 'ReferencesRemain',
    write: deletesType(PERSON_TYPE),
  },
  'deletes a node type that does not exist': {
    error: 'SectionNotFound',
    write: deletesType(SPARE_TYPE),
  },
  'deletes an edge type that a pedigree draws': {
    error: 'ReferencesRemain',
    write: deletesType(FAMILY_EDGE, 'edge'),
  },
  'deletes a node type that the allowed connections of an edge type name': {
    error: 'ReferencesRemain',
    before: [
      addsSpares,
      submits(edgeSection(KNOWS), {
        ...documentOf(edgeSection(KNOWS)),
        endpointRules: [
          { sourceType: PERSON_TYPE, targetType: PERSON_TYPE },
          { sourceType: SPARE_TYPE, targetType: PERSON_TYPE },
        ],
      }),
    ],
    write: deletesType(SPARE_TYPE),
  },
  'deletes a layout while the stage with the rule is held': {
    error: 'SectionsLocked',
    before: SPARE_IN_RULE.layout,
    held: [INFORMATION],
    write: deletes(SPARE_LAYOUT),
  },
  'deletes an attribute while the stage with the rule is held': {
    error: 'SectionsLocked',
    before: SPARE_IN_RULE.attribute,
    held: [INFORMATION],
    write: deletesAttribute(SPARE_TYPE, SPARE_ATTRIBUTE),
  },
  'deletes a node type while the stage with the rule is held': {
    error: 'SectionsLocked',
    before: SPARE_IN_RULE.type,
    held: [INFORMATION],
    write: deletesType(SPARE_TYPE),
  },
  'deletes an attribute while the editor of its type is open': {
    before: [addsSpares],
    held: [SPARE],
    write: deletesAttribute(SPARE_TYPE, SPARE_ATTRIBUTE),
  },
  'makes an edge type directed while its own editor is open': {
    held: [edgeSection(KNOWS)],
    write: directs(KNOWS, true),
  },
  'makes an edge type undirected while a stage that changes is held': {
    error: 'SectionsLocked',
    held: [fixtureStage('one-to-many-dyad-census-1')],
    write: directs(DIRECTED, false),
  },
  'retires a resource while the manifest is held': {
    error: 'SectionsLocked',
    held: [ASSETS_SECTION],
    write: submits(INFORMATION, renamed, { retire: [GEO_DATA] }),
  },
  'deletes a stage while the order is held': {
    error: 'SectionsLocked',
    held: [STAGE_ORDER_SECTION],
    write: deletes(INFORMATION),
  },
  'deletes a stage that is held': {
    error: 'SectionsLocked',
    held: [INFORMATION],
    write: deletes(INFORMATION),
  },
  'creates a stage while the order is held': {
    error: 'SectionsLocked',
    held: [STAGE_ORDER_SECTION],
    write: creates('stage', newStage),
  },
  'submits a stage while other sections are held': {
    held: [SETTINGS_SECTION, PERSON, STAGE_ORDER_SECTION],
    write: submits(INFORMATION, renamed),
  },
};

describe('Architect and the in-memory host agree on a write that', () => {
  it.each(Object.entries(CASES))('%s', async (_name, testCase) => {
    const architect = await outcomeOf(architectHost(), testCase);
    const inMemory = await outcomeOf(inMemoryHost(), testCase);

    // Two hosts that are wrong in the same way also agree.
    expect(architect.error).toBe(testCase.error);
    expect(architect.changed).toBe(
      testCase.error === undefined && testCase.unchanged === undefined,
    );
    expect(architect.answer).toEqual(inMemory.answer);
    expect(architect.protocol).toEqual(inMemory.protocol);
    expect(architect.sectionIds).toEqual(inMemory.sectionIds);
  });
});
