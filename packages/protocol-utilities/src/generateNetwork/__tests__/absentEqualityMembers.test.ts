import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  CurrentProtocolSchema,
  dynamicValueNameFor,
  type LocalizedString,
  printContentDocument,
  type Stage,
  TRUE_CASE,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type VariableValue,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../constraints/error.ts';

// The interview's validators compare an answer with another variable only
// when that variable has an answer: `sameAs: A` passes whatever B is while A
// is unanswered (`getComparisonValue` in fresco-ui reads a variable that the
// form asks only from the form's mounted fields). So an answer that a stage
// does not give (hidden by a conditional section, not asked when a person is
// added) lends none of its rules to the answers drawn while it is absent: not
// its `unique`, not its bounds, not its options. Here A is unique and may only
// be 1, and B must be the same as A. While A is absent, B is free.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

const PERSON = testId('person');
const KNOWS = testId('knows');

const NAME = testId('name');
const NEVER = testId('never');
/** Unique, and may only be 1. */
const A = testId('a');
/** Must be the same as A. */
const B = testId('b');
/** From 1 to 2, and must be different from A. */
const C = testId('c');

/** Unique, from 1 to 2. */
const P = testId('p');
/** Must be the same as P. */
const Q = testId('q');
/** Must be the same as P, and may only be 1. No stage asks it. */
const R = testId('r');
/** Unique, with three levels. */
const LEVEL = testId('level');
/** Must be the same as Level. */
const LEVEL_TWIN = testId('level-twin');
/** Shows Level once it is true. */
const K = testId('k');
/** Unique: two people cannot both answer true. */
const ONLY_ONE = testId('only-one');
/** Must be the same as Only one; a prompt gives it. */
const GIVEN = testId('given');
/** Where the Sociogram places each person. */
const LAYOUT = testId('layout');
/** Must match a pattern of x's. */
const XS = testId('xs');
/** Must be the same as Xs. */
const XS_TWIN = testId('xs-twin');

/** Must be less than Q. */
const BELOW_Q = testId('below-q');
/** Unique, from 1 to 3, and must be the same as Twin of U. */
const U = testId('u');
/** From 1 to 3. */
const U_TWIN = testId('u-twin');
/** From 1 to 3, and at least Twin of U. */
const ABOVE_U_TWIN = testId('above-u-twin');
/** At least 5, and must be less than Ceiling. */
const FLOOR = testId('floor');
/** From 1 to 10. */
const CEILING = testId('ceiling');
/** Unique, from 1 to 2. */
const A2 = testId('a2');
/** May only be 1, and must be the same as A2. */
const B2 = testId('b2');

/** Must be less than Middle. */
const LOW = testId('low');
/** No rules of its own. */
const MIDDLE = testId('middle');
/** At most 5, and at least Middle. */
const CAP = testId('cap');
/** Unique, and must be the same as Twin of Slot. */
const SLOT = testId('slot');
/** Must be the same as Slot. */
const SLOT_TWIN = testId('slot-twin');
/** Unique. */
const TOP = testId('top');
/** At least 5. */
const FIVE_UP = testId('five-up');
/** Unique, at least 5, more than Five up, and at most Top. */
const BETWEEN = testId('between');

/** No rules of its own. */
const ANSWER = testId('answer');
/** Unique, and must be the same as Answer. */
const MATCHED = testId('matched');
/** Must match a pattern of y's, and must be the same as Xs. */
const YS_LIKE_XS = testId('ys-like-xs');
/** From 5 to 6. */
const NARROW = testId('narrow');
/** From 5 to 14, at most Narrow, and different from Narrow. */
const UNDER = testId('under');

/** Unique, may only be 1, and must be the same as Twin of Sole. */
const SOLE = testId('sole');
/** No rules of its own. */
const SOLE_TWIN = testId('sole-twin');

/** May only be 1. */
const ONE = testId('one');
/** Required, unique, may only be 1, and must be the same as One. */
const SOLE_OF_ONE = testId('sole-of-one');
/** Must be the same as One. */
const ECHO_OF_ONE = testId('echo-of-one');

/**
 * Unique, a number from 1 to a million, which is too many values to search,
 * and must be the same as Twin of Wide.
 */
const WIDE = testId('wide');
/** From 1 to a million. */
const WIDE_TWIN = testId('wide-twin');

/** Unique, a day from 1 to 3 January 2020, and the same as Twin of Day. */
const DAY = testId('day');
/** A day from 1 to 3 January 2020. */
const DAY_TWIN = testId('day-twin');
/** A day from 1 to 3 January 2020, and no earlier than Twin of Day. */
const AFTER_DAY_TWIN = testId('after-day-twin');

/** Unique, from 5 to 14. */
const SPREAD = testId('spread');
/** May only be 5, and must be at least Spread. */
const CAPPED = testId('capped');

/** Must be the same as K. */
const SAME_AS_K = testId('same-as-k');
/** Must be different from K. */
const DIFFERENT_FROM_K = testId('different-from-k');

/** The same variables on edges, which need ids of their own. */
const EDGE_A = testId('edge-a');
const EDGE_B = testId('edge-b');

const en = (text: string): LocalizedString => ({ en: text });

const levelsOf = (variable: string) =>
  ['One', 'Two', 'Three'].map((label, index) => ({
    id: testId(`${variable}-${label}`),
    label: en(label),
    value: index + 1,
  }));

