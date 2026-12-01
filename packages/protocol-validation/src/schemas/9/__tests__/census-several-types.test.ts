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
import { NODE_TYPE_SORT_KEY } from '../filters/sort.ts';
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

// The base protocol's name generator followed by a census of `stageType`
// about `types`, asking `prompts` about the `knows` edge type with the given
// settings, and with the given stage `conditions`.
const NICKNAME = testVariableId('nickname');

const censusProtocol = ({
  stageType,
  types = ['person', 'colleague'],
  prompts = [{}],
  knows = {},
  conditions,
}: {
  stageType: CensusType;
  types?: string[];
  prompts?: Fields[];
  knows?: Fields;
  conditions?: Fields;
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
        label: localized('Census'),
        subject: { entity: 'node', types },
        ...CENSUS_FIELDS[stageType],
        ...(conditions !== undefined && { conditions }),
        prompts: prompts.map((fields, index) => ({
          id: testId(`census prompt ${index}`),
          text: localized(`Prompt ${index}`),
          createEdge: 'knows',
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
  property: NODE_TYPE_SORT_KEY,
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

describe('a census showing several node types', () => {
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
          // A colleague has nobody to be asked about as the source of these
          // edges, so it cannot take a turn as the focal node.
          ...(stageType === 'OneToManyDyadCensus' && {
            prompts: [{ focalTypes: ['person'] }],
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
      'Edge type "Knows" cannot connect any two of the node types shown on this stage. Choose another edge type, or change the allowed connections of edge type "Knows".',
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
  });

  it('rejects a One-to-Many prompt whose edge type allows no pair', () => {
    expect(
      issuesOf({ stageType: 'OneToManyDyadCensus', knows: PERSON_TO_VENUE }),
    ).toContainEqual(noPairIssue);
    // On a stage with one node type, the message names that type.
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        types: ['person'],
        knows: PERSON_TO_VENUE,
      }),
    ).toContainEqual({
      ...noPairIssue,
      message:
        'Edge type "Knows" cannot connect two nodes of type "Person". Choose another edge type, or change the allowed connections of edge type "Knows".',
    });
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

  it('accepts focalRole and removeAfterConsideration where they change nothing', () => {
    expect(
      issuesOf({
        stageType: 'OneToManyDyadCensus',
        prompts: [{ focalRole: 'target', removeAfterConsideration: true }],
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

  it('rejects a One-to-Many sort rule that does not follow the stage types', () => {
    const issues = issuesOf({
      stageType: 'OneToManyDyadCensus',
      types: ['person'],
      prompts: [
        {
          bucketSortOrder: [
            sortRule('colleague', 'department'),
            nodeTypeRule(['person', 'person']),
          ],
          binSortOrder: [
            sortRule('colleague', 'colleagueName'),
            nodeTypeRule(['person', 'person']),
          ],
        },
      ],
    });
    for (const rulesKey of ['bucketSortOrder', 'binSortOrder']) {
      expect(issues).toContainEqual({
        path: `stages.1.prompts.0.${rulesKey}.0.type`,
        code: 'custom',
        message:
          'A sort rule is about node type "Colleague", which this stage does not show.',
      });
      expect(issues).toContainEqual({
        path: `stages.1.prompts.0.${rulesKey}.1.order.1`,
        code: 'custom',
        message: 'A sort rule lists node type "Person" more than once.',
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

  // A sort rule's attribute is not checked for existence (a node may not
  // have it yet, and `*` sorts by nomination order), so what a two-type stage
  // must not lose is the row's own type: each rule's attribute is judged
  // against the type its row names, and a row about a type the stage does not
  // show is refused.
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
        'This text cannot use an attribute of the first node of the pair, because this stage shows several node types, so only the label of the first node of the pair can be shown.',
    });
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

  it('accepts an edge-count condition about focal on a two-type census', () => {
    const conditions = {
      [conditionId]: {
        about: 'focal',
        rules: [
          {
            id: testId('census rule'),
            type: 'edge',
            options: { type: 'knows', count: 'GREATER_THAN', value: 1 },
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

describe('the focal node types of a One-to-Many prompt', () => {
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

  it('makes every node type of the stage focal when the prompt names none', () => {
    expect(oneToMany({})).toEqual([]);
    expect(oneToMany({}, PERSON_WITH_PERSON)).toContainEqual({
      path: 'stages.1.prompts.0.createEdge',
      code: 'custom',
      message:
        'Edge type "Knows" cannot connect a node of type "Colleague" to a node of any type shown on this stage, so nodes of type "Colleague" would have no nodes to be asked about. Remove "Colleague" from the focal node types, or change the allowed connections of edge type "Knows".',
    });
  });

  it('accepts focal node types that each have a node type to be asked about', () => {
    expect(oneToMany({ focalTypes: ['person'] }, PERSON_WITH_PERSON)).toEqual(
      [],
    );
    expect(oneToMany({ focalTypes: ['colleague', 'person'] })).toEqual([]);
  });

  it('rejects a focal node type that the stage does not show', () => {
    expect(
      oneToMany({ focalTypes: ['person', 'colleague'] }, {}, ['person']),
    ).toContainEqual({
      path: 'stages.1.prompts.0.focalTypes.1',
      code: 'custom',
      message:
        'Focal node type "Colleague" is not one of the node types shown on this stage. Remove it from the focal node types, or add it to the stage.',
    });
  });

  it('rejects a focal node type listed twice', () => {
    expect(oneToMany({ focalTypes: ['person', 'person'] })).toContainEqual({
      path: 'stages.1.prompts.0.focalTypes.1',
      code: 'custom',
      message:
        'Focal node type "Person" appears more than once in the focal node types. Remove the repeated entry.',
    });
  });

  it('rejects an empty list of focal node types', () => {
    expect(
      oneToMany({ focalTypes: [] }).map(({ path }) => path),
    ).toContainEqual('stages.1.prompts.0.focalTypes');
  });

  it('rejects a focal node type that the edge type connects to nothing', () => {
    expect(
      oneToMany({ focalTypes: ['person', 'colleague'] }, PERSON_WITH_PERSON),
    ).toEqual([
      {
        path: 'stages.1.prompts.0.focalTypes.1',
        code: 'custom',
        message:
          'Edge type "Knows" cannot connect a node of type "Colleague" to a node of any type shown on this stage, so nodes of type "Colleague" would have no nodes to be asked about. Remove "Colleague" from the focal node types, or change the allowed connections of edge type "Knows".',
      },
    ]);
  });

  it('infers the end of the edge that each focal node type is on', () => {
    // Edges go from a person to a colleague only, so a person is the source
    // of its edges and a colleague the target, whatever the prompt stores.
    expect(
      oneToMany({ focalTypes: ['person', 'colleague'] }, PERSON_TO_COLLEAGUE),
    ).toEqual([]);
    expect(
      oneToMany(
        { focalTypes: ['person'], focalRole: 'target' },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([]);
    expect(
      oneToMany(
        { focalTypes: ['colleague'], focalRole: 'target' },
        PERSON_TO_COLLEAGUE,
      ),
    ).toEqual([]);
  });

  it('judges no focal node type on a prompt whose edge type allows no pair', () => {
    expect(
      oneToMany({ focalTypes: ['person'] }, PERSON_TO_VENUE)
        .map(({ path }) => path)
        .filter((path) => path.startsWith('stages.')),
    ).toEqual(['stages.1.prompts.0.createEdge']);
  });
});
