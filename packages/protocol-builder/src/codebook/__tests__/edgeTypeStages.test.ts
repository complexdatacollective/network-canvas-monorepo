import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  collectEntityTypeUses,
  dynamicValueNameFor,
  type Stage,
  stageSchema,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  heldByDraft,
  stagesLeftWithoutWork,
  stagesLeftWithUnworkableOneToManyTypes,
  stagesUsingEdgeType,
  stagesWithDraft,
} from '../edgeTypeStages.ts';

const EDGE = testTypeId('edge');
const PERSON = testTypeId('person');
const UNDER_EDIT = testId('stage/under-edit');
const OTHER = testId('stage/other');

const census = (id: string, prompt: SectionDoc = {}): SectionDoc => ({
  id,
  type: 'OneToManyDyadCensus',
  label: id,
  prompts: [
    {
      id: testId(`${id}/prompt`),
      text: { 'en-US': 'Who does this person know?' },
      createEdge: EDGE,
      focalTypes: [PERSON],
      listedTypes: [PERSON],
      ...prompt,
    },
  ],
});

const asStage = (document: SectionDoc): Stage => stageSchema.parse(document);

const OTHER_STAGE = asStage(census(OTHER));
const SAVED = [OTHER_STAGE, asStage(census(UNDER_EDIT))];

describe('the stages an edge type edit inside a stage edit is judged against', () => {
  it('judges the stage under edit by its draft', () => {
    const draft = census(UNDER_EDIT, { focalRole: 'target' });
    expect(stagesWithDraft(SAVED, UNDER_EDIT, draft)).toEqual([
      OTHER_STAGE,
      asStage(draft),
    ]);
  });

  it('keeps the stored copy while the draft is not a valid stage yet', () => {
    const draft = { ...census(UNDER_EDIT), label: { 'en-US': '' } };
    expect(stageSchema.safeParse(draft).success).toBe(false);
    expect(stagesWithDraft(SAVED, UNDER_EDIT, draft)).toEqual(SAVED);
  });

  it('adds a new stage once its draft is a valid stage', () => {
    const draft = census(UNDER_EDIT);
    expect(stagesWithDraft([OTHER_STAGE], UNDER_EDIT, draft)).toEqual([
      OTHER_STAGE,
      asStage(draft),
    ]);
    expect(
      stagesWithDraft([OTHER_STAGE], UNDER_EDIT, { ...draft, prompts: [] }),
    ).toEqual([OTHER_STAGE]);
  });
});

const PLACE = testTypeId('place');
const GROUP = testTypeId('group');
const nodeType = (name: string): NonNullable<Codebook['node']>[string] =>
  nodeTypeFixture({ name, icon: 'add-a-person' });
const codebook: Codebook = {
  node: {
    [PERSON]: nodeType('Person'),
    [PLACE]: nodeType('Place'),
    [GROUP]: nodeType('Group'),
  },
  edge: { [EDGE]: { name: 'edge', color: 'edge-color-seq-1' } },
};

describe('the stages that a change of direction changes', () => {
  it('leaves out a stage that only counts edges of the type', () => {
    const EDGES = testId('edges');
    const counter = asStage({
      id: UNDER_EDIT,
      type: 'Sociogram',
      label: 'Map',
      subject: { entity: 'node', types: [PERSON] },
      layout: testVariableId('layout'),
      background: { concentricCircles: 4 },
      functions: {
        [EDGES]: { function: 'numberOfEdges', about: 'node', edgeType: EDGE },
      },
      filter: {
        rules: [
          {
            type: 'function',
            id: testId('rule'),
            options: { function: EDGES, operator: 'MOST' },
          },
        ],
      },
      prompts: [{ id: testId('prompt'), text: { 'en-US': 'Place them' } }],
    });
    const stages = [counter, OTHER_STAGE];
    // The stage names the type all the same, so the type cannot be deleted.
    expect(
      collectEntityTypeUses({ codebook, stages }).some(
        ({ typeId, path }) => typeId === EDGE && path[1] === 0,
      ),
    ).toBe(true);
    expect(
      stagesUsingEdgeType(stages, codebook, EDGE, ({ id }) => id).map(
        ({ id }) => id,
      ),
    ).toEqual([OTHER]);
  });

  it('leaves out a stage that only reads the edge type’s attribute through a function', () => {
    const DURATION = testVariableId('duration');
    const SUM = testId('sum');
    const reader = asStage({
      id: UNDER_EDIT,
      type: 'Sociogram',
      label: 'Map',
      subject: { entity: 'node', types: [PERSON] },
      layout: testVariableId('layout'),
      background: { concentricCircles: 4 },
      functions: {
        [SUM]: {
          function: 'add',
          values: [
            {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'edge',
                variableId: DURATION,
              }),
            },
            { number: 1 },
          ],
        },
      },
      filter: {
        rules: [
          {
            type: 'function',
            id: testId('rule'),
            options: { function: SUM, operator: 'GREATER_THAN', value: 3 },
          },
        ],
      },
      prompts: [{ id: testId('prompt'), text: { 'en-US': 'Place them' } }],
    });
    const stages = [reader, OTHER_STAGE];
    const withDuration: Codebook = {
      ...codebook,
      edge: {
        [EDGE]: {
          name: 'edge',
          color: 'edge-color-seq-1',
          variables: { [DURATION]: { name: 'duration', type: 'number' } },
        },
      },
    };
    // The stage uses the type all the same, so the type cannot be deleted.
    expect(
      collectEntityTypeUses({ codebook: withDuration, stages }).some(
        ({ typeId, path }) => typeId === EDGE && path[1] === 0,
      ),
    ).toBe(true);

    expect(
      stagesUsingEdgeType(stages, withDuration, EDGE, ({ id }) => id).map(
        ({ id }) => id,
      ),
    ).toEqual([OTHER]);
  });
});