const variables = {
  [NAME]: { name: 'name', type: 'text', component: 'Text' },
  [NEVER]: { name: 'never', type: 'boolean', component: 'Boolean' },
  [A]: {
    name: 'a',
    type: 'number',
    component: 'Number',
    validation: { required: true, unique: true, minValue: 1, maxValue: 1 },
  },
  [B]: {
    name: 'b',
    type: 'number',
    component: 'Number',
    validation: { sameAs: A },
  },
  [C]: {
    name: 'c',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 2, differentFrom: A },
  },
  [P]: {
    name: 'p',
    type: 'number',
    component: 'Number',
    validation: { unique: true, minValue: 1, maxValue: 2 },
  },
  [Q]: {
    name: 'q',
    type: 'number',
    component: 'Number',
    validation: { sameAs: P },
  },
  [R]: {
    name: 'r',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 1, sameAs: P },
  },
  [LEVEL]: {
    name: 'level',
    type: 'ordinal',
    component: 'RadioGroup',
    options: levelsOf('level'),
    validation: { unique: true },
  },
  [LEVEL_TWIN]: {
    name: 'level_twin',
    type: 'ordinal',
    component: 'RadioGroup',
    options: levelsOf('level-twin'),
    validation: { sameAs: LEVEL },
  },
  [K]: { name: 'k', type: 'boolean', component: 'Boolean' },
  [ONLY_ONE]: {
    name: 'only_one',
    type: 'boolean',
    component: 'Boolean',
    validation: { unique: true },
  },
  [GIVEN]: {
    name: 'given',
    type: 'boolean',
    component: 'Boolean',
    validation: { sameAs: ONLY_ONE },
  },
  [XS]: {
    name: 'xs',
    type: 'text',
    component: 'Text',
    validation: {
      pattern: {
        regex: '^x+$',
        hint: en('Type x'),
        errorMessage: en('Type only x'),
      },
    },
  },
  [XS_TWIN]: {
    name: 'xs_twin',
    type: 'text',
    component: 'Text',
    validation: { sameAs: XS },
  },
  [BELOW_Q]: {
    name: 'below_q',
    type: 'number',
    component: 'Number',
    validation: { lessThanVariable: Q },
  },
  [U]: {
    name: 'u',
    type: 'number',
    component: 'Number',
    validation: { unique: true, minValue: 1, maxValue: 3, sameAs: U_TWIN },
  },
  [U_TWIN]: {
    name: 'u_twin',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 3 },
  },
  [FLOOR]: {
    name: 'floor',
    type: 'number',
    component: 'Number',
    validation: { minValue: 5, lessThanVariable: CEILING },
  },
  [CEILING]: {
    name: 'ceiling',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 10 },
  },
  [A2]: {
    name: 'a2',
    type: 'number',
    component: 'Number',
    validation: { unique: true, minValue: 1, maxValue: 2 },
  },
  [B2]: {
    name: 'b2',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 1, sameAs: A2 },
  },
  [LOW]: {
    name: 'low',
    type: 'number',
    component: 'Number',
    validation: { lessThanVariable: MIDDLE },
  },
  [MIDDLE]: { name: 'middle', type: 'number', component: 'Number' },
  [CAP]: {
    name: 'cap',
    type: 'number',
    component: 'Number',
    validation: { maxValue: 5, greaterThanOrEqualToVariable: MIDDLE },
  },
  [SLOT]: {
    name: 'slot',
    type: 'boolean',
    component: 'Boolean',
    validation: { unique: true, sameAs: SLOT_TWIN },
  },
  [SLOT_TWIN]: {
    name: 'slot_twin',
    type: 'boolean',
    component: 'Boolean',
    validation: { sameAs: SLOT },
  },
  [TOP]: {
    name: 'top',
    type: 'number',
    component: 'Number',
    validation: { unique: true },
  },
  [FIVE_UP]: {
    name: 'five_up',
    type: 'number',
    component: 'Number',
    validation: { minValue: 5 },
  },
  [BETWEEN]: {
    name: 'between',
    type: 'number',
    component: 'Number',
    validation: {
      unique: true,
      minValue: 5,
      greaterThanVariable: FIVE_UP,
      lessThanOrEqualToVariable: TOP,
    },
  },
  [ANSWER]: { name: 'answer', type: 'boolean', component: 'Boolean' },
  [MATCHED]: {
    name: 'matched',
    type: 'boolean',
    component: 'Boolean',
    validation: { unique: true, sameAs: ANSWER },
  },
  [YS_LIKE_XS]: {
    name: 'ys_like_xs',
    type: 'text',
    component: 'Text',
    validation: {
      pattern: {
        regex: '^y+$',
        hint: en('Type y'),
        errorMessage: en('Type only y'),
      },
      sameAs: XS,
    },
  },
  [SOLE]: {
    name: 'sole',
    type: 'number',
    component: 'Number',
    validation: {
      required: true,
      unique: true,
      minValue: 1,
      maxValue: 1,
      sameAs: SOLE_TWIN,
    },
  },
  [SOLE_TWIN]: { name: 'sole_twin', type: 'number', component: 'Number' },
  [ABOVE_U_TWIN]: {
    name: 'above_u_twin',
    type: 'number',
    component: 'Number',
    validation: {
      minValue: 1,
      maxValue: 3,
      greaterThanOrEqualToVariable: U_TWIN,
    },
  },
  [ONE]: {
    name: 'one',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 1 },
  },
  [SOLE_OF_ONE]: {
    name: 'sole_of_one',
    type: 'number',
    component: 'Number',
    validation: {
      required: true,
      unique: true,
      minValue: 1,
      maxValue: 1,
      sameAs: ONE,
    },
  },
  [ECHO_OF_ONE]: {
    name: 'echo_of_one',
    type: 'number',
    component: 'Number',
    validation: { sameAs: ONE },
  },
  [WIDE]: {
    name: 'wide',
    type: 'number',
    component: 'Number',
    validation: {
      unique: true,
      minValue: 1,
      maxValue: 1_000_000,
      sameAs: WIDE_TWIN,
    },
  },
  [WIDE_TWIN]: {
    name: 'wide_twin',
    type: 'number',
    component: 'Number',
    validation: { minValue: 1, maxValue: 1_000_000 },
  },
  [DAY]: {
    name: 'day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
    validation: { unique: true, sameAs: DAY_TWIN },
  },
  [DAY_TWIN]: {
    name: 'day_twin',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
  },
  [AFTER_DAY_TWIN]: {
    name: 'after_day_twin',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2020-01-01', max: '2020-01-03' },
    validation: { greaterThanOrEqualToVariable: DAY_TWIN },
  },
  [SAME_AS_K]: {
    name: 'same_as_k',
    type: 'boolean',
    component: 'Boolean',
    validation: { sameAs: K },
  },
  [DIFFERENT_FROM_K]: {
    name: 'different_from_k',
    type: 'boolean',
    component: 'Boolean',
    validation: { differentFrom: K },
  },
  [SPREAD]: {
    name: 'spread',
    type: 'number',
    component: 'Number',
    validation: { unique: true, minValue: 5, maxValue: 14 },
  },
  [CAPPED]: {
    name: 'capped',
    type: 'number',
    component: 'Number',
    validation: {
      minValue: 5,
      maxValue: 5,
      greaterThanOrEqualToVariable: SPREAD,
    },
  },
  [NARROW]: {
    name: 'narrow',
    type: 'number',
    component: 'Number',
    validation: { minValue: 5, maxValue: 6 },
  },
  [UNDER]: {
    name: 'under',
    type: 'number',
    component: 'Number',
    validation: {
      minValue: 5,
      maxValue: 14,
      lessThanOrEqualToVariable: NARROW,
      differentFrom: NARROW,
    },
  },
};

const EGO_NEVER = testId('ego-never');
/** May only be 1. */
const EGO_A = testId('ego-a');
/** Must be the same as Ego A. */
const EGO_B = testId('ego-b');

const codebook = {
  ego: {
    variables: {
      [EGO_NEVER]: { name: 'never', type: 'boolean', component: 'Boolean' },
      [EGO_A]: {
        name: 'a',
        type: 'number',
        component: 'Number',
        validation: { minValue: 1, maxValue: 1 },
      },
      [EGO_B]: {
        name: 'b',
        type: 'number',
        component: 'Number',
        validation: { sameAs: EGO_A },
      },
    },
  },
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      ...defaultNodeLabel(englishNodeLabelWording()),
      variables,
    },
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {
        [EDGE_A]: { ...variables[A] },
        [EDGE_B]: { ...variables[B], validation: { sameAs: EDGE_A } },
      },
    },
  },
  layouts: { [LAYOUT]: { name: 'layout' } },
} as unknown as Codebook;

/**
 * A form field. Field ids are unique across a protocol, so a second form that
 * asks the same variable names its fields with a `prefix`.
 */
const field = (variable: string, prefix = '') =>
  ({ kind: 'field', fieldId: testId(`${prefix}field-${variable}`) }) as const;

/** A conditional section that shows `content` only when a Boolean value is true. */
const whenTrue = (
  role: 'ego' | 'node' | 'edge',
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role, variableId }),
    missing: [],
    versions: [{ caseKey: TRUE_CASE, content }],
    other: [],
  },
});

/** A conditional section that shows `content` only while a value has no answer. */
const whenMissing = (
  role: 'ego' | 'node' | 'edge',
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role, variableId }),
    missing: content,
    versions: [],
    other: [],
  },
});

const form = (content: ContentNodes, asked: string[], prefix = '') => ({
  content: en(printContentDocument(content)),
  fields: asked.map((variable) => ({
    id: testId(`${prefix}field-${variable}`),
    variable,
    prompt: en('Question'),
  })),
});

const nameGenerator = (
  content: ContentNodes,
  asked: string[],
  people: number,
  given?: Record<string, boolean | number>,
  id = 'name-generator',
): Stage =>
  ({
    id: testId(id),
    label: 'Name generator',
    type: 'NameGenerator',
    subject: { entity: 'node', types: [PERSON] },
    form: {
      title: en('Add a person'),
      ...form(content, asked, id === 'name-generator' ? '' : `${id}-`),
    },
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Who?'),
        ...(given === undefined
          ? {}
          : {
              additionalAttributes: Object.entries(given).map(
                ([variable, value]) => ({
                  id: testId(
                    id === 'name-generator'
                      ? `given-${variable}`
                      : `${id}-given-${variable}`,
                  ),
                  variable,
                  value,
                }),
              ),
            }),
      },
    ],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

const egoForm = (content: ContentNodes, asked: string[]): Stage =>
  ({
    id: testId('ego-form'),
    label: 'About you',
    type: 'EgoForm',
    form: form(content, asked),
  }) as unknown as Stage;

const alterForm = (
  id: string,
  content: ContentNodes,
  asked: string[],
  prefix = '',
): Stage =>
  ({
    id: testId(id),
    label: 'About each person',
    type: 'AlterForm',
    subject: { entity: 'node', types: [PERSON] },
    form: form(content, asked, prefix),
  }) as unknown as Stage;

