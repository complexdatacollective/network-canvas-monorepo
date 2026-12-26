import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Codebook,
  createProtocolObjectId,
  type Stage,
  stageSchema,
  type StageType,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  getIllustrationSettings,
  type IllustrationColors,
} from '../illustrationSettings.ts';

type StageOf<Type extends StageType> = Extract<Stage, { type: Type }>;

const codebook: Pick<Codebook, 'node' | 'edge'> = {
  node: {
    person: nodeTypeFixture({ name: 'Person', color: 'node-color-seq-2' }),
    place: nodeTypeFixture({ name: 'Place', color: 'node-color-seq-3' }),
    pet: nodeTypeFixture({ name: 'Pet', color: 'node-color-seq-4' }),
  },
  edge: {
    knows: { name: 'Knows', color: 'edge-color-seq-5' },
    visits: {
      name: 'Visits',
      color: 'edge-color-seq-6',
      directed: true,
      endpointRules: [
        { sourceType: 'person', targetType: 'place' },
        { sourceType: 'pet', targetType: 'place' },
      ],
    },
    befriends: {
      name: 'Befriends',
      color: 'edge-color-seq-7',
      endpointRules: [{ sourceType: 'person', targetType: 'person' }],
    },
    uncoloured: { name: 'Uncoloured' },
  },
};

const PERSON = 'node-color-seq-2';
const PLACE = 'node-color-seq-3';
const PET = 'node-color-seq-4';
const KNOWS = 'edge-color-seq-5';
const VISITS = 'edge-color-seq-6';
const BEFRIENDS = 'edge-color-seq-7';

const wording = (en: string) => ({ en });
const attribute = asEntityAttributeReference('attribute');
const base = (label: string) => ({ id: createProtocolObjectId(), label });
const prompt = () => ({
  id: createProtocolObjectId(),
  text: wording('Who do you know?'),
});
const form = formOf([
  {
    id: createProtocolObjectId(),
    variable: attribute,
    prompt: wording('What are they called?'),
  },
]);
const nodes = (...types: string[]) => ({ entity: 'node' as const, types });

const familyPedigree: StageOf<'FamilyPedigree'> = {
  ...base('Family'),
  type: 'FamilyPedigree',
  subject: nodes('pet'),
  prompt: wording('Draw your family.'),
  nodeConfiguration: {
    nameAttribute: attribute,
    sexAssignedAtBirthAttribute: attribute,
    egoAttribute: attribute,
  },
  edgeConfiguration: {
    type: 'befriends',
    kindAttribute: attribute,
    gestationalCarrierAttribute: attribute,
    currentPartnerAttribute: attribute,
  },
};

/** The stage types whose illustration shows none of the stage's colours. */
type PlainStageType =
  | 'Anonymisation'
  | 'EgoForm'
  | 'FinishSession'
  | 'Information'
  | 'LanguageChooser';

type Case<Type extends StageType> = {
  stage: StageOf<Type>;
  colors: IllustrationColors;
};