describe('the stages that an edge type change leaves without work', () => {
  const dyadCensus = (id: string, nodeTypes: string[]) =>
    asStage({
      id,
      type: 'DyadCensus',
      label: id,
      prompts: [
        {
          id: testId(`${id}/prompt`),
          text: { 'en-US': 'Do these people know each other?' },
          createEdge: EDGE,
          nodeTypes,
        },
      ],
    });

  it('judges each census prompt by its own node types', () => {
    const people = dyadCensus(UNDER_EDIT, [PERSON]);
    const places = dyadCensus(OTHER, [PLACE]);
    expect(
      stagesLeftWithoutWork(
        [people, places],
        codebook,
        EDGE,
        {
          stored: {},
          document: {
            endpointRules: [{ sourceType: PLACE, targetType: PLACE }],
          },
        },
        ({ id }) => id,
      ),
    ).toEqual([UNDER_EDIT]);
  });
});

describe('what a stage draft of any shape binds an edge type to', () => {
  it('reads the focal roles of a One-to-Many census that is not a valid stage yet', () => {
    const draft = {
      ...census(UNDER_EDIT, { focalRole: 'source' }),
      label: { 'en-US': '' },
    };
    expect(heldByDraft(draft, EDGE)).toEqual({
      pedigree: false,
      focalRoles: true,
    });
    expect(heldByDraft(census(UNDER_EDIT), EDGE).focalRoles).toBe(false);
  });

  it('reads the relationship type of a Family Pedigree', () => {
    const draft = {
      id: UNDER_EDIT,
      type: 'FamilyPedigree',
      edgeConfiguration: { type: EDGE },
    };
    expect(heldByDraft(draft, EDGE)).toEqual({
      pedigree: true,
      focalRoles: false,
    });
    expect(heldByDraft(draft, testTypeId('another')).pedigree).toBe(false);
  });
});

describe('the stages that an edge type change leaves with an unworkable focal or listed node type', () => {
  // Groups know nobody, so the first prompt is already broken: its groups
  // have no listed node type. The second prompt works while people may know
  // places.
  const stage = asStage({
    ...census(UNDER_EDIT),
    prompts: [
      {
        id: testId('groups-prompt'),
        text: { 'en-US': 'Who does this group or person know?' },
        createEdge: EDGE,
        focalTypes: [GROUP, PERSON],
        listedTypes: [PERSON],
      },
      {
        id: testId('people-and-places-prompt'),
        text: { 'en-US': 'Who and where does this person know?' },
        createEdge: EDGE,
        focalTypes: [PERSON],
        listedTypes: [PERSON, PLACE],
      },
    ],
  });
  const peopleKnowPeople = { sourceType: PERSON, targetType: PERSON };
  const peopleKnowPlaces = { sourceType: PERSON, targetType: PLACE };
  const leftUnworkable = (stored: SectionDoc, document: SectionDoc) =>
    stagesLeftWithUnworkableOneToManyTypes(
      [stage],
      codebook,
      EDGE,
      { stored, document },
      ({ id }) => id,
    );

  it('names a stage when the change breaks a prompt, though another prompt of the stage was already broken', () => {
    // Places are never listed once people may know only people.
    expect(
      leftUnworkable(
        { endpointRules: [peopleKnowPeople, peopleKnowPlaces] },
        { endpointRules: [peopleKnowPeople] },
      ),
    ).toEqual([UNDER_EDIT]);
  });

  it('does not name a stage whose broken prompt stays as broken as it was', () => {
    expect(
      leftUnworkable(
        { endpointRules: [peopleKnowPeople, peopleKnowPlaces] },
        { endpointRules: [peopleKnowPlaces, peopleKnowPeople] },
      ),
    ).toEqual([]);
  });

  it('leaves a prompt with no pair at all to the stages without work', () => {
    const document = {
      endpointRules: [{ sourceType: GROUP, targetType: GROUP }],
    };
    const stored = { endpointRules: [peopleKnowPeople, peopleKnowPlaces] };
    expect(leftUnworkable(stored, document)).toEqual([]);
    expect(
      stagesLeftWithoutWork(
        [stage],
        codebook,
        EDGE,
        { stored, document },
        ({ id }) => id,
      ),
    ).toEqual([UNDER_EDIT]);
  });
});
