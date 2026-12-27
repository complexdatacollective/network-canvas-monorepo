import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import {
  attributeName,
  conditionName,
  formOf,
  functionName,
} from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { ConditionSchema } from '../conditions.ts';
import {
  AllOperators,
  filterRuleSchema,
  FunctionRuleOperators,
} from '../filters/filter.ts';
import {
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
  type FunctionNodeRole,
} from '../functions.ts';
import { functionRuleOperators } from '../rule-attributes.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

type Fields = Readonly<Record<string, unknown>>;

const EDGES = testId('edges');
const SUM = testId('sum');
const POPULAR = testId('popular');
const FRIENDS = testId('friends');
const [NAME_GENERATOR, SOCIOGRAM] = createBaseProtocol().stages;

const edgesOf = (about: string, edgeType?: string) => ({
  function: 'numberOfEdges',
  about,
  ...(edgeType !== undefined && { edgeType }),
});

const functionRule = (operator: string, value?: unknown) => ({
  type: 'function',
  id: testId('the rule'),
  options: {
    function: EDGES,
    operator,
    ...(value !== undefined && { value }),
  },
});

/**
 * Wording that shows the number, chooses by it, and chooses by two rules on
 * it. The first says nothing of a missing number, so it is valid only where the
 * number is never missing.
 */
const WORDING = [
  `{${functionName(EDGES)}}`,
  `{${functionName(EDGES)}, select, missing {} other {{${functionName(EDGES)}, plural, one {# edge} other {# edges}}}}`,
  `{${conditionName(POPULAR)}, select, true {Most} other {Not most}}`,
].join(' ');

/** The functions and conditions that `WORDING` reads, of the node `about`. */
const definitions = (about: string, edgeType?: string) => ({
  functions: { [EDGES]: edgesOf(about, edgeType) },
  conditions: {
    [POPULAR]: {
      join: 'AND',
      rules: [
        functionRule('MOST'),
        {
          ...functionRule('GREATER_THAN', 2),
          id: testId('the second rule'),
        },
      ],
    },
  },
});

const field = (variable: string) =>
  formOf([
    { id: testId('field'), variable, prompt: localized(`About ${WORDING}`) },
  ]);

const census = (type: string, prompt: Fields) => ({
  id: testId(type),
  type,
  label: 'Census',
  prompts: [
    {
      id: testId('prompt'),
      text: localized(`About ${WORDING}`),
      createEdge: 'knows',
      ...prompt,
    },
  ],
});
const TWO_TYPES = ['person', 'colleague'];

/** A stage whose wording can refer to a node in each role. */
const STAGES: readonly (readonly [FunctionNodeRole, string, Fields])[] = [
  [
    'node',
    'the form of a Name Generator',
    { ...NAME_GENERATOR, form: { title: localized('Add'), ...field('name') } },
  ],
  [
    'node',
    'the form of an Alter Form',
    {
      id: testId('alter form'),
      type: 'AlterForm',
      label: 'About them',
      subject: { entity: 'node', types: ['person'] },
      form: field('name'),
    },
  ],
  ...(['dyadSource', 'dyadTarget'] as const).map(
    (role) =>
      [
        role,
        'a Dyad Census of one node type',
        census('DyadCensus', { nodeTypes: ['person'] }),
      ] as const,
  ),
  [
    'dyadSource',
    'a Dyad Census of several node types',
    census('DyadCensus', { nodeTypes: TWO_TYPES }),
  ],
  [
    'focal',
    'a One-to-Many Dyad Census of several node types',
    census('OneToManyDyadCensus', {
      focalTypes: TWO_TYPES,
      listedTypes: TWO_TYPES,
    }),
  ],
  ...(['edgeFrom', 'edgeTo'] as const).map(
    (role) =>
      [
        role,
        'an Alter Edge Form',
        {
          id: testId('edge form'),
          type: 'AlterEdgeForm',
          label: 'About ties',
          subject: { entity: 'edge', type: 'knows' },
          form: field('duration'),
        },
      ] as const,
  ),
];

describe('Number of edges in the wording and conditions of a stage', () => {
  it.each(STAGES)('is accepted about %s in %s', (role, _name, stage) => {
    for (const edgeType of [undefined, KNOWS]) {
      expect(
        problemsOf(
          protocolWithDefinitions({
            stages: [{ ...stage, ...definitions(role, edgeType) }],
          }),
        ),
      ).toEqual([]);
    }
  });

  it('is refused about a node that the wording does not refer to', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            { ...NAME_GENERATOR, functions: { [EDGES]: edgesOf('focal') } },
          ],
        }),
      ),
    ).toEqual([
      {
        path: `stages.0.functions.${EDGES}.about`,
        message:
          'The "Number of edges" function is about the node being asked about, but no wording on this stage refers to that node.',
      },
    ]);
  });
});

/** Dynamic attributes that take the number, its sum with 1, and the rules on it. */
const dynamicAttributes = {
  [FRIENDS]: {
    name: 'Friends',
    type: 'number',
    value: { value: functionName(SUM) },
  },
  [testId('has most')]: {
    name: 'Has most',
    type: 'boolean',
    conditionId: POPULAR,
  },
};
const own = (edgeType?: string) => {
  const { functions, conditions } = definitions('node', edgeType);
  return {
    conditions,
    dynamicAttributes,
    functions: {
      ...functions,
      [SUM]: {
        function: 'add',
        values: [{ value: functionName(EDGES) }, { number: 1 }],
      },
    },
  };
};