const CASES: {
  [Type in Exclude<StageType, PlainStageType>]: Case<Type>;
} = {
  NameGenerator: {
    stage: {
      ...base('Names'),
      type: 'NameGenerator',
      subject: nodes('place'),
      form: { ...form, title: wording('Add a place') },
      prompts: [prompt()],
    },
    colors: { node: [PLACE], edge: [] },
  },
  NameGeneratorQuickAdd: {
    stage: {
      ...base('Quick names'),
      type: 'NameGeneratorQuickAdd',
      subject: nodes('place'),
      quickAdd: attribute,
      prompts: [prompt()],
    },
    colors: { node: [PLACE], edge: [] },
  },
  NameGeneratorRoster: {
    stage: {
      ...base('Roster'),
      type: 'NameGeneratorRoster',
      subject: nodes('place'),
      dataSource: 'roster',
      columnMapping: [{ column: 'name', variable: attribute }],
      prompts: [prompt()],
    },
    colors: { node: [PLACE], edge: [] },
  },
  AlterForm: {
    stage: {
      ...base('Form'),
      type: 'AlterForm',
      subject: nodes('pet'),
      form,
    },
    colors: { node: [PET], edge: [] },
  },
  AlterEdgeForm: {
    stage: {
      ...base('Edge form'),
      type: 'AlterEdgeForm',
      subject: { entity: 'edge', type: 'visits' },
      form,
    },
    colors: { node: [PERSON, PLACE], edge: [VISITS] },
  },
  Sociogram: {
    stage: {
      ...base('Sociogram'),
      type: 'Sociogram',
      subject: nodes('place', 'person'),
      layout: 'layout',
      background: { concentricCircles: 4 },
      prompts: [
        { ...prompt(), edges: { create: 'visits', display: ['knows'] } },
        { ...prompt(), edges: { display: ['visits', 'befriends'] } },
        prompt(),
      ],
    },
    colors: { node: [PLACE, PERSON], edge: [VISITS, KNOWS, BEFRIENDS] },
  },
  Narrative: {
    stage: {
      ...base('Narrative'),
      type: 'Narrative',
      subject: nodes('pet', 'place'),
      background: { concentricCircles: 4 },
      presets: [
        {
          id: createProtocolObjectId(),
          label: wording('First'),
          layout: 'layout',
          edges: {
            display: [
              {
                id: createProtocolObjectId(),
                type: 'befriends',
                label: wording('Friends'),
              },
            ],
          },
        },
        {
          id: createProtocolObjectId(),
          label: wording('Second'),
          layout: 'layout',
          edges: {
            display: ['befriends', 'knows'].map((type) => ({
              id: createProtocolObjectId(),
              type,
              label: wording('Links'),
            })),
          },
        },
      ],
    },
    colors: { node: [PET, PLACE], edge: [BEFRIENDS, KNOWS] },
  },
  NetworkComposer: {
    stage: {
      ...base('Composer'),
      type: 'NetworkComposer',
      layout: 'layout',
      background: { concentricCircles: 4 },
      nodes: ['pet', 'person'].map((type) => ({
        id: createProtocolObjectId(),
        subject: { entity: 'node', type },
        label: wording('Add'),
        quickAdd: attribute,
      })),
      edges: ['visits', 'knows'].map((type) => ({
        id: createProtocolObjectId(),
        subject: { entity: 'edge', type },
        label: wording('Connect'),
      })),
    },
    colors: { node: [PET, PERSON], edge: [VISITS, KNOWS] },
  },
  DyadCensus: {
    stage: {
      ...base('Dyads'),
      type: 'DyadCensus',
      prompts: [
        {
          ...prompt(),
          createEdge: 'visits',
          nodeTypes: ['place', 'person'],
        },
        { ...prompt(), createEdge: 'knows', nodeTypes: ['person', 'pet'] },
      ],
    },
    colors: { node: [PLACE, PERSON, PET], edge: [VISITS, KNOWS] },
  },
  TieStrengthCensus: {
    stage: {
      ...base('Ties'),
      type: 'TieStrengthCensus',
      prompts: [
        {
          ...prompt(),
          createEdge: 'knows',
          nodeTypes: ['pet', 'place'],
          edgeVariable: attribute,
          negativeLabel: wording('Not at all'),
        },
      ],
    },
    colors: { node: [PET, PLACE], edge: [KNOWS] },
  },
  OneToManyDyadCensus: {
    stage: {
      ...base('One to many'),
      type: 'OneToManyDyadCensus',
      prompts: [
        {
          ...prompt(),
          createEdge: 'visits',
          focalTypes: ['person'],
          listedTypes: ['place', 'person'],
        },
        {
          ...prompt(),
          createEdge: 'visits',
          focalTypes: ['pet'],
          listedTypes: ['place'],
        },
      ],
    },
    // The focal colour, then those of the listed types in the other slots.
    colors: {
      node: [PERSON, PLACE, PERSON, PLACE, PERSON, PLACE, PERSON, PLACE],
      edge: [],
    },
  },
  OrdinalBin: {
    stage: {
      ...base('Ordinal'),
      type: 'OrdinalBin',
      subject: nodes('person'),
      prompts: [
        { ...prompt(), variable: attribute, color: 'ord-color-seq-7' },
        { ...prompt(), variable: attribute, color: 'ord-color-seq-3' },
      ],
    },
    colors: { node: [PERSON], edge: [], ordinal: 'ord-color-seq-7' },
  },
  CategoricalBin: {
    stage: {
      ...base('Categorical'),
      type: 'CategoricalBin',
      subject: nodes('person'),
      prompts: [{ ...prompt(), variable: attribute }],
    },
    colors: { node: [PERSON], edge: [] },
  },
  Geospatial: {
    stage: {
      ...base('Map'),
      type: 'Geospatial',
      subject: nodes('place'),
      mapOptions: {
        tokenAssetId: 'token',
        style: 'mapbox://styles/mapbox/standard',
        center: [0, 0],
        initialZoom: 5,
        dataSourceAssetId: 'areas',
        color: 'cat-color-seq-9',
        targetFeatureProperty: 'name',
      },
      prompts: [{ ...prompt(), variable: attribute }],
    },
    colors: { node: [PLACE], edge: [], area: 'cat-color-seq-9' },
  },
  FamilyPedigree: {
    stage: familyPedigree,
    colors: { node: [PET], edge: [BEFRIENDS] },
  },
  NarrativePedigree: {
    stage: {
      ...base('Family narrative'),
      type: 'NarrativePedigree',
      sourceStageId: familyPedigree.id,
      showAtRiskStatuses: false,
      diseases: (['node-color-seq-8', 'node-color-seq-1'] as const).map(
        (color, index) => ({
          id: createProtocolObjectId(),
          label: wording(`Condition ${index}`),
          color,
          attribute: asEntityAttributeReference(`condition-${index}`),
          inheritancePattern: 'autosomalDominant',
        }),
      ),
    },
    colors: { node: [PET], edge: [BEFRIENDS], condition: 'node-color-seq-8' },
  },
};