const dyadCensus = {
  id: testId('dyad-census'),
  label: 'Who knows whom',
  type: 'DyadCensus',
  prompts: [
    {
      id: testId('dyad-census-prompt'),
      text: en('Do they know each other?'),
      createEdge: KNOWS,
      nodeTypes: [PERSON],
    },
  ],
} as unknown as Stage;

const alterEdgeForm = (
  id: string,
  content: ContentNodes,
  asked: string[],
): Stage =>
  ({
    id: testId(id),
    label: 'About each relationship',
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content, asked),
  }) as unknown as Stage;

const finish = {
  id: testId('finish'),
  type: 'FinishSession',
  label: 'Finish',
  content: en('# Finish'),
  finishedContent: en('# Finished'),
  mode: 'confirmation',
  outcome: 'completed',
} as unknown as Stage;

/** The protocol, with a finish stage, is one that the schema accepts. */
const expectValid = (stages: Stage[]) => {
  const result = CurrentProtocolSchema.safeParse({
    name: 'Absent equality members',
    schemaVersion: 9,
    localization: ENGLISH_FORMS.localization,
    codebook,
    stages: [...stages, finish],
  });
  expect(result.error?.issues ?? []).toEqual([]);
};

/**
 * Generates with every seed, and returns the attributes that `pick` reads
 * from each network. A seed that the generator refuses is a failure, named
 * with the conflicts that refused it.
 */
const generated = (
  stages: Stage[],
  pick: (network: NcNetwork) => Record<string, VariableValue>[],
  people: number,
) => {
  expectValid(stages);
  const refused: string[] = [];
  const entities: Record<string, VariableValue>[] = [];
  for (const seed of SEEDS) {
    try {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: {
          censusEdgeProbability: { min: 1, max: 1 },
          nodeCount: { min: people, max: people },
        },
      });
      entities.push(...pick(network));
    } catch (error) {
      if (!(error instanceof SyntheticDataConstraintError)) throw error;
      refused.push(`seed ${seed}: ${JSON.stringify(error.conflicts)}`);
    }
  }
  expect(refused).toEqual([]);
  expect(entities.length).toBeGreaterThan(0);
  return entities;
};

const egoOf = (network: NcNetwork) => [network.ego[entityAttributesProperty]];
const nodesOf = (network: NcNetwork) =>
  network.nodes.map((node) => node[entityAttributesProperty]);
const edgesOf = (network: NcNetwork) =>
  network.edges.map((edge) => edge[entityAttributesProperty]);

/** B was drawn free of A's rules for some entity: not only A's one value. */
const expectBFree = (
  entities: Record<string, VariableValue>[],
  [a, b] = [A, B],
) => {
  for (const entity of entities) {
    expect(entity).not.toHaveProperty(a);
    expect(typeof entity[b]).toBe('number');
  }
  expect(entities.some((entity) => entity[b] !== 1)).toBe(true);
};

const hidesA: ContentNodes = [
  field(NAME),
  whenTrue('node', NEVER, [field(A)]),
  field(B),
];

describe('an answer that is absent lends its rules to no other answer', () => {
  it('on a name generator form that hides it', () => {
    // The reported case: two people, A hidden, B sameAs A.
    const stages = [nameGenerator(hidesA, [NAME, A, B], 2)];
    expectBFree(generated(stages, nodesOf, 2));
  });

  it('on a name generator form that hides it, with differentFrom', () => {
    // C must differ from A, which may only be 1, so C is 2 wherever A is
    // answered. With A absent, C may be 1.
    const stages = [
      nameGenerator(
        [field(NAME), whenTrue('node', NEVER, [field(A)]), field(C)],
        [NAME, A, C],
        2,
      ),
    ];
    const nodes = generated(stages, nodesOf, 2);
    for (const node of nodes) expect(node).not.toHaveProperty(A);
    expect(nodes.some((node) => node[C] === 1)).toBe(true);
  });

  it('on a name generator form that does not ask it', () => {
    const stages = [nameGenerator([field(NAME), field(B)], [NAME, B], 2)];
    expectBFree(generated(stages, nodesOf, 2));
  });

  it('on an Alter Form that hides it', () => {
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2),
      alterForm(
        'hides-a',
        [whenTrue('node', NEVER, [field(A)]), field(B)],
        [A, B],
      ),
    ];
    expectBFree(generated(stages, nodesOf, 2));
  });

  it('on an Alter Edge Form that hides it', () => {
    // Three people make three edges. Every edge is given its type's other
    // variables when it is created, so the section reads an ego value that no
    // form asks, which is always missing.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 3),
      dyadCensus,
      alterEdgeForm(
        'hides-a',
        [whenTrue('ego', EGO_NEVER, [field(EDGE_A)]), field(EDGE_B)],
        [EDGE_A, EDGE_B],
      ),
    ];
    expectBFree(generated(stages, edgesOf, 3), [EDGE_A, EDGE_B]);
  });

  it('still shares one draw with an answer that is present', () => {
    // Both are asked, so B is the same as A, and A is unique: one person.
    const stages = [
      nameGenerator([field(NAME), field(A), field(B)], [NAME, A, B], 1),
    ];
    for (const node of generated(stages, nodesOf, 1)) {
      expect(node[A]).toBe(1);
      expect(node[B]).toBe(1);
    }
  });

  it('on an Ego Form that hides it', () => {
    // Ego attributes take no unique rule, so this is A's bounds alone.
    const stages = [
      egoForm(
        [whenTrue('ego', EGO_NEVER, [field(EGO_A)]), field(EGO_B)],
        [EGO_A, EGO_B],
      ),
    ];
    expectBFree(generated(stages, egoOf, 1), [EGO_A, EGO_B]);
  });

  it('when a prompt gives the answer that names it', () => {
    // The prompt gives everyone Given = true. Only one is never asked, so
    // its unique rule does not apply to Given.
    const stages = [nameGenerator([field(NAME)], [NAME], 2, { [GIVEN]: true })];
    for (const node of generated(stages, nodesOf, 2)) {
      expect(node).not.toHaveProperty(ONLY_ONE);
      expect(node[GIVEN]).toBe(true);
    }
  });

  it('through a pattern', () => {
    // Xs must be x's; its twin, asked while Xs is hidden, need not be.
    const stages = [
      nameGenerator(
        [field(NAME), whenTrue('node', NEVER, [field(XS)]), field(XS_TWIN)],
        [NAME, XS, XS_TWIN],
        2,
      ),
    ];
    const nodes = generated(stages, nodesOf, 2);
    for (const node of nodes) expect(node).not.toHaveProperty(XS);
    expect(
      nodes.some(
        (node) =>
          typeof node[XS_TWIN] === 'string' && !/^x+$/.test(node[XS_TWIN]),
      ),
    ).toBe(true);
  });
});

describe('feasibility counts the answers that are present', () => {
  it('measures a unique answer without the rules of a variable that no stage asks', () => {
    // R narrows P to 1, but no stage asks R, so two people can take 1 and 2.
    const stages = [nameGenerator([field(NAME), field(P)], [NAME, P], 2)];
    const nodes = generated(stages, nodesOf, 2);
    for (const node of nodes) {
      expect(node).not.toHaveProperty(R);
      expect([1, 2]).toContain(node[P]);
    }
  });

  it('still refuses a unique answer that a present sameAs pair leaves too few values', () => {
    // A and B are asked together, so B is A, and A may only be 1: two people
    // cannot both answer.
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [
          nameGenerator([field(NAME), field(A), field(B)], [NAME, A, B], 2),
        ],
        seed: 1,
        config: { nodeCount: { min: 2, max: 2 } },
      }),
    ).toThrow(/only 1 distinct values are possible/);
  });
});

