import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import { collectEntityAttributeReferences } from '../../../utils/collectEntityAttributeReferences.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor } from '../dynamic-values.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

type Fields = Record<string, unknown>;

type CensusType = 'DyadCensus' | 'TieStrengthCensus' | 'OneToManyDyadCensus';

const CENSUS_FIELDS: Record<CensusType, Fields> = {
  DyadCensus: {},
  TieStrengthCensus: {},
  OneToManyDyadCensus: {},
};

const PROMPT_FIELDS: Record<CensusType, Fields> = {
  DyadCensus: {},
  TieStrengthCensus: {
    edgeVariable: 'closeness',
    negativeLabel: localized('Not close'),
  },
  OneToManyDyadCensus: {},
};

// The base protocol's name generator followed by a census of `stageType`,
// asking `prompts` about the `knows` edge type with the given settings, and
// with the given stage `conditions` and `functions`. Each prompt asks about `types` unless
// its settings say otherwise: a Dyad Census or Tie Strength Census prompt as
// its node types, and a One-to-Many prompt as its focal and listed types.
const NICKNAME = testVariableId('nickname');

const censusProtocol = ({
  stageType,
  types = ['person', 'colleague'],
  prompts = [{}],
  knows = {},
  conditions,
  functions,
}: {
  stageType: CensusType;
  types?: string[];
  prompts?: Fields[];
  knows?: Fields;
  conditions?: Fields;
  functions?: Fields;
}) => {
  const base = createBaseProtocol();
  const [nameGenerator] = base.stages;
  return withFinishStage({
    ...base,
    codebook: {
      ...base.codebook,
      node: {
        ...base.codebook.node,
        person: {
          ...base.codebook.node.person,
          variables: {
            ...base.codebook.node.person.variables,
            [NICKNAME]: { name: 'Nickname', type: 'text' },
          },
        },
        place: {
          ...base.codebook.node.colleague,
          name: 'Place',
          variables: {},
        },
      },
      edge: {
        ...base.codebook.edge,
        knows: { ...base.codebook.edge.knows, ...knows },
      },
    },
    stages: [
      nameGenerator,
      {
        id: testId('census'),
        type: stageType,
        label: 'Census',
        ...CENSUS_FIELDS[stageType],
        ...(conditions !== undefined && { conditions }),
        ...(functions !== undefined && { functions }),
        prompts: prompts.map((fields, index) => ({
          id: testId(`census prompt ${index}`),
          text: localized(`Prompt ${index}`),
          createEdge: 'knows',
          ...(stageType === 'OneToManyDyadCensus'
            ? { focalTypes: types, listedTypes: types }
            : { nodeTypes: types }),
          ...PROMPT_FIELDS[stageType],
          ...fields,
        })),
      },
    ],
  });
};

const issuesOf = (input: Parameters<typeof censusProtocol>[0]) =>
  parseIssues(ProtocolSchemaV9.safeParse(censusProtocol(input)));

const sortRule = (type: string, property: string) => ({
  id: testId(`sort ${type} ${property}`),
  type,
  property,
  direction: 'asc',
});

const nodeTypeRule = (order: string[]) => ({
  id: testId(`sort node type ${order.join(' ')}`),
  contextual: 'nodeType',
  order,
});

const PERSON_TO_VENUE = {
  directed: true,
  endpointRules: [{ sourceType: 'person', targetType: 'venue' }],
};

const conditionId = testId('census condition');
const conditionName = `condition_${conditionId.replaceAll('-', '_')}`;
const textWithCondition = localized(
  `{${conditionName}, select, true {Yes} other {No}}`,
);

