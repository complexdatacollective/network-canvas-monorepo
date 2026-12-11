import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  dynamicValueNameFor,
  type LocalizedString,
  printContentDocument,
  type Stage,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcNetwork,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../constraints/error.ts';

// A form's fields outside every logic block are always asked, so their
// answers must be possible for every entity that the form describes, and the
// generator refuses a protocol before drawing anything when they are not. A
// field inside a logic block is asked only when its block is shown by the
// answers given so far. Such a field is drawn only when it is shown, so a
// value that it would claim is never taken from anyone when it is hidden, and
// its rules never refuse a protocol before the draw. When it is shown and no
// value is left for it, the draw fails, naming the field.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 30 }, (_, index) => index + 1);

const PERSON = 'person';

const NAME = testId('name');
const CLOSE = testId('close');
const RANK = testId('rank');
const AGE = testId('age');
const AGE_AGAIN = testId('age-again');
const NEVER_ASKED = testId('never-asked');
const LAYOUT = testId('layout');

const EGO_A = testId('ego-a');
const EGO_B = testId('ego-b');
const EGO_SHOW_B = testId('ego-show-b');
const EGO_NEVER_ASKED = testId('ego-never-asked');

const KNOWS = 'knows';
const EDGE_NUMBER = testId('edge-number');
const EDGE_CLOSE = testId('edge-close');
const EDGE_NOTE = testId('edge-note');

const en = (text: string): LocalizedString => ({ en: text });

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

const formField = (variable: string) => ({
  id: `field-${variable}`,
  variable,
  prompt: en('Question'),
});

/** A logic block that shows `content` only when a Boolean value is true. */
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

const form = (content: ContentNodes, variables: string[]) => ({
  content: en(printContentDocument(content)),
  fields: variables.map(formField),
});

/**
 * Age is unique, and only `ages` values are allowed for it: the hundredths
 * from 0.01. Age again must equal Age when `withAgeAgain` is set.
 */
const codebook = (
  ages: number,
  ageRules: Record<string, unknown> = {},
  withAgeAgain = false,
): Codebook =>
  ({
    ego: {
      variables: {
        [EGO_A]: {
          name: 'a',
          type: 'number',
          validation: { minValue: 1, maxValue: 1 },
        },
        [EGO_B]: {
          name: 'b',
          type: 'number',
          validation: { minValue: 1, maxValue: 1, differentFrom: EGO_A },
        },
        [EGO_SHOW_B]: { name: 'show_b', type: 'boolean' },
        [EGO_NEVER_ASKED]: { name: 'ego_never_asked', type: 'boolean' },
      },
    },
    node: {
      [PERSON]: {
        color: 'node-color-seq-1',
        variables: {
          [NAME]: { name: 'name', type: 'text' },
          [CLOSE]: { name: 'close', type: 'boolean' },
          [RANK]: { name: 'rank', type: 'number' },
          [AGE]: {
            name: 'age',
            type: 'number',
            validation: {
              unique: true,
              minValue: 0.01,
              maxValue: ages / 100,
              ...ageRules,
            },
          },
          ...(withAgeAgain
            ? {
                [AGE_AGAIN]: {
                  name: 'age_again',
                  type: 'number',
                  validation: { sameAs: AGE },
                },
              }
            : {}),
          [NEVER_ASKED]: { name: 'never_asked', type: 'boolean' },
          [LAYOUT]: { name: 'layout', type: 'layout' },
        },
      },
    },
    edge: {
      [KNOWS]: {
        color: 'edge-color-seq-1',
        variables: {
          // Unique, with one value for every edge.
          [EDGE_NUMBER]: {
            name: 'edge_number',
            type: 'number',
            validation: {
              required: true,
              unique: true,
              minValue: 1,
              maxValue: 1,
            },
          },
          [EDGE_CLOSE]: { name: 'edge_close', type: 'boolean' },
          // No form asks it, so every edge is given it when it is created.
          [EDGE_NOTE]: { name: 'edge_note', type: 'text' },
        },
      },
    },
  }) as unknown as Codebook;