describe('a stage gives no answer that it does not ask', () => {
  it('on a Network Composer form', () => {
    // The composer's form asks B alone, so A is absent when each person is
    // added. The form has no document, so it is not a schema-valid stage,
    // and the protocol is not checked.
    const composer = {
      id: testId('network-composer'),
      label: 'Your network',
      type: 'NetworkComposer',
      nodes: [
        {
          id: testId('network-composer-person'),
          subject: { entity: 'node', type: PERSON },
          label: en('Person'),
          quickAdd: NAME,
          form: { fields: [{ id: testId('field-b'), variable: B }] },
        },
      ],
      layout: LAYOUT,
      background: { concentricCircles: 4 },
      edges: [],
    } as unknown as Stage;
    const nodes: Record<string, VariableValue>[] = [];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [composer],
        seed,
        config: {
          nodeCount: { min: 2, max: 2 },
          networkComposerEdgeProbability: { min: 0, max: 0 },
        },
      });
      nodes.push(...nodesOf(network));
    }
    expect(nodes.length).toBeGreaterThan(SEEDS.length);
    expectBFree(nodes);
  });

  it('on a Sociogram that highlights a variable that a rule ties to another', () => {
    // Given must be the same as Only one, which no stage asks. Highlighting
    // writes Given alone, so Only one is never written, and its unique rule
    // does not stop two people being highlighted.
    const sociogram = {
      id: testId('sociogram'),
      label: 'Your network',
      type: 'Sociogram',
      subject: { entity: 'node', types: [PERSON] },
      layout: LAYOUT,
      background: { concentricCircles: 4 },
      prompts: [
        {
          id: testId('sociogram-prompt'),
          text: en('Who is close?'),
          highlight: [
            {
              id: testId('sociogram-highlight'),
              type: PERSON,
              variable: GIVEN,
            },
          ],
        },
      ],
    } as unknown as Stage;
    const nodes = generated(
      [nameGenerator([field(NAME)], [NAME], 3), sociogram],
      nodesOf,
      3,
    );
    for (const node of nodes) {
      expect(node).not.toHaveProperty(ONLY_ONE);
      expect(typeof node[GIVEN]).toBe('boolean');
    }
  });
});

describe('an answer that is given later is drawn by its own rules', () => {
  it('on a later stage that does not ask the answer that names it', () => {
    // Q is asked when each person is added, while P is absent, so Q is
    // free. P is asked later, by a form that does not ask Q: the interview
    // checks only P's own rules then, so P is 1 or 2, and unique.
    const stages = [
      nameGenerator([field(NAME), field(Q)], [NAME, Q], 2),
      alterForm('asks-p', [field(P)], [P]),
    ];
    const seen: (VariableValue | undefined)[] = [];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: { nodeCount: { min: 2, max: 2 } },
      });
      const nodes = nodesOf(network);
      expect(nodes).toHaveLength(2);
      const ps = nodes.map((node) => node[P]);
      for (const value of ps) expect([1, 2]).toContain(value);
      expect(new Set(ps).size).toBe(2);
      seen.push(...nodes.map((node) => node[Q]));
    }
    expectValid(stages);
    expect(seen.some((value) => value !== 1 && value !== 2)).toBe(true);
  });

  it('on the same form, when a later answer shows it', () => {
    // Level Twin is drawn while Level is hidden, so it is free. Where K
    // then shows Level, the form checks Twin against Level at submission, so
    // the two are the same, and Level is still unique across people.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 3),
      alterForm(
        'shows-level-later',
        [
          field(LEVEL_TWIN),
          whenTrue('node', K, [field(LEVEL)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [LEVEL, LEVEL_TWIN, K],
      ),
    ];
    let shown = 0;
    expectValid(stages);
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: { nodeCount: { min: 3, max: 3 } },
      });
      const nodes = nodesOf(network);
      const levelsHeld: (VariableValue | undefined)[] = [];
      for (const node of nodes) {
        if (node[K] !== true) {
          expect(node).not.toHaveProperty(LEVEL);
          continue;
        }
        shown += 1;
        expect(node[LEVEL]).toBe(node[LEVEL_TWIN]);
        levelsHeld.push(node[LEVEL]);
      }
      expect(new Set(levelsHeld).size).toBe(levelsHeld.length);
    }
    expect(shown).toBeGreaterThan(SEEDS.length);
  });

  it('on the same form, when the answer drawn while it was hidden breaks its rules', () => {
    // Q is drawn while P is hidden, so it is free, and is seldom 1 or 2.
    // Where K then shows P, the participant changes Q to a value that P
    // allows, so P and Q are the same, P is 1 or 2, and unique.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2),
      alterForm(
        'shows-p-later',
        [
          field(Q),
          whenTrue('node', K, [field(P)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [P, Q, K],
      ),
    ];
    let shown = 0;
    expectValid(stages);
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: { nodeCount: { min: 2, max: 2 } },
      });
      const ps: (VariableValue | undefined)[] = [];
      for (const node of nodesOf(network)) {
        if (node[K] !== true) continue;
        shown += 1;
        expect(node[P]).toBe(node[Q]);
        expect([1, 2]).toContain(node[P]);
        ps.push(node[P]);
      }
      expect(new Set(ps).size).toBe(ps.length);
    }
    expect(shown).toBeGreaterThan(0);
  });
});

/**
 * Generates with every seed and returns each network's people. A refusal on
 * any seed fails the test, because each protocol here can be completed.
 */
/** The values as strings, in order, to compare regardless of their order. */
const sortedValues = (values: readonly (VariableValue | undefined)[]) =>
  values.map(String).toSorted((a, b) => a.localeCompare(b));

const peopleOfEachSeed = (stages: Stage[], people: number) => {
  expectValid(stages);
  return SEEDS.map((seed) =>
    nodesOf(
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: { nodeCount: { min: people, max: people } },
      }).network,
    ),
  );
};

/**
 * A roster that adds `people` people from the rows of its data file, whose
 * columns are mapped to Name and Twin of Slot, and to Slot `withSlot`.
 */
const rosterStage = (people: number, withSlot = false): Stage =>
  ({
    id: testId('roster'),
    label: 'Roster',
    type: 'NameGeneratorRoster',
    subject: { entity: 'node', types: [PERSON] },
    dataSource: 'roster-asset',
    columnMapping: [
      { column: 'name', variable: NAME },
      { column: 'twin', variable: SLOT_TWIN },
      ...(withSlot ? [{ column: 'slot', variable: SLOT }] : []),
    ],
    prompts: [{ id: testId('roster-prompt'), text: en('Who?') }],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

/**
 * The people of the network that each seed generates, with a roster whose
 * rows give Twin of Slot the values of `twins`, and give Slot the same value
 * `withSlot`.
 */
const rosterPeopleOfEachSeed = (
  stages: Stage[],
  twins: readonly boolean[],
  withSlot = false,
) => {
  const rows = twins.map((twin, index) => ({
    [entityPrimaryKeyProperty]: `row-${index}`,
    type: PERSON,
    [entityAttributesProperty]: {
      [NAME]: `Row ${index}`,
      [SLOT_TWIN]: twin,
      ...(withSlot ? { [SLOT]: twin } : {}),
    },
  }));
  return SEEDS.map((seed) =>
    nodesOf(
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        externalData: { [testId('roster')]: rows },
      }).network,
    ),
  );
};

describe('a shown answer that a rule ties to an answer drawn again', () => {
  it('is drawn again with it', () => {
    // Q and Below Q are drawn while P is hidden, so Q is free and Below Q is
    // less than it. Where K then shows P, Q is drawn again as P, which is 1 or
    // 2. A participant who changes Q changes Below Q too, which the form
    // compares with Q, so Below Q is still less than Q.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2),
      alterForm(
        'shows-p-after-below-q',
        [
          field(Q),
          field(BELOW_Q),
          whenTrue('node', K, [field(P)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [Q, BELOW_Q, P, K],
      ),
    ];
    let shown = 0;
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      const ps: (VariableValue | undefined)[] = [];
      for (const node of nodes) {
        expect(Number(node[BELOW_Q])).toBeLessThan(Number(node[Q]));
        if (node[K] !== true) continue;
        shown += 1;
        expect(node[P]).toBe(node[Q]);
        expect([1, 2]).toContain(node[P]);
        ps.push(node[P]);
      }
      expect(new Set(ps).size).toBe(ps.length);
    }
    expect(shown).toBeGreaterThan(0);
  });
});

describe('feasibility joins two answers only where both are present', () => {
  it('when one is asked before the other', () => {
    // R is asked when each person is added, while P is absent, so R is 1 on
    // both. The Alter Form asks P alone and checks only P's own rules, so
    // the two people answer 1 and 2.
    const stages = [
      nameGenerator([field(NAME), field(R)], [NAME, R], 2),
      alterForm('asks-p', [field(P)], [P]),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) expect(node[R]).toBe(1);
      const ps = nodes.map((node) => node[P]);
      expect(sortedValues(ps)).toEqual(['1', '2']);
    }
  });

  it('when they are asked of different people', () => {
    // A2 is asked of the first two people, and B2 of a third, so no person
    // has both, and B2's one value does not narrow A2.
    const stages = [
      nameGenerator(
        [field(NAME, 'a2-'), field(A2, 'a2-')],
        [NAME, A2],
        2,
        undefined,
        'a2',
      ),
      nameGenerator(
        [field(NAME, 'b2-'), field(B2, 'b2-')],
        [NAME, B2],
        1,
        undefined,
        'b2',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 3)) {
      const a2s = nodes.flatMap((node) => (A2 in node ? [node[A2]] : []));
      expect(sortedValues(a2s)).toEqual(['1', '2']);
      const b2s = nodes.flatMap((node) => (B2 in node ? [node[B2]] : []));
      expect(b2s).toEqual([1]);
    }
  });
});

