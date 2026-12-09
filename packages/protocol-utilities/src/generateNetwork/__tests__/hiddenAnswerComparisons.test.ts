import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  dynamicValueNameFor,
  fieldIdsIn,
  type LocalizedString,
  printContentDocument,
  type Stage,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcNetwork,
  type VariableValue,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../constraints/error.ts';

// While a form is on screen, the interview reads no answer for a field that
// the form asks but hides: a rule of another field that compares with it
// passes (`getComparisonValue` in fresco-ui reads a variable that the form
// asks only from the form's mounted fields), and the answer is cleared when
// the form is submitted. A synthetic participant's answers are judged the
// same way: a value is never drawn against an answer that the form hides at
// that moment, whether an earlier stage stored it or an earlier part of the
// same form drew it.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 30 }, (_, index) => index + 1);

const PERSON = 'person';
const KNOWS = 'knows';

const NAME = testId('name');
const CLOSE = testId('close');
const NEVER = testId('never');
/** Stored by an earlier form, then hidden by a later one: 1 or 2. */
const A = testId('a');
/** May only be 1, and must differ from A. */
const B = testId('b');
/** Must differ from Close, which a name generator's prompt gives. */
const NOT_CLOSE = testId('not-close');
/** Shows the block that asks A on the same form: drawn after A. */
const HIDE_A = testId('hide-a');

const variables = {
  [NAME]: { name: 'name', type: 'text' },
  [CLOSE]: { name: 'close', type: 'boolean' },
  [NEVER]: { name: 'never', type: 'boolean' },
  [HIDE_A]: { name: 'hide_a', type: 'boolean' },
  [A]: {
    name: 'a',
    type: 'number',
    validation: { minValue: 1, maxValue: 2 },
  },
  [B]: {
    name: 'b',
    type: 'number',
    validation: { minValue: 1, maxValue: 1, differentFrom: A },
  },
  [NOT_CLOSE]: {
    name: 'not_close',
    type: 'boolean',
    validation: { differentFrom: CLOSE },
  },
};

const codebook = {
  ego: { variables },
  node: { [PERSON]: { color: 'node-color-seq-1', variables } },
  edge: { [KNOWS]: { color: 'edge-color-seq-1', variables } },
} as unknown as Codebook;

const en = (text: string): LocalizedString => ({ en: text });

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