const nameGenerator = (
  id: string,
  content: ContentNodes,
  variables: string[],
  people: number,
  additionalAttributes?: { variable: string; value: boolean }[],
): Stage =>
  ({
    id: testId(id),
    label: en('Name generator'),
    type: 'NameGenerator',
    subject: { entity: 'node', type: PERSON },
    form: { title: en('Add a person'), ...form(content, variables) },
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Who?'),
        ...(additionalAttributes === undefined ? {} : { additionalAttributes }),
      },
    ],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

const alterForm = (content: ContentNodes, variables: string[]): Stage =>
  ({
    id: testId('alter-form'),
    label: en('About each person'),
    type: 'AlterForm',
    subject: { entity: 'node', type: PERSON },
    form: form(content, variables),
  }) as unknown as Stage;

const egoForm = (content: ContentNodes, variables: string[]): Stage =>
  ({
    id: testId('ego-form'),
    label: en('About you'),
    type: 'EgoForm',
    form: form(content, variables),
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

const alterEdgeForm = (
  content: ContentNodes,
  variables: string[],
  id = 'alter-edge-form',
): Stage =>
  ({
    id: testId(id),
    label: en('About each relationship'),
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content, variables),
  }) as unknown as Stage;

/**
 * A Network Composer that creates three people and joins every pair of them
 * with an edge whose form asks `variables`: three edges. Its form has no logic
 * blocks, so it asks each field of every edge that it creates.
 */
const networkComposer = (variables: string[]): Stage =>
  ({
    id: testId('network-composer'),
    label: en('Your network'),
    type: 'NetworkComposer',
    subject: { entity: 'node', type: PERSON },
    quickAdd: NAME,
    layoutVariable: LAYOUT,
    background: { circles: true },
    edges: [
      {
        id: testId('network-composer-edge'),
        subject: { entity: 'edge', type: KNOWS },
        label: en('Knows'),
        form: { fields: variables.map(formField) },
      },
    ],
  }) as unknown as Stage;

/** Three people, every pair of whom the Dyad Census joins: three edges. */
const threeEdges = (...later: Stage[]): Stage[] => [
  nameGenerator('name-generator', [field(NAME)], [NAME], 3),
  dyadCensus,
  ...later,
];

const run = (stages: Stage[], book: Codebook, seed = 1): NcNetwork =>
  generateNetwork({
    ...ENGLISH_FORMS,
    codebook: book,
    stages,
    seed,
    config: {
      censusEdgeProbability: { min: 1, max: 1 },
      // A Network Composer creates three people and joins every pair of them.
      nodeCount: { min: 3, max: 3 },
      networkComposerEdgeProbability: { min: 1, max: 1 },
    },
  }).network;

/** The network, or the conflicts that refused it. */
const attempt = (stages: Stage[], book: Codebook, seed: number) => {
  try {
    return { network: run(stages, book, seed) } as const;
  } catch (error) {
    if (!(error instanceof SyntheticDataConstraintError)) throw error;
    return { conflicts: error.conflicts } as const;
  }
};

const attributesOf = (network: NcNetwork) =>
  network.nodes.map((node) => node[entityAttributesProperty]);

const edgeAttributesOf = (network: NcNetwork) =>
  network.edges.map((edge) => edge[entityAttributesProperty]);

/** A Name generator form that asks Age only when `never_asked` is true. */
const neverShowsAge = (people: number) =>
  nameGenerator(
    'name-generator',
    [field(NAME), whenTrue('node', NEVER_ASKED, [field(AGE)])],
    [NAME, AGE],
    people,
  );

describe('a field that logic never shows', () => {
  it('neither refuses nor draws a unique answer on a name generator form', () => {
    // Two people, and one value of Age between them: Age is never shown.
    for (const seed of SEEDS) {
      const network = run([neverShowsAge(2)], codebook(1), seed);
      expect(network.nodes).toHaveLength(2);
      for (const attributes of attributesOf(network)) {
        expect(attributes[NAME]).toBeTypeOf('string');
        expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('neither refuses nor draws a unique answer when every field of the form is in a logic block', () => {
    const stage = nameGenerator(
      'name-generator',
      [whenTrue('node', NEVER_ASKED, [field(AGE)])],
      [AGE],
      2,
    );
    for (const seed of SEEDS) {
      for (const attributes of attributesOf(run([stage], codebook(1), seed))) {
        expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('is not drawn when a field after it that is always shown hides it', () => {
    // Age is shown only while Close has no answer, and Close, which comes
    // after the block, is always answered.
    const stage = nameGenerator(
      'name-generator',
      [
        field(NAME),
        {
          kind: 'logic',
          logic: {
            kind: 'answers',
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: CLOSE,
            }),
            missing: [field(AGE)],
            versions: [],
            other: [],
          },
        },
        field(CLOSE),
      ],
      [NAME, AGE, CLOSE],
      2,
    );
    for (const seed of SEEDS) {
      for (const attributes of attributesOf(run([stage], codebook(1), seed))) {
        expect(attributes[CLOSE]).toBeTypeOf('boolean');
        expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('neither refuses nor draws a unique answer on an alter form', () => {
    const stages = [
      nameGenerator('name-generator', [field(NAME)], [NAME], 2),
      alterForm([whenTrue('node', NEVER_ASKED, [field(AGE)])], [AGE]),
    ];
    for (const seed of SEEDS) {
      for (const attributes of attributesOf(run(stages, codebook(1), seed))) {
        expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('is not drawn for a rule that ties it to a field that is always asked', () => {
    // Age must differ from Rank, which every person is asked.
    const stage = nameGenerator(
      'name-generator',
      [field(NAME), field(RANK), whenTrue('node', NEVER_ASKED, [field(AGE)])],
      [NAME, RANK, AGE],
      2,
    );
    const book = codebook(1, { differentFrom: RANK });
    for (const seed of SEEDS) {
      for (const attributes of attributesOf(run([stage], book, seed))) {
        expect(attributes[RANK]).toBeTypeOf('number');
        expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('does not refuse a rule between it and a field that is always asked on an Ego Form', () => {
    // B must differ from A, and both may only be 1: B is never shown.
    const stage = egoForm(
      [field(EGO_A), whenTrue('ego', EGO_NEVER_ASKED, [field(EGO_B)])],
      [EGO_A, EGO_B],
    );
    for (const seed of SEEDS) {
      const ego = run([stage], codebook(1), seed).ego[entityAttributesProperty];
      expect(ego[EGO_A]).toBe(1);
      expect(ego).not.toHaveProperty(EGO_B);
    }
  });

  it('neither refuses nor draws a unique answer on an alter edge form', () => {
    // Three edges, and one value of Edge number between them: Edge number is
    // shown only when an ego value that no form asks is true, so it is never
    // shown, and no edge is given it, neither when the edge is created nor by
    // the form. (Every edge is given an edge variable that no form asks when
    // it is created, so such a variable could show the block.)
    const stages = threeEdges(
      alterEdgeForm(
        [whenTrue('ego', EGO_NEVER_ASKED, [field(EDGE_NUMBER)])],
        [EDGE_NUMBER],
      ),
    );
    for (const seed of SEEDS) {
      const edges = edgeAttributesOf(run(stages, codebook(1), seed));
      expect(edges).toHaveLength(3);
      for (const attributes of edges) {
        expect(attributes).not.toHaveProperty(EDGE_NUMBER);
        // A variable that no form asks is still given when the edge is made.
        expect(attributes[EDGE_NOTE]).toBeTypeOf('string');
      }
    }
  });
});

describe('a field that logic shows for some entities', () => {
  it('is answered only where it is shown, with values that satisfy its rules', () => {
    // Close is fixed by each stage's prompt: one person whose Age is shown,
    // two whose Age is hidden, and one value of Age.
    const content = [field(NAME), whenTrue('node', CLOSE, [field(AGE)])];
    const stages = [
      nameGenerator('close-person', content, [NAME, AGE], 1, [
        { variable: CLOSE, value: true },
      ]),
      nameGenerator('other-people', content, [NAME, AGE], 2, [
        { variable: CLOSE, value: false },
      ]),
    ];
    for (const seed of SEEDS) {
      const people = attributesOf(run(stages, codebook(1), seed));
      expect(people).toHaveLength(3);
      for (const attributes of people) {
        if (attributes[CLOSE] === true) expect(attributes[AGE]).toBe(0.01);
        else expect(attributes).not.toHaveProperty(AGE);
      }
    }
  });

  it('takes the value of a field that it must equal where it is shown', () => {
    // Age again must equal Age, and is asked only of the person who is close.
    const content = [
      field(NAME),
      field(AGE),
      whenTrue('node', CLOSE, [field(AGE_AGAIN)]),
    ];
    const variables = [NAME, AGE, AGE_AGAIN];
    const stages = [
      nameGenerator('close-person', content, variables, 1, [
        { variable: CLOSE, value: true },
      ]),
      nameGenerator('other-people', content, variables, 2, [
        { variable: CLOSE, value: false },
      ]),
    ];
    for (const seed of SEEDS) {
      const people = attributesOf(run(stages, codebook(3, {}, true), seed));
      expect(new Set(people.map((a) => a[AGE])).size).toBe(3);
      for (const attributes of people) {
        if (attributes[CLOSE] === true) {
          expect(attributes[AGE_AGAIN]).toBe(attributes[AGE]);
        } else {
          expect(attributes).not.toHaveProperty(AGE_AGAIN);
        }
      }
    }
  });

  it('is answered by the answers drawn before it on the same form', () => {
    // Three people, two values of Age, and Age is shown only to people who
    // are close: where all three are close, one of them is left without one.
    const stage = nameGenerator(
      'name-generator',
      [field(NAME), field(CLOSE), whenTrue('node', CLOSE, [field(AGE)])],
      [NAME, CLOSE, AGE],
      3,
    );
    const networks = SEEDS.map((seed) => run([stage], codebook(2), seed));

    let leftBlank = false;
    for (const network of networks) {
      const people = attributesOf(network);
      const close = people.filter((attributes) => attributes[CLOSE] === true);
      const ages = close.flatMap((attributes) =>
        attributes[AGE] === undefined ? [] : [attributes[AGE]],
      );
      for (const attributes of people) {
        if (attributes[CLOSE] !== true) {
          expect(attributes).not.toHaveProperty(AGE);
        }
      }
      for (const age of ages) expect([0.01, 0.02]).toContain(age);
      expect(new Set(ages).size).toBe(ages.length);
      // Every close person is given an age while one is left.
      expect(ages.length).toBe(Math.min(close.length, 2));
      if (ages.length < close.length) leftBlank = true;
    }
    // Both kinds of outcome are reached, so neither branch above is vacuous.
    expect(
      networks.some((network) =>
        attributesOf(network).some((a) => a[AGE] !== undefined),
      ),
    ).toBe(true);
    expect(leftBlank).toBe(true);
  });

  it('leaves the field blank when it is shown and no value is left', () => {
    const stage = nameGenerator(
      'name-generator',
      [field(NAME), whenTrue('node', CLOSE, [field(AGE)])],
      [NAME, AGE],
      2,
      [{ variable: CLOSE, value: true }],
    );
    const ages = attributesOf(run([stage], codebook(1), 1)).map(
      (attributes) => attributes[AGE],
    );
    expect(ages.filter((age) => age !== undefined)).toEqual([0.01]);
    expect(ages).toHaveLength(2);
  });

  it('leaves an answer blank on an Ego Form only where the field is shown', () => {
    const stage = egoForm(
      [
        field(EGO_A),
        field(EGO_SHOW_B),
        whenTrue('ego', EGO_SHOW_B, [field(EGO_B)]),
      ],
      [EGO_A, EGO_SHOW_B, EGO_B],
    );
    const egos = SEEDS.map(
      (seed) => run([stage], codebook(1), seed).ego[entityAttributesProperty],
    );
    for (const ego of egos) {
      if (ego[EGO_SHOW_B] === true) {
        // B must differ from A, which the form shows, so A is drawn again
        // with B, as a participant would change it. Both may only be 1, so
        // one of the two is left blank.
        expect([ego[EGO_A], ego[EGO_B]].filter((v) => v === 1)).toHaveLength(1);
        continue;
      }
      expect(ego[EGO_A]).toBe(1);
      expect(ego).not.toHaveProperty(EGO_B);
    }
    expect(egos.some((ego) => ego[EGO_SHOW_B] === true)).toBe(true);
    expect(egos.some((ego) => ego[EGO_SHOW_B] === false)).toBe(true);
  });
});

describe('a field of an alter edge form that logic shows for some edges', () => {
  it('is answered only where it is shown, and left blank when no value is left', () => {
    // Three edges, one value of Edge number, and Edge number is shown only
    // for edges whose Close answer is true: where two or more edges are
    // close, only one of them is given it.
    const stages = threeEdges(
      alterEdgeForm(
        [field(EDGE_CLOSE), whenTrue('edge', EDGE_CLOSE, [field(EDGE_NUMBER)])],
        [EDGE_CLOSE, EDGE_NUMBER],
      ),
    );
    const networks = SEEDS.map((seed) => run(stages, codebook(1), seed));

    let leftBlank = false;
    for (const network of networks) {
      const edges = edgeAttributesOf(network);
      expect(edges).toHaveLength(3);
      const numbered = edges.filter(
        (attributes) => attributes[EDGE_NUMBER] !== undefined,
      );
      const close = edges.filter(
        (attributes) => attributes[EDGE_CLOSE] === true,
      );
      for (const attributes of numbered) {
        expect(attributes[EDGE_CLOSE]).toBe(true);
        expect(attributes[EDGE_NUMBER]).toBe(1);
      }
      // The one value is given to a close edge while one is close.
      expect(numbered).toHaveLength(Math.min(close.length, 1));
      if (close.length > numbered.length) leftBlank = true;
    }
    // Both kinds of outcome are reached, so neither branch above is vacuous.
    expect(
      networks.some((network) =>
        edgeAttributesOf(network).some(
          (attributes) => attributes[EDGE_NUMBER] === 1,
        ),
      ),
    ).toBe(true);
    expect(leftBlank).toBe(true);
  });
});

describe('an edge variable that a form asks inside a logic block, and another stage asks of every edge', () => {
  // Three edges and one value of Edge number: the protocol is refused before
  // anything is drawn, because the other stage asks it of every edge.
  const hidesEdgeNumber = alterEdgeForm(
    [whenTrue('ego', EGO_NEVER_ASKED, [field(EDGE_NUMBER)])],
    [EDGE_NUMBER],
    'hides-edge-number',
  );

  it('is counted when another form always shows it', () => {
    const stages = threeEdges(
      hidesEdgeNumber,
      alterEdgeForm([field(EDGE_NUMBER)], [EDGE_NUMBER], 'asks-edge-number'),
    );
    expect(attempt(stages, codebook(1), 1)).toMatchObject({
      conflicts: [
        {
          reasonCode: 'insufficientUniqueValues',
          variableNames: ['edge_number'],
        },
      ],
    });
  });

  it('is not counted when only a Tie Strength Census answers it', () => {
    // The census gives its answer without a form, so the interview never
    // checks its `unique` rule, and the hidden field is never shown.
    const tieStrengthCensus = {
      id: testId('tie-strength-census'),
      label: en('How close are they?'),
      type: 'TieStrengthCensus',
      subject: { entity: 'node', type: PERSON },
      prompts: [
        {
          id: testId('tie-strength-census-prompt'),
          text: en('How close are they?'),
          createEdge: KNOWS,
          edgeVariable: EDGE_NUMBER,
        },
      ],
    } as unknown as Stage;
    for (const seed of SEEDS) {
      // A refusal throws, and fails the test.
      const network = run(
        threeEdges(hidesEdgeNumber, tieStrengthCensus),
        codebook(1),
        seed,
      );
      expect(network.edges).toHaveLength(3);
    }
  });

  it('is counted when a Network Composer edge form asks it', () => {
    expect(
      attempt(
        [networkComposer([EDGE_NUMBER]), hidesEdgeNumber],
        codebook(1),
        1,
      ),
    ).toMatchObject({
      conflicts: [
        {
          reasonCode: 'insufficientUniqueValues',
          variableNames: ['edge_number'],
        },
      ],
    });
  });

  it('is given to every edge that a Network Composer creates when its edge form asks it', () => {
    // An Alter Edge Form asks Edge close and Edge number only in a block that
    // is never shown, while the composer's edge form asks Edge close of every
    // edge that the composer creates. The Alter Edge Form comes first, so it
    // never sees the composer's edges and cannot clear an answer that it
    // hides: each of those edges keeps the Edge close that it was given when
    // it was created, and none is given Edge number.
    const stages = [
      alterEdgeForm(
        [
          whenTrue('ego', EGO_NEVER_ASKED, [
            field(EDGE_CLOSE),
            field(EDGE_NUMBER),
          ]),
        ],
        [EDGE_CLOSE, EDGE_NUMBER],
        'hides-edge-close',
      ),
      networkComposer([EDGE_CLOSE]),
    ];
    for (const seed of SEEDS) {
      const edges = edgeAttributesOf(run(stages, codebook(1), seed));
      expect(edges).toHaveLength(3);
      for (const attributes of edges) {
        expect(attributes[EDGE_CLOSE]).toBeTypeOf('boolean');
        expect(attributes).not.toHaveProperty(EDGE_NUMBER);
      }
    }
  });
});

describe('an answer that a binning stage wrote, which a form hides', () => {
  const BAND = testId('band');
  const SHOW_BAND = testId('show-band');
  const MOOD = testId('mood');
  const OPTIONS = [1, 2, 3, 4, 5].map((value) => ({
    label: `Band ${value}`,
    value,
  }));

  const bandCodebook = {
    node: {
      [PERSON]: {
        color: 'node-color-seq-1',
        variables: {
          [NAME]: { name: 'name', type: 'text' },
          // The rule makes Band's draw take the lowest value that nobody
          // holds, so a value given back by mistake is issued again.
          [BAND]: {
            name: 'band',
            type: 'ordinal',
            options: OPTIONS,
            validation: { unique: true, differentFrom: MOOD },
          },
          [MOOD]: { name: 'mood', type: 'ordinal', options: OPTIONS },
          [SHOW_BAND]: { name: 'show_band', type: 'boolean' },
        },
      },
    },
  } as unknown as Codebook;

  const people = (id: string, asked: string, count: number, show: boolean) =>
    nameGenerator(id, [field(asked)], [asked], count, [
      { variable: SHOW_BAND, value: show },
    ]);

  const bin = {
    id: testId('bin'),
    label: en('Sort into bands'),
    type: 'OrdinalBin',
    subject: { entity: 'node', type: PERSON },
    prompts: [{ id: testId('bin-prompt'), text: en('Sort'), variable: BAND }],
  } as unknown as Stage;

  it('is removed without giving back a value that someone else holds', () => {
    // The form shows Band to the first person, who is given a new value, and
    // hides it from the second, whose band only the bin wrote. That value was
    // never issued to the second person, so clearing it must not give back
    // the first person's new value, which a person added later would then be
    // issued too.
    const stages = [
      people('shown', BAND, 1, true),
      people('hidden', NAME, 1, false),
      bin,
      alterForm([whenTrue('node', SHOW_BAND, [field(BAND)])], [BAND]),
      people('later', BAND, 3, true),
    ];
    const failures: string[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const network = attributesOf(run(stages, bandCodebook, seed));
      expect(network[1]).not.toHaveProperty(BAND);
      const bands = network.flatMap((attributes) =>
        attributes[BAND] === undefined ? [] : [attributes[BAND]],
      );
      if (new Set(bands).size !== bands.length) {
        failures.push(`seed ${seed}: ${JSON.stringify(bands)}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