describe('a value that a prompt gives is held in no slot of an absent answer', () => {
  it('when a later stage asks that answer', () => {
    // The prompt gives Given = true to both people while Only one is absent.
    // The Alter Form asks Only one alone and does not check Given, so one
    // person answers true and the other false.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2, { [GIVEN]: true }),
      alterForm('asks-only-one', [field(ONLY_ONE)], [ONLY_ONE]),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) expect(node[GIVEN]).toBe(true);
      expect(sortedValues(nodes.map((node) => node[ONLY_ONE]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('when that answer is asked of other people', () => {
    // The first person is given Given = true and has no Only one. The two
    // people added next answer Only one, true and false.
    const stages = [
      nameGenerator(
        [field(NAME, 'given-')],
        [NAME],
        1,
        { [GIVEN]: true },
        'given',
      ),
      nameGenerator(
        [field(NAME, 'asks-only-one-'), field(ONLY_ONE, 'asks-only-one-')],
        [NAME, ONLY_ONE],
        2,
        undefined,
        'asks-only-one',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 3)) {
      const given = nodes.filter((node) => GIVEN in node);
      expect(given).toHaveLength(1);
      expect(given[0]).not.toHaveProperty(ONLY_ONE);
      const answers = nodes.flatMap((node) =>
        ONLY_ONE in node ? [node[ONLY_ONE]] : [],
      );
      expect(sortedValues(answers)).toEqual(['false', 'true']);
    }
  });
});

describe('an answer drawn before a later stage asks a rule against it', () => {
  it('leaves room for a unique answer that must be the same', () => {
    // Twin of U is asked when each person is added. The Alter Form asks U,
    // which must be the same as Twin and is unique, and cannot change Twin,
    // so the three people's Twins are different.
    const stages = [
      nameGenerator([field(NAME), field(U_TWIN)], [NAME, U_TWIN], 3),
      alterForm('asks-u', [field(U)], [U]),
    ];
    for (const nodes of peopleOfEachSeed(stages, 3)) {
      for (const node of nodes) expect(node[U]).toBe(node[U_TWIN]);
      expect(sortedValues(nodes.map((node) => node[U]))).toEqual([
        '1',
        '2',
        '3',
      ]);
    }
  });

  it('leaves room for it when a conditional section may show it', () => {
    const stages = [
      nameGenerator([field(NAME), field(U_TWIN)], [NAME, U_TWIN], 3),
      alterForm(
        'may-show-u',
        [
          whenMissing('node', NEVER, [field(K)]),
          whenTrue('node', K, [field(U)]),
        ],
        [U, K],
      ),
    ];
    let shown = 0;
    for (const nodes of peopleOfEachSeed(stages, 3)) {
      const us: (VariableValue | undefined)[] = [];
      for (const node of nodes) {
        if (node[K] !== true) continue;
        shown += 1;
        expect(node[U]).toBe(node[U_TWIN]);
        us.push(node[U]);
      }
      expect(new Set(us).size).toBe(us.length);
    }
    expect(shown).toBeGreaterThan(SEEDS.length);
  });

  it('leaves room for an answer that must be less than it', () => {
    // Floor is at least 5 and must be less than Ceiling, which is asked
    // first, so Ceiling is more than 5.
    const stages = [
      nameGenerator([field(NAME), field(CEILING)], [NAME, CEILING], 2),
      alterForm('asks-floor', [field(FLOOR)], [FLOOR]),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(Number(node[FLOOR])).toBeGreaterThanOrEqual(5);
        expect(Number(node[FLOOR])).toBeLessThan(Number(node[CEILING]));
        expect(Number(node[CEILING])).toBeLessThanOrEqual(10);
      }
    }
  });

  it('leaves a value for an answer that must differ from it', () => {
    // Under is from 5 to 14, at most Narrow and different from Narrow, which
    // is from 5 to 6 and asked first. Only Narrow = 6 leaves Under a value.
    const stages = [
      nameGenerator([field(NAME), field(NARROW)], [NAME, NARROW], 2),
      alterForm('asks-under', [field(UNDER)], [UNDER]),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(node[NARROW]).toBe(6);
        expect(node[UNDER]).toBe(5);
      }
    }
  });
});

describe('a later stage steers the answers drawn now and never refuses them', () => {
  it('when a conditional section that never shows the later answer would leave none', () => {
    // Twin of Sole is answered when each of two people is added. The Alter
    // Form shows Sole, which is unique, may only be 1 and must be the same
    // as Twin, only when Never is true, and no stage asks Never. Drawing the
    // Twins to leave Sole a value would leave the second person none, but
    // the form never asks Sole, so both people can answer Twin.
    const stages = [
      nameGenerator([field(NAME), field(SOLE_TWIN)], [NAME, SOLE_TWIN], 2),
      alterForm(
        'may-show-sole',
        [whenTrue('node', NEVER, [field(SOLE, 'sole-')])],
        [SOLE],
        'sole-',
      ),
    ];
    const nodes = generated(stages, nodesOf, 2);
    for (const node of nodes) {
      expect(node).not.toHaveProperty(SOLE);
      expect(typeof node[SOLE_TWIN]).toBe('number');
    }
  });

  it('and the later stage that asks the answer is the one refused', () => {
    // The Alter Form asks Sole of both people, and only one person can
    // answer 1. That is refused before anything is drawn, for Sole's own
    // rules, and not when the Twins are drawn.
    const stages = [
      nameGenerator([field(NAME), field(SOLE_TWIN)], [NAME, SOLE_TWIN], 2),
      alterForm('asks-sole', [field(SOLE, 'sole-')], [SOLE], 'sole-'),
    ];
    expectValid(stages);
    for (const seed of SEEDS) {
      let refusal: unknown;
      try {
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed,
          config: { nodeCount: { min: 2, max: 2 } },
        });
      } catch (error) {
        refusal = error;
      }
      expect(refusal).toBeInstanceOf(SyntheticDataConstraintError);
      const { conflicts } = refusal as SyntheticDataConstraintError;
      expect(conflicts).toEqual([
        expect.objectContaining({
          variableIds: expect.arrayContaining([SOLE]),
          reasonCode: 'insufficientUniqueValues',
        }),
      ]);
    }
  });

  it('and the later stage leaves the answer blank when the answers drawn now leave it no value', () => {
    // Spread is answered when each of two people is added. The Alter Form
    // asks Capped, which may only be 5 and must be at least Spread, so each
    // Spread must be 5, and Spread is unique. The second person's Spread is
    // drawn without Capped, and the Alter Form, which cannot change Spread,
    // leaves Capped blank for that person. When a conditional section that
    // never shows Capped asks it instead, no answer to Capped is drawn.
    const asked = [
      nameGenerator([field(NAME), field(SPREAD)], [NAME, SPREAD], 2),
      alterForm('asks-capped', [field(CAPPED, 'capped-')], [CAPPED], 'capped-'),
    ];
    expectValid(asked);
    for (const nodes of peopleOfEachSeed(asked, 2)) {
      const capped = nodes.filter((node) => node[CAPPED] !== undefined);
      for (const node of nodes) expect(typeof node[SPREAD]).toBe('number');
      expect(capped).toHaveLength(1);
      for (const node of capped) {
        expect(node[CAPPED]).toBe(5);
        expect(Number(node[CAPPED])).toBeGreaterThanOrEqual(
          Number(node[SPREAD]),
        );
      }
    }

    const hidden = [
      nameGenerator([field(NAME), field(SPREAD)], [NAME, SPREAD], 2),
      alterForm(
        'may-show-capped',
        [whenTrue('node', NEVER, [field(CAPPED, 'capped-')])],
        [CAPPED],
        'capped-',
      ),
    ];
    const nodes = generated(hidden, nodesOf, 2);
    for (const node of nodes) expect(node).not.toHaveProperty(CAPPED);
  });
});