describe('Number of edges in the codebook', () => {
  it('is accepted in the Label, the dynamic attributes and the conditions of a node type', () => {
    for (const edgeType of [undefined, KNOWS]) {
      expect(
        problemsOf(
          protocolWithDefinitions({
            person: { ...own(edgeType), label: localized(WORDING) },
          }),
        ),
      ).toEqual([]);
    }
  });

  it('is refused about another node than the one that is described', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { functions: { [EDGES]: edgesOf('dyadSource') } },
        }),
      ),
    ).toEqual([
      {
        path: `codebook.node.${PERSON}.functions.${EDGES}.about`,
        message:
          'In a node type’s label and dynamic attributes, the "Number of edges" function must be about the node that they describe.',
      },
    ]);
  });

  it.each([
    ['knows', `edge.${KNOWS}`, 'an edge type’s'],
    ['ego', 'ego', 'the ego’s'],
    ['interview', 'interview', 'the interview’s'],
  ])(
    'is refused in the definitions of %s, where no node is described',
    (owner, path, whose) => {
      expect(
        problemsOf(protocolWithDefinitions({ [owner]: own() })),
      ).toContainEqual({
        path: `codebook.${path}.functions.${EDGES}.function`,
        message: `The "Number of edges" function is about a node, so ${whose} dynamic attributes cannot use it.`,
      });
    },
  );

  it.each([
    ['no longer exists', testTypeId('gone')],
    ['is the id of a node type', PERSON],
  ])('is refused for an edge type that %s', (_, edgeType) => {
    const functions = { [EDGES]: edgesOf('node', edgeType) };
    const message =
      'The "Number of edges" function counts the edges of an edge type that no longer exists.';
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { functions },
          stages: [{ ...NAME_GENERATOR, functions }],
        }),
      ),
    ).toEqual([
      { path: `stages.0.functions.${EDGES}.edgeType`, message },
      {
        path: `codebook.node.${PERSON}.functions.${EDGES}.edgeType`,
        message,
      },
    ]);
  });
});

describe('the comparisons with the other nodes of the type', () => {
  const COMPARISONS = ['MOST', 'FEWEST'];

  it('are operators of Number of edges, and of no other function', () => {
    expect(functionRuleOperators('numberOfEdges')).toEqual([
      ...functionRuleOperators('numberOfNodes'),
      ...COMPARISONS,
    ]);
    expect(functionRuleOperators('numberOfNodes')).toContain('GREATER_THAN');
    expect(functionRuleOperators('findAttribute')).toContain('CONTAINS');
    expect(functionRuleOperators('findAttribute')).not.toContain(
      'GREATER_THAN',
    );
    const others = FUNCTION_KINDS.filter((kind) => kind !== 'numberOfEdges');
    expect(others).toHaveLength(FUNCTION_KINDS.length - 1);
    for (const kind of others) {
      expect(functionRuleOperators(kind)).toEqual(
        expect.not.arrayContaining(COMPARISONS),
      );
    }
  });

  const comparing = (use: Fields, operator: string) =>
    problemsOf(
      protocolWithDefinitions({
        stages: [
          {
            ...SOCIOGRAM,
            functions: { [EDGES]: use },
            filter: { rules: [functionRule(operator)] },
          },
        ],
      }),
    );
  const REFUSED = [
    [
      'subtract',
      {
        function: 'subtract',
        from: { value: attributeName('node', testVariableId('age')) },
        subtract: { number: 1 },
      },
    ],
    [
      'add',
      {
        function: 'add',
        values: [
          {
            value: `node_${testVariableId('age').replaceAll('-', '_')}`,
          },
          { number: 1 },
        ],
      },
    ],
  ] as const;

  it.each(COMPARISONS)(
    '%s is accepted for Number of edges, and refused for another function whose result is a number',
    (operator) => {
      expect(comparing(edgesOf('node'), operator)).toEqual([]);
      for (const [kind, use] of REFUSED) {
        // The function itself can be compared here.
        expect(comparing(use, 'EXISTS')).toEqual([]);
        expect(comparing(use, operator)).toEqual([
          {
            path: 'stages.0.filter.rules.0.options.operator',
            message: `This rule uses a comparison that is not available for the result of the "${FUNCTION_DEFINITIONS[kind].name}" function, which is a number. Choose another comparison.`,
          },
        ]);
      }
    },
  );

  it('are no operators of a rule about an attribute or the interview', () => {
    const attribute = testVariableId('age');
    for (const [type, options] of [
      ['node', { type: PERSON, attribute }],
      ['edge', { type: KNOWS, attribute }],
      ['ego', { attribute }],
      ['interview', { attribute }],
    ] as const) {
      const parses = (operator: string) =>
        filterRuleSchema.safeParse({
          type,
          id: testId('rule'),
          options: { ...options, operator },
        }).success;
      expect(parses('EXISTS')).toBe(true);
      for (const operator of COMPARISONS) expect(parses(operator)).toBe(false);
    }
    expect(FunctionRuleOperators.options).toEqual([
      ...AllOperators.options,
      ...COMPARISONS,
    ]);
  });

  it('take no value, and ignore one beside them, as EXISTS does', () => {
    for (const operator of COMPARISONS) {
      for (const value of [undefined, 3, 'three']) {
        expect(
          filterRuleSchema.safeParse(functionRule(operator, value)).success,
        ).toBe(true);
      }
    }
    expect(
      filterRuleSchema.safeParse(functionRule('GREATER_THAN', 'three')).success,
    ).toBe(false);
  });
});

describe('a rule about an edge', () => {
  it('cannot count edges', () => {
    for (const options of [
      { type: KNOWS, count: 'GREATER_THAN', value: 2 },
      { count: 'MOST' },
      { type: KNOWS, operator: 'EXISTS', count: 'MOST' },
    ]) {
      const parsed = ConditionSchema.safeParse({
        about: 'node',
        rules: [{ type: 'edge', id: testId('rule'), options }],
      });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.path.slice(0, 2)).toEqual(['rules', 0]);
    }
  });
});