describe('a census prompt about several node types', () => {
  it.each<CensusType>([
    'DyadCensus',
    'TieStrengthCensus',
    'OneToManyDyadCensus',
  ])(
    'accepts a %s about two types with a directed, rule-restricted edge type',
    (stageType) => {
      expect(
        issuesOf({
          stageType,
          // Edges go from a person to a colleague only, so each person is
          // asked about colleagues.
          ...(stageType === 'OneToManyDyadCensus' && {
            prompts: [{ focalTypes: ['person'], listedTypes: ['colleague'] }],
          }),
          knows: {
            directed: true,
            endpointRules: [{ sourceType: 'person', targetType: 'colleague' }],
          },
        }),
      ).toEqual([]);
    },
  );

  const noPairIssue = {
    path: 'stages.1.prompts.0.createEdge',
    code: 'custom',
    message:
      'Edge type "Knows" cannot connect any two of the node types of this prompt. Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "Knows".',
  };

  it('rejects a dyad prompt whose edge type allows no pair', () => {
    expect(
      issuesOf({ stageType: 'DyadCensus', knows: PERSON_TO_VENUE }),
    ).toContainEqual(noPairIssue);
    expect(
      issuesOf({
        stageType: 'DyadCensus',
        knows: {
          endpointRules: [{ sourceType: 'person', targetType: 'colleague' }],
        },
      }),
    ).toEqual([]);
  });

  it('rejects a Tie Strength prompt whose edge type allows no pair', () => {
    expect(
      issuesOf({ stageType: 'TieStrengthCensus', knows: PERSON_TO_VENUE }),
    ).toContainEqual(noPairIssue);
    // On a prompt about one node type, the message names that type.
    expect(
      issuesOf({
        stageType: 'TieStrengthCensus',
        types: ['person'],
        knows: PERSON_TO_VENUE,
      }),
    ).toContainEqual({
      ...noPairIssue,
      message:
        'Edge type "Knows" cannot connect two nodes of type "Person". Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "Knows".',
    });
  });

  it('judges each prompt by its own node types', () => {
    // Edges go from a person to a colleague only: a prompt about people and
    // colleagues has pairs to ask about, and a prompt about people alone has
    // none.
    const issues = issuesOf({
      stageType: 'DyadCensus',
      prompts: [{}, { nodeTypes: ['person'] }],
      knows: {
        directed: true,
        endpointRules: [{ sourceType: 'person', targetType: 'colleague' }],
      },
    });
    expect(issues).toEqual([
      {
        ...noPairIssue,
        path: 'stages.1.prompts.1.createEdge',
        message:
          'Edge type "Knows" cannot connect two nodes of type "Person". Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "Knows".',
      },
    ]);
  });

  it('rejects a node type that the codebook does not define, or that a prompt names twice', () => {
    expect(
      issuesOf({
        stageType: 'DyadCensus',
        prompts: [{ nodeTypes: ['person', 'no-such-type', 'person'] }],
      }),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.nodeTypes.1',
        code: 'custom',
        message:
          'Node type "no-such-type" is not defined in the codebook. Remove it from the node types of this prompt.',
      },
      {
        path: 'stages.1.prompts.0.nodeTypes.2',
        code: 'custom',
        message: 'Node type "Person" is listed more than once.',
      },
    ]);
  });

  it('requires a Dyad Census and Tie Strength Census prompt to name a node type', () => {
    for (const stageType of ['DyadCensus', 'TieStrengthCensus'] as const) {
      for (const nodeTypes of [undefined, []]) {
        expect(
          issuesOf({ stageType, prompts: [{ nodeTypes }] }).map(
            ({ path }) => path,
          ),
        ).toContain('stages.1.prompts.0.nodeTypes');
      }
    }
  });

  it('rejects a One-to-Many prompt whose edge type allows no pair', () => {
    const oneToManyNoPair = {
      ...noPairIssue,
      message:
        'Edge type "Knows" cannot connect a node of any of the focal node types to a node of any of the listed node types. Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "Knows".',
    };
    expect(
      issuesOf({ stageType: 'OneToManyDyadCensus', knows: PERSON_TO_VENUE }),
    ).toContainEqual(oneToManyNoPair);
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        types: ['person'],
        knows: PERSON_TO_VENUE,
      }),
    ).toContainEqual(oneToManyNoPair);
    // A type paired with itself counts, since the stage has two nodes of it.
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        types: ['person'],
        knows: {
          endpointRules: [{ sourceType: 'person', targetType: 'person' }],
        },
      }),
    ).toEqual([]);
  });

  it('rejects focalRole on a prompt whose edge type is undirected', () => {
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [{ focalRole: 'target' }],
      }),
    ).toEqual([
      {
        code: 'custom',
        message:
          'Edge type "Knows" is undirected, so its edges have no target and the focal node cannot be the target. Remove the focal role from this prompt, or make edge type "Knows" directed.',
        path: 'stages.1.prompts.0.focalRole',
      },
    ]);
  });

  it('accepts focalRole on a directed edge type, and removeAfterConsideration where it changes nothing', () => {
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        types: ['person', 'colleague'],
        prompts: [
          {
            focalTypes: ['person'],
            listedTypes: ['colleague'],
            removeAfterConsideration: true,
          },
        ],
      }),
    ).toEqual([]);
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [{ focalRole: 'target', removeAfterConsideration: false }],
        knows: { directed: true },
      }),
    ).toEqual([]);
  });

  it('rejects a One-to-Many sort rule that does not follow the prompt types', () => {
    const issues = issuesOf({
      stageType: 'OneToManyDyadCensus',
      types: ['person'],
      prompts: [
        {
          bucketSortOrder: [
            sortRule('colleague', 'department'),
            nodeTypeRule(['person']),
          ],
          binSortOrder: [
            sortRule('colleague', 'colleagueName'),
            nodeTypeRule(['person']),
          ],
        },
      ],
    });
    for (const [rulesKey, side] of [
      ['bucketSortOrder', 'focal'],
      ['binSortOrder', 'listed'],
    ]) {
      expect(issues).toContainEqual({
        path: `stages.1.prompts.0.${rulesKey}.0.type`,
        code: 'custom',
        message: `A sort rule is about node type "Colleague", which is not one of the ${side} node types of this prompt.`,
      });
      expect(issues).toContainEqual({
        path: `stages.1.prompts.0.${rulesKey}.1.contextual`,
        code: 'custom',
        message:
          'This sort rule is by node type, but the list that it sorts has only one node type. Remove this rule.',
      });
    }
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [
          {
            bucketSortOrder: [
              nodeTypeRule(['colleague', 'person']),
              sortRule('colleague', 'department'),
            ],
            binSortOrder: [sortRule('person', 'age'), nodeTypeRule(['person'])],
          },
        ],
      }),
    ).toEqual([]);
  });

  // A sort rule's attribute is not checked for existence (it may have been
  // deleted), so what a two-type stage must not lose is the row's own type:
  // each rule's attribute is judged against the type its row names, and a row
  // about a type that the prompt does not ask about is refused.
  it('rejects an unknown variable on every per-type row of a two-type One-to-Many', () => {
    const protocol = censusProtocol({
      stageType: 'OneToManyDyadCensus',
      prompts: [
        {
          bucketSortOrder: [
            sortRule('person', 'age'),
            sortRule('colleague', 'department'),
          ],
          binSortOrder: [
            sortRule('person', 'name'),
            sortRule('colleague', 'colleagueName'),
          ],
        },
      ],
    });
    const subjects = collectEntityAttributeReferences(protocol)
      .filter((hit) => hit.path.includes('prompts'))
      .map((hit) => [hit.path.join('.'), hit.subject]);
    expect(subjects).toEqual([
      [
        'stages.1.prompts.0.bucketSortOrder.0.property',
        { entity: 'node', type: testTypeId('person') },
      ],
      [
        'stages.1.prompts.0.bucketSortOrder.1.property',
        { entity: 'node', type: testTypeId('colleague') },
      ],
      [
        'stages.1.prompts.0.binSortOrder.0.property',
        { entity: 'node', type: testTypeId('person') },
      ],
      [
        'stages.1.prompts.0.binSortOrder.1.property',
        { entity: 'node', type: testTypeId('colleague') },
      ],
    ]);
    const paths = issuesOf({
      stageType: 'OneToManyDyadCensus',
      prompts: [
        {
          bucketSortOrder: [sortRule('no-such-type', 'age')],
          binSortOrder: [sortRule('no-such-type', 'age')],
        },
      ],
    }).map(({ path }) => path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'stages.1.prompts.0.bucketSortOrder.0.type',
        'stages.1.prompts.0.binSortOrder.0.type',
      ]),
    );
  });

  it('rejects an attribute in dyadSource piped text on a two-type census', () => {
    const name = dynamicValueNameFor({
      kind: 'attribute',
      role: 'dyadSource',
      variableId: NICKNAME,
    });
    const prompts = [{ text: localized(`Does {${name}} know them?`) }];
    expect(issuesOf({ stageType: 'DyadCensus', prompts })).toContainEqual({
      path: 'stages.1.prompts.0.text.en',
      code: 'custom',
      message:
        'This wording cannot use an attribute of the first node of the pair, because this prompt asks about several node types, so none of the attributes of the first node of the pair can be shown.',
    });
    // Each prompt is judged by its own node types.
    expect(
      issuesOf({
        stageType: 'DyadCensus',
        prompts: [{}, { ...prompts[0], nodeTypes: ['person'] }],
      }).map(({ message }) => message),
    ).not.toContainEqual(expect.stringContaining('several node types'));
    expect(
      issuesOf({ stageType: 'DyadCensus', types: ['person'], prompts }).map(
        ({ message }) => message,
      ),
    ).not.toContainEqual(expect.stringContaining('several node types'));
    const label = dynamicValueNameFor({ kind: 'label', role: 'dyadSource' });
    expect(
      issuesOf({
        stageType: 'DyadCensus',
        prompts: [{ text: localized(`Does {${label}} know them?`) }],
      }),
    ).toEqual([]);
  });

  it('rejects a node rule in a condition about dyadSource on a two-type census', () => {
    const conditions = {
      [conditionId]: {
        about: 'dyadSource',
        rules: [
          {
            id: testId('census rule'),
            type: 'node',
            options: { type: 'person', attribute: 'age', operator: 'EXISTS' },
          },
        ],
      },
    };
    const prompts = [{ text: textWithCondition }];
    expect(
      issuesOf({ stageType: 'DyadCensus', prompts, conditions }),
    ).toContainEqual({
      path: `stages.1.conditions.${conditionId}.rules.0.type`,
      code: 'custom',
      message:
        'A condition about a node of a census pair cannot test its attributes when the stage has several node types.',
    });
    expect(
      issuesOf({
        stageType: 'DyadCensus',
        types: ['person'],
        prompts,
        conditions,
      }),
    ).toEqual([]);
  });

  it('accepts a condition by the number of edges of the focal node on a two-type census', () => {
    const NUMBER_OF_EDGES = testId('number of edges');
    const functions = {
      [NUMBER_OF_EDGES]: {
        function: 'numberOfEdges',
        about: 'focal',
        edgeType: testTypeId('knows'),
      },
    };
    const conditions = {
      [conditionId]: {
        rules: [
          {
            id: testId('census rule'),
            type: 'function',
            options: {
              function: NUMBER_OF_EDGES,
              operator: 'GREATER_THAN',
              value: 1,
            },
          },
        ],
      },
    };
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [{ text: textWithCondition }],
        conditions,
        functions,
      }),
    ).toEqual([]);
  });

  it('rejects a node rule in a condition about focal on a two-type census', () => {
    const conditions = {
      [conditionId]: {
        about: 'focal',
        rules: [
          {
            id: testId('census rule'),
            type: 'node',
            options: { type: 'person', attribute: 'age', operator: 'EXISTS' },
          },
        ],
      },
    };
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [{ text: textWithCondition }],
        conditions,
      }),
    ).toContainEqual({
      path: `stages.1.conditions.${conditionId}.rules.0.type`,
      code: 'custom',
      message:
        'A condition about the focal node cannot test its attributes when the stage has several node types.',
    });
  });
});