describe('a value drawn for an answer that a later form may ask', () => {
  it('is held back from the values drawn for that answer for other people', () => {
    // Twin of U and Above Twin of U, which must be at least Twin, are
    // answered when each of three people is added. The Alter Form asks U,
    // which is unique, from 1 to 3, and must be the same as Twin, so the
    // Twins are drawn with a value for U in view. The comparison makes the
    // draw search Twin and Above together, and each person's search prefers a
    // value for U that no earlier person's search chose, so the three U's
    // asked later are 1, 2 and 3.
    const stages = [
      nameGenerator(
        [field(NAME), field(U_TWIN), field(ABOVE_U_TWIN)],
        [NAME, U_TWIN, ABOVE_U_TWIN],
        3,
      ),
      alterForm('asks-u', [field(U, 'u-')], [U], 'u-'),
    ];
    for (const nodes of peopleOfEachSeed(stages, 3)) {
      for (const node of nodes) expect(node[U]).toBe(node[U_TWIN]);
      expect(sortedValues(nodes.map((node) => node[U]))).toEqual([
        '1',
        '2',
        '3',
      ]);
    }
  });

  it('is kept apart from the values that other people hold for that answer when the draw searches answers together', () => {
    // Four people answer Twin of Day and After Twin of Day, which must be no
    // earlier than Twin, when they are added. The Alter Form asks Day, which
    // is unique, one of three days, and must be the same as Twin. The
    // comparison makes the draw search Twin and After together. The first
    // three people hold the three days for Day, so no day is left for the
    // fourth person's Day. The search does not give it one of theirs: the
    // fourth person's Twin is drawn as if no form came after it, and is not
    // always the same day.
    const stages = [
      nameGenerator(
        [field(NAME), field(DAY_TWIN), field(AFTER_DAY_TWIN)],
        [NAME, DAY_TWIN, AFTER_DAY_TWIN],
        4,
      ),
      alterForm('asks-day', [field(DAY, 'day-')], [DAY], 'day-'),
    ];
    const fourthTwins = peopleOfEachSeed(stages, 4).map(
      (nodes) => nodes[3]?.[DAY_TWIN],
    );
    expect(new Set(fourthTwins).size).toBeGreaterThan(1);
  });

  it('walks past every value that other people hold for that answer', () => {
    // A name generator adds nine people from rows that give Twin of Wide the
    // values 1 to 9, and asks only their names. Wide is unique and must be
    // the same as Twin, and the Alter Form asks it of everyone, so each of
    // those people holds their value for Wide, as a value for an answer to
    // come. The last person answers Twin when they are added. Wide has too
    // many values to search, so the draw offers them in order from 1, and
    // walks past the nine values that the others hold to leave the last
    // person's Wide 10.
    const stages = [
      nameGenerator([field(NAME, 'given-')], [NAME], 9, undefined, 'given'),
      nameGenerator(
        [field(NAME, 'last-'), field(WIDE_TWIN, 'last-')],
        [NAME, WIDE_TWIN],
        1,
        undefined,
        'last',
      ),
      alterForm('asks-wide', [field(WIDE, 'wide-')], [WIDE], 'wide-'),
    ];
    const rows = Array.from({ length: 9 }, (_, index) => ({
      [entityPrimaryKeyProperty]: `row-${index}`,
      type: PERSON,
      [entityAttributesProperty]: {
        [NAME]: `Row ${index}`,
        [WIDE_TWIN]: index + 1,
      },
    }));
    for (const seed of SEEDS) {
      const nodes = nodesOf(
        generateNetwork({
          ...ENGLISH_FORMS,
          codebook,
          stages,
          seed,
          externalData: { [testId('given')]: rows },
          config: { rosterDrawRatio: 1 },
        }).network,
      );
      expect(nodes).toHaveLength(10);
      for (const node of nodes) expect(node[WIDE]).toBe(node[WIDE_TWIN]);
      expect(nodes[9]?.[WIDE]).toBe(10);
    }
  });

  it('is taken by no other person when the form never shows that answer', () => {
    // Each person answers One, which may only be 1, when they are added. The
    // Alter Form shows Sole of One, which is unique, may only be 1 and must
    // be the same as One, only while K has no answer, and the prompt that
    // adds the first person gives K. The value drawn for the first person's
    // Sole of One while One was drawn is never an answer, so it does not
    // take 1 from the second person, who is asked Sole of One.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(ONE, 'first-')],
        [NAME, ONE],
        1,
        { [K]: true },
        'first',
      ),
      nameGenerator(
        [field(NAME, 'second-'), field(ONE, 'second-')],
        [NAME, ONE],
        1,
        undefined,
        'second',
      ),
      alterForm(
        'may-show-sole-of-one',
        [whenMissing('node', K, [field(SOLE_OF_ONE, 'sole-of-one-')])],
        [SOLE_OF_ONE],
        'sole-of-one-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      const [first, second] = nodes;
      expect(first).toMatchObject({ [K]: true, [ONE]: 1 });
      expect(first).not.toHaveProperty(SOLE_OF_ONE);
      expect(second).not.toHaveProperty(K);
      expect(second).toMatchObject({ [ONE]: 1, [SOLE_OF_ONE]: 1 });
    }
  });

  it('is taken by no other person when it is held equal to that answer only through an earlier answer', () => {
    // As above, but a form between them asks Echo of One, which must be the
    // same as One. Echo of One is tied to Sole of One only through One, which
    // each person answered when they were added, so the value that the form
    // gives Sole of One is the value of One. It is not an answer, and does
    // not take 1 from the second person, who is asked Sole of One.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(ONE, 'first-')],
        [NAME, ONE],
        1,
        { [K]: true },
        'first',
      ),
      nameGenerator(
        [field(NAME, 'second-'), field(ONE, 'second-')],
        [NAME, ONE],
        1,
        undefined,
        'second',
      ),
      alterForm(
        'asks-echo-of-one',
        [field(ECHO_OF_ONE, 'echo-of-one-')],
        [ECHO_OF_ONE],
        'echo-of-one-',
      ),
      alterForm(
        'may-show-sole-of-one',
        [whenMissing('node', K, [field(SOLE_OF_ONE, 'sole-of-one-')])],
        [SOLE_OF_ONE],
        'sole-of-one-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      const [first, second] = nodes;
      expect(first).toMatchObject({ [K]: true, [ONE]: 1, [ECHO_OF_ONE]: 1 });
      expect(first).not.toHaveProperty(SOLE_OF_ONE);
      expect(second).toMatchObject({
        [ONE]: 1,
        [ECHO_OF_ONE]: 1,
        [SOLE_OF_ONE]: 1,
      });
    }
  });

  it('does not steer the answers of a person toward a value that another person holds for that answer', () => {
    // Three people answer Twin of Slot when they are added. The Alter Form
    // shows Slot, which is unique and must be the same as Twin, only while
    // Twin is true. The first two people hold true and false for Slot, so
    // no value is left for the third person's Slot. Their Twin is then drawn
    // as if no form came after it, and is not always the value that makes
    // the form show Slot to them.
    const stages = [
      nameGenerator([field(NAME), field(SLOT_TWIN)], [NAME, SLOT_TWIN], 3),
      alterForm(
        'may-show-slot',
        [whenTrue('node', SLOT_TWIN, [field(SLOT, 'slot-')])],
        [SLOT],
        'slot-',
      ),
    ];
    const thirdTwins = peopleOfEachSeed(stages, 3).map(
      (nodes) => nodes[2]?.[SLOT_TWIN],
    );
    expect(new Set(thirdTwins)).toEqual(new Set([true, false]));
  });
});