/** A logic block that shows `content` only when a Boolean value is true. */
const whenTrue = (
  role: 'ego' | 'node',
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

/** A logic block that shows `content` only while a value has no answer. */
const whenMissing = (
  role: 'ego' | 'node',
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

/** The variables of the fields that `content` places: each field's id names its variable. */
const fieldsOf = (content: ContentNodes): string[] =>
  fieldIdsIn(content).map((fieldId) => fieldId.slice('field-'.length));

const form = (content: ContentNodes) => ({
  content: en(printContentDocument(content)),
  fields: fieldsOf(content).map((variable) => ({
    id: `field-${variable}`,
    variable,
    prompt: en('Question'),
  })),
});

const egoForm = (id: string, content: ContentNodes): Stage =>
  ({
    id: testId(id),
    label: en('About you'),
    type: 'EgoForm',
    form: form(content),
  }) as unknown as Stage;

const nameGenerator = (content: ContentNodes, people: number): Stage =>
  ({
    id: testId('name-generator'),
    label: en('Name generator'),
    type: 'NameGenerator',
    subject: { entity: 'node', type: PERSON },
    form: { title: en('Add a person'), ...form(content) },
    prompts: [
      {
        id: testId('name-generator-prompt'),
        text: en('Who?'),
        additionalAttributes: [{ variable: CLOSE, value: true }],
      },
    ],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

const alterForm = (id: string, content: ContentNodes): Stage =>
  ({
    id: testId(id),
    label: en('About each person'),
    type: 'AlterForm',
    subject: { entity: 'node', type: PERSON },
    form: form(content),
  }) as unknown as Stage;

const dyadCensus = {
  id: testId('dyad-census'),
  label: en('Who knows whom'),
  type: 'DyadCensus',
  subject: { entity: 'node', type: PERSON },
  prompts: [
    {
      id: testId('dyad-census-prompt'),
      text: en('Do they know each other?'),
      createEdge: KNOWS,
    },
  ],
} as unknown as Stage;

const alterEdgeForm = (id: string, content: ContentNodes): Stage =>
  ({
    id: testId(id),
    label: en('About each relationship'),
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content),
  }) as unknown as Stage;

/** The network, or the conflicts that refused it. */
const attempt = (stages: Stage[], seed: number) => {
  try {
    return {
      network: generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: {
          censusEdgeProbability: { min: 1, max: 1 },
          nodeCount: { min: 3, max: 3 },
        },
      }).network,
    } as const;
  } catch (error) {
    if (!(error instanceof SyntheticDataConstraintError)) throw error;
    return { conflicts: error.conflicts } as const;
  }
};

/**
 * Generates with every seed, and returns the attributes that `pick` reads
 * from each network. A seed that the generator refuses is a failure, named
 * with the conflicts that refused it.
 */
const generated = (
  stages: Stage[],
  pick: (network: NcNetwork) => Record<string, VariableValue>[],
) => {
  const refused: string[] = [];
  const entities: Record<string, VariableValue>[] = [];
  for (const seed of SEEDS) {
    const outcome = attempt(stages, seed);
    if (outcome.network === undefined) {
      refused.push(`seed ${seed}: ${JSON.stringify(outcome.conflicts)}`);
      continue;
    }
    entities.push(...pick(outcome.network));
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

/** The earlier form's answer is drawn as either of its values. */
const expectBothValuesOfA = (stages: Stage[], pick = egoOf) => {
  const values = new Set(
    SEEDS.flatMap((seed) => {
      const { network } = attempt(stages, seed);
      return network === undefined ? [] : pick(network).map((a) => a[A]);
    }),
  );
  expect(values).toEqual(new Set([1, 2]));
};

describe('a rule never compares with an answer that the form hides', () => {
  it('on an Ego Form, when an earlier Ego Form stored the answer', () => {
    const stages = [
      egoForm('first', [field(A)]),
      egoForm('second', [whenTrue('ego', NEVER, [field(A)]), field(B)]),
    ];
    // The earlier form's answer takes the value that breaks the rule for
    // some seeds; with only the first form the later rule is never read.
    expectBothValuesOfA([stages[0]!]);
    for (const ego of generated(stages, egoOf)) {
      expect(ego[B]).toBe(1);
      // The later form hides A, so the interview clears it.
      expect(ego).not.toHaveProperty(A);
    }
  });

  it('on an Alter Form, when an earlier Alter Form stored the answer', () => {
    // A name generator that asked A would also draw B, which a rule ties to
    // A, as it adds each person.
    const people = nameGenerator([field(NAME)], 3);
    const first = alterForm('first-alter-form', [field(A)]);
    const stages = [
      people,
      first,
      alterForm('second-alter-form', [
        whenTrue('node', NEVER, [field(A)]),
        field(B),
      ]),
    ];
    expectBothValuesOfA([people, first], nodesOf);
    for (const node of generated(stages, nodesOf)) {
      expect(node[B]).toBe(1);
      expect(node).not.toHaveProperty(A);
    }
  });

  it('on an Alter Edge Form, when an earlier Alter Edge Form stored the answer', () => {
    // The rule's field is asked in a block that every edge shows (an ego
    // value that no form asks is always missing), so the edge is not given
    // it when it is created.
    const people = nameGenerator([field(NAME)], 3);
    const first = alterEdgeForm('first-edge-form', [field(A)]);
    const stages = [
      people,
      dyadCensus,
      first,
      alterEdgeForm('second-edge-form', [
        whenTrue('ego', NEVER, [field(A)]),
        whenMissing('ego', NEVER, [field(B)]),
      ]),
    ];
    // The later form asks A with B, so the rule of B is never checked
    // against the A that the first form draws, which takes either value.
    expectBothValuesOfA([people, dyadCensus, first], edgesOf);
    for (const edge of generated(stages, edgesOf)) {
      expect(edge[B]).toBe(1);
      expect(edge).not.toHaveProperty(A);
    }
  });

  it('on a name generator form, when an earlier block of the same form drew the answer', () => {
    // A is asked while Hide A has no answer; the next block asks Hide A,
    // and the block after it asks the rule's field once Hide A is true,
    // which hides A.
    const stages = [
      nameGenerator(
        [
          field(NAME),
          whenMissing('node', HIDE_A, [field(A)]),
          whenTrue('node', CLOSE, [field(HIDE_A)]),
          whenTrue('node', HIDE_A, [field(B)]),
        ],
        3,
      ),
    ];
    const nodes = generated(stages, nodesOf);
    // Some people are asked the rule's field, so the check below is read.
    expect(nodes.some((node) => node[HIDE_A] === true)).toBe(true);
    for (const node of nodes) {
      if (node[HIDE_A] === true) expect(node[B]).toBe(1);
      else expect(node).not.toHaveProperty(B);
      // Hide A has an answer, so the interview clears A.
      expect(node).not.toHaveProperty(A);
    }
  });

  it('never compares with a prompt’s attribute on a name generator form', () => {
    // The interview gives each person the prompt's attributes only once the
    // form is submitted, and the form compares only with its own answers. So
    // the person keeps Close, and Not close may take either value, whatever
    // the form shows. Not close is asked in a block that is always shown, so
    // the form draws it, not the person's creation.
    const stages = [
      nameGenerator(
        [
          field(NAME),
          whenTrue('node', NEVER, [field(CLOSE)]),
          whenMissing('node', NEVER, [field(NOT_CLOSE)]),
        ],
        3,
      ),
    ];
    const nodes = generated(stages, nodesOf);
    for (const node of nodes) {
      expect(node[CLOSE]).toBe(true);
    }
    expect(new Set(nodes.map((node) => node[NOT_CLOSE]))).toEqual(
      new Set([true, false]),
    );
  });
});