const settingsOf = (stage: Readonly<Record<string, unknown>>) =>
  getIllustrationSettings(stage, {
    codebook,
    stages: [CASES.Sociogram.stage, familyPedigree, stage],
  });

const NO_COLORS: IllustrationColors = {
  node: [],
  edge: [],
  ordinal: undefined,
  condition: undefined,
  area: undefined,
};

describe('the colours of a stage', () => {
  it.each(Object.entries(CASES))('%s', (_type, { stage, colors }) => {
    expect(stageSchema.safeParse(stage).error).toBeUndefined();
    expect(settingsOf(stage).colors).toEqual({ ...NO_COLORS, ...colors });
  });
});

describe('the ends of the edge of an AlterEdgeForm', () => {
  const colorsFor = (type: string) =>
    settingsOf({
      ...CASES.AlterEdgeForm.stage,
      subject: { entity: 'edge', type },
    }).colors;

  it('both have a colour when they are nodes of one type', () => {
    expect(colorsFor('befriends')).toMatchObject({
      node: [PERSON, PERSON],
      edge: [BEFRIENDS],
    });
  });

  it('have none when the edge type can connect any nodes', () => {
    expect(colorsFor('knows')).toMatchObject({ node: [], edge: [KNOWS] });
  });
});

it('leaves out an edge type that has no colour', () => {
  const { colors } = settingsOf({
    ...CASES.Sociogram.stage,
    prompts: [{ edges: { create: 'uncoloured', display: ['knows'] } }],
  });

  expect(colors.edge).toEqual([KNOWS]);
});

describe('the background of a stage', () => {
  it.each([
    [{ image: 'map' }, { assetId: 'map' }],
    [{ concentricCircles: 3 }, 'circles'],
    [{ concentricCircles: 0 }, 'blank'],
    [undefined, 'circles'],
    [{}, 'circles'],
    [{ image: '' }, 'circles'],
  ])('%j is drawn as %j', (background, expected) => {
    expect(
      settingsOf({ ...CASES.Sociogram.stage, background }).background,
    ).toEqual(expected);
  });
});