describe('a value that a prompt gives, held equal to a unique answer to come', () => {
  it('is taken by no other person when the form never shows that answer', () => {
    // Each prompt gives Twin of Slot = true, and the first also gives K. The
    // Alter Form shows Slot, which is unique and must be the same as Twin,
    // only while K has no answer. The first person is never asked Slot, so
    // the value that their Twin holds for it does not take true from the
    // second person, who is asked Slot.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-')],
        [NAME],
        1,
        { [K]: true, [SLOT_TWIN]: true },
        'first',
      ),
      nameGenerator(
        [field(NAME, 'second-')],
        [NAME],
        1,
        { [SLOT_TWIN]: true },
        'second',
      ),
      alterForm(
        'may-show-slot',
        [whenMissing('node', K, [field(SLOT, 'slot-')])],
        [SLOT],
        'slot-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      const [first, second] = nodes;
      expect(first).toMatchObject({ [K]: true, [SLOT_TWIN]: true });
      expect(first).not.toHaveProperty(SLOT);
      expect(second).not.toHaveProperty(K);
      expect(second).toMatchObject({ [SLOT_TWIN]: true, [SLOT]: true });
    }
  });
});

describe('a value that a roster row gives, held equal to a unique answer', () => {
  it('is replaced by the answer that the roster gives', () => {
    // The two roster rows give Twin of Slot true and false, and give Slot,
    // which is unique, the same value: the roster's mapping stores both. The
    // Alter Form asks Slot of everyone and checks that it is the same as
    // Twin. Each roster person's Slot replaces the value that their Twin
    // holds for Slot, so the third person, asked Slot when they are added,
    // has no value left, and the roster people keep their values on the
    // Alter Form.
    const stages = [
      rosterStage(2, true),
      nameGenerator(
        [field(NAME, 'third-'), field(SLOT, 'third-')],
        [NAME, SLOT],
        1,
        undefined,
        'third',
      ),
      alterForm('asks-slot', [field(SLOT, 'slot-')], [SLOT], 'slot-'),
    ];
    for (const nodes of rosterPeopleOfEachSeed(stages, [true, false], true)) {
      expect(nodes).toHaveLength(3);
      const [first, second, third] = nodes;
      expect(first?.[SLOT]).toBe(first?.[SLOT_TWIN]);
      expect(second?.[SLOT]).toBe(second?.[SLOT_TWIN]);
      expect(third).not.toHaveProperty(SLOT);
    }
  });

  it('is passed over while another row is left, when another person holds that value for an answer to come', () => {
    // The first person answers Twin of Slot when they are added. The Alter
    // Form asks Slot of everyone, and Slot is unique and must be the same as
    // Twin, so the first person's Twin holds its value for Slot. Of the two
    // roster rows, one gives Twin the same value. The roster prefers the
    // other row, so the person added from the roster can answer Slot too.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(SLOT_TWIN, 'first-')],
        [NAME, SLOT_TWIN],
        1,
        undefined,
        'first',
      ),
      rosterStage(1),
      alterForm('asks-slot', [field(SLOT, 'slot-')], [SLOT], 'slot-'),
    ];
    for (const nodes of rosterPeopleOfEachSeed(stages, [true, false])) {
      expect(nodes).toHaveLength(2);
      for (const node of nodes) expect(node[SLOT]).toBe(node[SLOT_TWIN]);
      expect(sortedValues(nodes.map((node) => node[SLOT]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('is still drawn when no other row is left, when another person holds that value for an answer that is never asked', () => {
    // The first person answers Twin of Slot when they are added, and their
    // prompt gives K. The Alter Form shows Slot only while K has no answer,
    // so the first person is never asked Slot, and the value that their Twin
    // holds for it is never an answer. The roster adds two people, one from
    // each row, although one row gives Twin the first person's value.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(SLOT_TWIN, 'first-')],
        [NAME, SLOT_TWIN],
        1,
        { [K]: true },
        'first',
      ),
      rosterStage(2),
      alterForm(
        'may-show-slot',
        [whenMissing('node', K, [field(SLOT, 'slot-')])],
        [SLOT],
        'slot-',
      ),
    ];
    for (const nodes of rosterPeopleOfEachSeed(stages, [true, false])) {
      expect(nodes).toHaveLength(3);
      const [first, ...roster] = nodes;
      expect(first).toMatchObject({ [K]: true });
      expect(first).not.toHaveProperty(SLOT);
      expect(sortedValues(roster.map((node) => node[SLOT_TWIN]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('is passed over for a person made up instead, by a stage that can make one up', () => {
    // The first person answers Twin of Slot when they are added, and the
    // Alter Form asks Slot of everyone, so the first person's Twin holds its
    // value for Slot. The second name generator adds two people, from the
    // two rows of its data file where it can. One row gives Twin the first
    // person's value, and the stage makes up a person rather than add it.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(SLOT_TWIN, 'first-')],
        [NAME, SLOT_TWIN],
        1,
        undefined,
        'first',
      ),
      nameGenerator([field(NAME, 'second-')], [NAME], 2, undefined, 'second'),
      alterForm('asks-slot', [field(SLOT, 'slot-')], [SLOT], 'slot-'),
    ];
    expectValid(stages);
    const rows = [true, false].map((twin, index) => ({
      [entityPrimaryKeyProperty]: `row-${index}`,
      type: PERSON,
      [entityAttributesProperty]: { [NAME]: `Row ${index}`, [SLOT_TWIN]: twin },
    }));
    for (const seed of SEEDS) {
      const { nodes } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        externalData: { [testId('second')]: rows },
        config: { rosterDrawRatio: 1 },
      }).network;
      expect(nodes).toHaveLength(3);
      const first = nodes[0]?.[entityAttributesProperty];
      const fromRows = nodes.filter((node) =>
        node[entityPrimaryKeyProperty].startsWith('row-'),
      );
      expect(fromRows).toHaveLength(1);
      expect(fromRows[0]?.[entityAttributesProperty][SLOT_TWIN]).not.toBe(
        first?.[SLOT_TWIN],
      );
    }
  });
});

describe('an answer that a later form asks again', () => {
  it('is drawn again without reading the value that it replaces', () => {
    // Cap is answered when each person is added, while Middle and Low are
    // absent. The Alter Form asks all three, so Low is less than Middle
    // whatever Cap was before.
    const stages = [
      nameGenerator([field(NAME), field(CAP)], [NAME, CAP], 2),
      alterForm(
        'asks-cap-again',
        [field(CAP, 'again-'), field(MIDDLE, 'again-'), field(LOW, 'again-')],
        [CAP, MIDDLE, LOW],
        'again-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(Number(node[LOW])).toBeLessThan(Number(node[MIDDLE]));
        expect(Number(node[CAP])).toBeGreaterThanOrEqual(Number(node[MIDDLE]));
        expect(Number(node[CAP])).toBeLessThanOrEqual(5);
      }
    }
  });

  it('gives back the value that it held for an answer that a later stage asks', () => {
    // Twin of Slot is answered when each person is added and again on the
    // first Alter Form, while Slot is to come, so each draw holds its value
    // for Slot. The second draw gives the first value back, so the two
    // people's Slots, asked last, can differ.
    const stages = [
      nameGenerator(
        [field(NAME, 'first-'), field(SLOT_TWIN, 'first-')],
        [NAME, SLOT_TWIN],
        1,
        undefined,
        'first',
      ),
      nameGenerator([field(NAME, 'second-')], [NAME], 1, undefined, 'second'),
      alterForm('asks-twin', [field(SLOT_TWIN, 'twin-')], [SLOT_TWIN], 'twin-'),
      alterForm('asks-slot', [field(SLOT, 'slot-')], [SLOT], 'slot-'),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) expect(node[SLOT]).toBe(node[SLOT_TWIN]);
      expect(sortedValues(nodes.map((node) => node[SLOT]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('gives back the value that it held for a later answer when a form clears it', () => {
    // Twin of Slot is answered when each person is added, while Slot is to
    // come, so each person holds the value of Twin for Slot. The Alter Form
    // hides Twin, which clears it, and asks Slot, which is then drawn by its
    // own rules. Each person's Slot replaces the value that the person held
    // for it, so the two people can take the two values.
    const stages = [
      nameGenerator([field(NAME), field(SLOT_TWIN)], [NAME, SLOT_TWIN], 2),
      alterForm(
        'clears-twin',
        [
          whenTrue('node', NEVER, [field(SLOT_TWIN, 'clears-')]),
          field(SLOT, 'clears-'),
        ],
        [SLOT_TWIN, SLOT],
        'clears-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) expect(node).not.toHaveProperty(SLOT_TWIN);
      expect(sortedValues(nodes.map((node) => node[SLOT]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('leaves room for the comparisons it is asked with again', () => {
    // Between and Top are answered on the first Alter Form, while Five up is
    // to come. The second asks Between again with Five up, against the Top
    // that it holds, so Top must leave Between room above Five up.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2),
      alterForm(
        'asks-top',
        [field(BETWEEN, 'top-'), field(TOP, 'top-')],
        [BETWEEN, TOP],
        'top-',
      ),
      alterForm(
        'asks-five-up',
        [field(BETWEEN, 'five-'), field(FIVE_UP, 'five-')],
        [BETWEEN, FIVE_UP],
        'five-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(Number(node[BETWEEN])).toBeGreaterThan(Number(node[FIVE_UP]));
        expect(Number(node[BETWEEN])).toBeLessThanOrEqual(Number(node[TOP]));
      }
    }
  });
});

describe('an answer that a later form asks again', () => {
  it('lends its rules to the answers drawn before it is asked again', () => {
    // Matched is answered when a conditional section shows it as each person is
    // added, and the second Alter Form asks it again. It is unique and must
    // be the same as Answer, which the first Alter Form asks, so the two
    // people's Answers must differ.
    const stages = [
      nameGenerator(
        [field(NAME), field(K), whenTrue('node', K, [field(MATCHED)])],
        [NAME, K, MATCHED],
        2,
      ),
      alterForm('asks-answer', [field(ANSWER, 'answer-')], [ANSWER], 'answer-'),
      alterForm(
        'asks-matched',
        [field(MATCHED, 'matched-')],
        [MATCHED],
        'matched-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) expect(node[MATCHED]).toBe(node[ANSWER]);
      expect(sortedValues(nodes.map((node) => node[ANSWER]))).toEqual([
        'false',
        'true',
      ]);
    }
  });
});

describe('an answer that a form shows and has not drawn yet', () => {
  it('is not read by the answers drawn before it', () => {
    // The first person is given Matched and Answer, the second only Answer.
    // The Alter Form asks K and Matched, and asks Answer while K has no
    // answer, so the participant can change Answer or the form clears it:
    // Matched is not held to the Answer that the person was given.
    const stages = [
      nameGenerator(
        [field(NAME), field(MATCHED), field(ANSWER)],
        [NAME, MATCHED, ANSWER],
        1,
      ),
      nameGenerator(
        [field(NAME, 'second-'), field(ANSWER, 'second-')],
        [NAME, ANSWER],
        1,
        undefined,
        'second',
      ),
      alterForm(
        'asks-k-first',
        [
          field(K, 'k-first-'),
          field(MATCHED, 'k-first-'),
          whenMissing('node', K, [field(ANSWER, 'k-first-')]),
        ],
        [K, MATCHED, ANSWER],
        'k-first-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(node).not.toHaveProperty(ANSWER);
        expect(typeof node[MATCHED]).toBe('boolean');
      }
      expect(sortedValues(nodes.map((node) => node[MATCHED]))).toEqual([
        'false',
        'true',
      ]);
    }
  });

  it('is left blank with an answer that no value can be the same as', () => {
    // Each person is given Xs, a run of x's. The Alter Form shows Xs again
    // and asks Ys like Xs, a run of y's that must be the same as Xs, which no
    // value can be, so it is left blank.
    const stages = [
      nameGenerator([field(NAME), field(XS)], [NAME, XS], 2, { [K]: true }),
      alterForm(
        'asks-ys',
        [whenTrue('node', K, [field(XS, 'ys-')]), field(YS_LIKE_XS, 'ys-')],
        [XS, YS_LIKE_XS],
        'ys-',
      ),
    ];
    for (const nodes of peopleOfEachSeed(stages, 2)) {
      for (const node of nodes) {
        expect(node).not.toHaveProperty(YS_LIKE_XS);
        if (node[XS] !== undefined) expect(node[XS]).toMatch(/^x+$/);
      }
    }
  });
});

describe('a value that a prompt gives, held equal to a unique answer', () => {
  it('is not held to the rule that it declares, which no form checks', () => {
    // The prompt gives Given = false to two people, and Given declares that
    // it must be the same as Only one, which is unique. No form asks Given,
    // so the interview never checks its rule: the section shows Only one, and
    // the two people answer it true and false.
    const stages = [
      nameGenerator(
        [field(NAME), whenMissing('node', NEVER, [field(ONLY_ONE)])],
        [NAME, ONLY_ONE],
        2,
        { [GIVEN]: false },
      ),
    ];
    const nodes = generated(stages, nodesOf, 2);
    for (let start = 0; start < nodes.length; start += 2) {
      const people = nodes.slice(start, start + 2);
      for (const person of people) expect(person[GIVEN]).toBe(false);
      expect(sortedValues(people.map((person) => person[ONLY_ONE]))).toEqual([
        'false',
        'true',
      ]);
    }
  });
});

/** Generates with every seed, and returns the error of each seed that is refused. */
const refusals = (stages: Stage[], people: number) => {
  expectValid(stages);
  return SEEDS.flatMap((seed) => {
    try {
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: {
          censusEdgeProbability: { min: 1, max: 1 },
          nodeCount: { min: people, max: people },
        },
      });
      return [];
    } catch (error) {
      if (!(error instanceof SyntheticDataConstraintError)) throw error;
      return [error];
    }
  });
};

describe('values that no form asks', () => {
  it('lend their own rules to nothing when a form asks the answer that they name', () => {
    // A prompt gives both values true. One must be the same as K and the
    // other different from K, so no answer to K meets both rules, but no
    // form asks either value: the interview never checks their rules, and
    // the form asks K freely.
    const stages = [
      nameGenerator([field(NAME), field(K)], [NAME, K], 2, {
        [SAME_AS_K]: true,
        [DIFFERENT_FROM_K]: true,
      }),
    ];
    const nodes = generated(stages, nodesOf, 2);
    for (const node of nodes) {
      expect(node[SAME_AS_K]).toBe(true);
      expect(node[DIFFERENT_FROM_K]).toBe(true);
      expect(typeof node[K]).toBe('boolean');
    }
    expect(new Set(nodes.map((node) => node[K]))).toEqual(
      new Set([true, false]),
    );
  });

  it('may repeat a value of a unique variable', () => {
    // A prompt gives Only one = true to three people. Only one is unique,
    // but no form asks it, so the interview never checks that rule.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 3, { [ONLY_ONE]: true }),
    ];
    const nodes = generated(stages, nodesOf, 3);
    expect(nodes).toHaveLength(3 * SEEDS.length);
    for (const node of nodes) expect(node[ONLY_ONE]).toBe(true);
  });

  it('may repeat a value of a unique edge variable', () => {
    // Every pair of three people is joined. A is unique and may only be 1,
    // but no form asks it on an edge, so three edges are not refused, and
    // its own rules apply to no value that the edges are given.
    const stages = [nameGenerator([field(NAME)], [NAME], 3), dyadCensus];
    const edges = generated(stages, edgesOf, 3);
    expect(edges).toHaveLength(3 * SEEDS.length);
  });
});

describe('a field inside a conditional section', () => {
  it('is asked of everyone when the section reads only a value that no stage asks', () => {
    // A is unique and may only be 1. The section shows it while Never has no
    // answer, and no stage asks Never, so every person is asked A: two
    // people cannot both answer it.
    const stages = [
      nameGenerator(
        [field(NAME), whenMissing('node', NEVER, [field(A)])],
        [NAME, A],
        2,
      ),
    ];
    const refused = refusals(stages, 2);
    expect(refused).toHaveLength(SEEDS.length);
    for (const error of refused) {
      expect(
        error.conflicts.map(({ variableIds }) => variableIds),
      ).toContainEqual([A]);
    }
  });

  it('is not refused when the section reads an answer that the form asks', () => {
    // The same field, shown only once K is true: a participant can answer K
    // false for one of the two people, so the protocol can be completed.
    const stages = [
      nameGenerator(
        [field(NAME), field(K), whenTrue('node', K, [field(A)])],
        [NAME, K, A],
        2,
      ),
    ];
    expect(refusals(stages, 2)).toEqual([]);
  });
});