describe('the focal and listed node types of a One-to-Many prompt', () => {
  const PERSON_TO_COLLEAGUE = {
    directed: true,
    endpointRules: [{ sourceType: 'person', targetType: 'colleague' }],
  };
  const PERSON_WITH_PERSON = {
    endpointRules: [{ sourceType: 'person', targetType: 'person' }],
  };
  const oneToMany = (
    prompt: Fields,
    knows: Fields = {},
    types: string[] = ['person', 'colleague'],
  ) =>
    issuesOf({
      stageType: 'OneToManyDyadCensus',
      types,
      prompts: [prompt],
      knows,
    });

  it('requires both lists, each with at least one node type', () => {
    const paths = (prompt: Fields) => oneToMany(prompt).map(({ path }) => path);
    expect(paths({ focalTypes: undefined, listedTypes: undefined })).toEqual(
      expect.arrayContaining([
        'stages.1.prompts.0.focalTypes',
        'stages.1.prompts.0.listedTypes',
      ]),
    );
    expect(paths({ focalTypes: [], listedTypes: [] })).toEqual(
      expect.arrayContaining([
        'stages.1.prompts.0.focalTypes',
        'stages.1.prompts.0.listedTypes',
      ]),
    );
  });

  it('accepts focal and listed node types that the edge type connects', () => {
    expect(oneToMany({})).toEqual([]);
    expect(
      oneToMany(
        { focalTypes: ['person'], listedTypes: ['person'] },
        PERSON_WITH_PERSON,
      ),
    ).toEqual([]);
    expect(
      oneToMany({ focalTypes: ['colleague'], listedTypes: ['person'] }),
    ).toEqual([]);
  });

  it('rejects a focal or listed node type that the codebook does not define', () => {
    const issues = oneToMany({
      focalTypes: ['person', 'no-such-type'],
      listedTypes: ['no-such-type'],
    });
    expect(issues).toContainEqual({
      path: 'stages.1.prompts.0.focalTypes.1',
      code: 'custom',
      message:
        'Focal node type "no-such-type" is not defined in the codebook. Remove it from the focal node types.',
    });
    expect(issues).toContainEqual({
      path: 'stages.1.prompts.0.listedTypes.0',
      code: 'custom',
      message:
        'Listed node type "no-such-type" is not defined in the codebook. Remove it from the listed node types.',
    });
    // With no listed type in the codebook, the person has nothing to be
    // connected to, which the issue above already explains.
    expect(issues).toHaveLength(2);
  });

  it('accepts focal and listed node types that no other prompt of the stage names', () => {
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        types: ['person'],
        prompts: [
          {},
          { focalTypes: ['colleague'], listedTypes: ['colleague'] },
        ],
      }),
    ).toEqual([]);
  });

  it('rejects a focal or listed node type named twice', () => {
    const issues = oneToMany({
      focalTypes: ['person', 'person'],
      listedTypes: ['colleague', 'colleague'],
    });
    expect(issues).toEqual([
      {
        path: 'stages.1.prompts.0.focalTypes.1',
        code: 'custom',
        message:
          'Focal node type "Person" appears more than once in the focal node types. Remove the repeated entry.',
      },
      {
        path: 'stages.1.prompts.0.listedTypes.1',
        code: 'custom',
        message:
          'Listed node type "Colleague" appears more than once in the listed node types. Remove the repeated entry.',
      },
    ]);
  });

  it('rejects a focal node type that the edge type connects to no listed node type', () => {
    expect(
      oneToMany(
        { focalTypes: ['person', 'colleague'], listedTypes: ['person'] },
        PERSON_WITH_PERSON,
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.focalTypes.1',
        code: 'custom',
        message:
          'Edge type "Knows" cannot connect a node of type "Colleague" to a node of any of the listed node types, so nodes of type "Colleague" would have no nodes to be asked about. Remove "Colleague" from the focal node types, add to the listed node types a node type that it can be connected to, or change the allowed connections of edge type "Knows".',
      },
    ]);
  });

  it('rejects a listed node type that the edge type connects to no focal node type', () => {
    expect(
      oneToMany(
        { focalTypes: ['person'], listedTypes: ['person', 'colleague'] },
        PERSON_WITH_PERSON,
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.listedTypes.1',
        code: 'custom',
        message:
          'Edge type "Knows" cannot connect a node of type "Colleague" to a node of any of the focal node types, so nodes of type "Colleague" would never be listed. Remove "Colleague" from the listed node types, add to the focal node types a node type that it can be connected to, or change the allowed connections of edge type "Knows".',
      },
    ]);
  });

  it('puts every focal node at the end of the edge that the prompt names', () => {
    // Edges go from a person to a colleague only.
    expect(
      oneToMany(
        { focalTypes: ['person'], listedTypes: ['colleague'] },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([]);
    expect(
      oneToMany(
        {
          focalTypes: ['colleague'],
          listedTypes: ['person'],
          focalRole: 'target',
        },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([]);
    expect(
      oneToMany(
        { focalTypes: ['person', 'colleague'], listedTypes: ['colleague'] },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.focalTypes.1',
        code: 'custom',
        message:
          'Edge type "Knows" does not allow an edge from a node of type "Colleague" to a node of any of the listed node types, so nodes of type "Colleague" would have no nodes to be asked about. Remove "Colleague" from the focal node types, add to the listed node types a node type that it can be connected to, or change the allowed connections of edge type "Knows".',
      },
    ]);
    expect(
      oneToMany(
        {
          focalTypes: ['person'],
          listedTypes: ['colleague'],
          focalRole: 'target',
        },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.createEdge',
        code: 'custom',
        message:
          'Edge type "Knows" cannot connect a node of any of the focal node types to a node of any of the listed node types. Choose another edge type, change the node types of this prompt, or change the allowed connections of edge type "Knows".',
      },
    ]);
  });

  it('judges no node type on a prompt whose edge type allows no pair', () => {
    expect(
      oneToMany({ focalTypes: ['person'] }, PERSON_TO_VENUE)
        .map(({ path }) => path)
        .filter((path) => path.startsWith('stages.')),
    ).toEqual(['stages.1.prompts.0.createEdge']);
  });

  it('sorts the focal nodes by focal node types and the listed nodes by listed node types', () => {
    const issues = oneToMany({
      focalTypes: ['person', 'place'],
      listedTypes: ['colleague', 'place'],
      bucketSortOrder: [
        sortRule('colleague', 'department'),
        nodeTypeRule(['person', 'colleague']),
      ],
      binSortOrder: [sortRule('person', 'age'), nodeTypeRule(['colleague'])],
    });
    expect(issues).toEqual([
      {
        path: 'stages.1.prompts.0.binSortOrder.0.type',
        code: 'custom',
        message:
          'A sort rule is about node type "Person", which is not one of the listed node types of this prompt.',
      },
      {
        path: 'stages.1.prompts.0.bucketSortOrder.0.type',
        code: 'custom',
        message:
          'A sort rule is about node type "Colleague", which is not one of the focal node types of this prompt.',
      },
      {
        path: 'stages.1.prompts.0.bucketSortOrder.1.order.1',
        code: 'custom',
        message:
          'A sort rule lists node type "Colleague", which is not one of the focal node types of this prompt.',
      },
    ]);
  });
});