describe('a stage that is still being edited', () => {
  const NOTHING_SET = { colors: NO_COLORS, background: 'circles' };
  const TYPES = stageSchema.options.map(({ shape }) => shape.type.value);

  it('has no colours before it has a type', () => {
    expect(settingsOf({})).toEqual(NOTHING_SET);
  });

  it.each(TYPES)('has no colours while it is only a %s', (type) => {
    expect(settingsOf({ type })).toEqual(NOTHING_SET);
  });

  const KEYS = [
    'subject',
    'prompts',
    'presets',
    'nodes',
    'edges',
    'edgeConfiguration',
    'diseases',
    'mapOptions',
    'background',
    'sourceStageId',
  ];
  const allKeys = (value: unknown) =>
    Object.fromEntries(KEYS.map((key) => [key, value]));

  it.each(
    TYPES.flatMap((type) =>
      [
        null,
        7,
        'person',
        [],
        [null, 7, 'person', []],
        [{ edges: null, subject: 'person', color: 'red' }],
        [{ edges: { create: 7, display: [null] }, nodeTypes: { a: 1 } }],
        { type: 7, types: [null, {}], color: 'red' },
      ].map((value) => [type, value] as const),
    ),
  )('has no colours as a %s whose settings are %j', (type, value) => {
    expect(settingsOf({ type, ...allKeys(value) })).toEqual(NOTHING_SET);
  });

  it.each(['deleted', 'constructor', '__proto__'])(
    'has no colours for the unknown type %j',
    (id) => {
      const stages = [
        { type: 'Sociogram', subject: { types: [id] } },
        { type: 'Sociogram', prompts: [{ edges: { create: id } }] },
        { type: 'AlterEdgeForm', subject: { entity: 'edge', type: id } },
        {
          type: 'OneToManyDyadCensus',
          prompts: [{ focalTypes: [id], listedTypes: [id] }],
        },
      ];
      for (const stage of stages) {
        expect(settingsOf(stage)).toEqual(NOTHING_SET);
      }
    },
  );

  it('has the colours of the listed types while no focal type is chosen', () => {
    const { colors } = settingsOf({
      type: 'OneToManyDyadCensus',
      prompts: [{ listedTypes: ['place', 'pet'] }],
    });

    expect(colors.node).toEqual([
      PLACE,
      PLACE,
      PET,
      PLACE,
      PET,
      PLACE,
      PET,
      PLACE,
    ]);
  });

  it('keeps the focal colour out of the listed people when they are of one other type', () => {
    const { colors } = settingsOf({
      type: 'OneToManyDyadCensus',
      prompts: [{ focalTypes: ['person'], listedTypes: ['place'] }],
    });

    expect(colors.node).toEqual([PERSON, ...Array(7).fill(PLACE)]);
  });

  it('has only its own colours when its source stage is missing', () => {
    const { stage } = CASES.NarrativePedigree;

    expect(
      getIllustrationSettings(stage, { codebook, stages: [stage] }).colors,
    ).toEqual({ ...NO_COLORS, condition: 'node-color-seq-8' });
  });

  it('has only its own colours when its source is not a FamilyPedigree', () => {
    const { colors } = settingsOf({
      ...CASES.NarrativePedigree.stage,
      sourceStageId: CASES.Sociogram.stage.id,
    });

    expect(colors).toEqual({ ...NO_COLORS, condition: 'node-color-seq-8' });
  });

  it('has no node or edge colours in an empty codebook', () => {
    for (const { stage } of Object.values(CASES)) {
      const { colors } = getIllustrationSettings(stage, {
        codebook: {},
        stages: [familyPedigree, stage],
      });
      expect(colors).toMatchObject({ node: [], edge: [] });
    }
  });
});
