import { describe, expect, it } from 'vitest';

import { isRecord } from '@codaco/shared-consts';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { FUNCTION_KINDS } from '../functions.ts';
import { sortSiteAllowsFunction, stageSortRulesOf } from '../sort-sites.ts';
import {
  KNOWS,
  problemsOf,
  protocolWithDefinitions,
  sumOf,
} from './codebookFixtures.ts';

type Fields = Readonly<Record<string, unknown>>;

const base = createBaseProtocol();
const [NAME_GENERATOR, SOCIOGRAM] = base.stages;

const node = (variable: string) =>
  attributeName('node', testVariableId(variable));

const ORDER = testId('existing order');
const OTHER = testId('other function');
const EXISTING_ORDER = { function: 'existingOrder', about: 'node' };

const PROTOCOL_NAME = dynamicValueNameFor({
  kind: 'intrinsic',
  name: 'protocolName',
});

const rule = (fields: Fields) => ({
  id: testId('the sort rule'),
  direction: 'asc',
  ...fields,
});
const byOrder = rule({ function: ORDER });
const byOther = rule({ function: OTHER });

const HAS_SECRET = testId('has secret');
/** The dynamic attributes of each owner, by a name that says what they are. */
const DYNAMIC = {
  text: testId('person text'),
  number: testId('person number'),
  boolean: testId('person boolean'),
  date: testId('person date'),
  categorical: testId('person categorical'),
  secret: testId('person secret'),
  ofColleague: testId('colleague number'),
  ofEdge: testId('edge number'),
  ofEgo: testId('ego number'),
  ofInterview: testId('interview number'),
};

const fixed = (name: string) => ({
  name,
  type: 'number',
  value: { number: 1 },
});

const person = {
  variables: {
    ...base.codebook.node.person.variables,
    born: { name: 'Born', type: 'datetime' },
    trusted: { name: 'Trusted', type: 'boolean' },
    secret: { name: 'Secret', type: 'text', encrypted: true },
  },
  conditions: {
    [HAS_SECRET]: {
      about: 'node',
      rules: [
        {
          type: 'node',
          id: testId('has secret rule'),
          options: { type: 'person', attribute: 'secret', operator: 'EXISTS' },
        },
      ],
    },
  },
  dynamicAttributes: {
    [DYNAMIC.text]: {
      name: 'As text',
      type: 'text',
      value: { value: node('name') },
    },
    [DYNAMIC.number]: {
      name: 'As number',
      type: 'number',
      value: { value: node('age') },
    },
    // It tests only whether the encrypted attribute was answered.
    [DYNAMIC.boolean]: {
      name: 'As Boolean',
      type: 'boolean',
      conditionId: HAS_SECRET,
    },
    [DYNAMIC.date]: {
      name: 'As date',
      type: 'datetime',
      value: { value: node('born') },
    },
    [DYNAMIC.categorical]: {
      name: 'As option',
      type: 'categorical',
      options: [
        { id: testId('yes'), value: 'yes', label: localized('Yes') },
        { id: testId('no'), value: 'no', label: localized('No') },
      ],
      value: {
        cases: [
          {
            conditionId: HAS_SECRET,
            when: 'met',
            value: { option: testId('yes') },
          },
        ],
      },
    },
    [DYNAMIC.secret]: {
      name: 'Whispered',
      type: 'text',
      value: { value: node('secret') },
    },
  },
};

/** Four stages that sort nodes, and one that sorts the rows of a data file. */
const STAGES = {
  Sociogram: {
    stage: (rules: readonly Fields[]) => ({
      ...SOCIOGRAM,
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        { id: testId('p'), text: localized('Place'), sortOrder: rules },
      ],
    }),
    path: 'stages.0.prompts.0.sortOrder',
    typed: true,
  },
  OrdinalBin: {
    stage: (rules: readonly Fields[]) => ({
      id: testId('ordinal'),
      type: 'OrdinalBin',
      label: 'Ordinal',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: testId('p'),
          text: localized('Place'),
          variable: 'strength',
          color: 'ord-color-seq-1',
          bucketSortOrder: rules,
        },
      ],
    }),
    path: 'stages.0.prompts.0.bucketSortOrder',
    typed: false,
  },
  CategoricalBin: {
    stage: (rules: readonly Fields[]) => ({
      id: testId('categorical'),
      type: 'CategoricalBin',
      label: 'Categorical',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: testId('p'),
          text: localized('Place'),
          variable: 'category',
          binSortOrder: rules,
        },
      ],
    }),
    path: 'stages.0.prompts.0.binSortOrder',
    typed: false,
  },
  OneToManyDyadCensus: {
    stage: (rules: readonly Fields[]) => ({
      id: testId('census'),
      type: 'OneToManyDyadCensus',
      label: 'Census',
      prompts: [
        {
          id: testId('p'),
          text: localized('Choose'),
          createEdge: 'knows',
          focalTypes: ['person'],
          listedTypes: ['person'],
          binSortOrder: rules,
        },
      ],
    }),
    path: 'stages.0.prompts.0.binSortOrder',
    typed: true,
  },
  NameGeneratorRoster: {
    stage: (rules: readonly Fields[]) => ({
      id: testId('roster'),
      type: 'NameGeneratorRoster',
      label: 'Roster',
      subject: { entity: 'node', types: ['person'] },
      dataSource: 'people',
      columnMapping: [{ column: 'Name', variable: 'name' }],
      sortOptions: { sortOrder: rules },
      prompts: [{ id: testId('p'), text: localized('Who?') }],
      behaviours: {},
    }),
    path: 'stages.0.sortOptions.sortOrder',
    typed: false,
  },
} as const;

type StageType = keyof typeof STAGES;
const NODE_STAGES = [
  'Sociogram',
  'OrdinalBin',
  'CategoricalBin',
  'OneToManyDyadCensus',
] as const satisfies readonly StageType[];

const protocolWith = (stage: Fields) => ({
  ...protocolWithDefinitions({
    person,
    knows: { dynamicAttributes: { [DYNAMIC.ofEdge]: fixed('Of edge') } },
    ego: { dynamicAttributes: { [DYNAMIC.ofEgo]: fixed('Of ego') } },
    interview: {
      dynamicAttributes: { [DYNAMIC.ofInterview]: fixed('Of interview') },
    },
    stages: [stage],
  }),
  assetManifest: {
    people: {
      id: 'people',
      type: 'network',
      name: 'People',
      source: 'people.csv',
    },
  },
});

/** The problems of a stage of `type` that sorts by `rules`. */
const problemsWith = (
  type: StageType,
  rules: readonly Fields[],
  functions: Fields = {},
  extra: Fields = {},
) =>
  problemsOf(
    protocolWith({ ...STAGES[type].stage(rules), functions, ...extra }),
  );

/** A rule on a stage of `type` that sorts by `property` of a person. */
const byProperty = (type: StageType, property: string) =>
  rule({ ...(STAGES[type].typed && { type: 'person' }), property });

describe('a sort rule by Existing order', () => {
  it.each(Object.keys(STAGES) as StageType[])('is accepted on a %s', (type) => {
    expect(problemsWith(type, [byOrder], { [ORDER]: EXISTING_ORDER })).toEqual(
      [],
    );
    expect(
      problemsWith(type, [{ ...byOrder, direction: 'desc' }], {
        [ORDER]: EXISTING_ORDER,
      }),
    ).toEqual([]);
  });

  it.each(Object.keys(STAGES) as StageType[])(
    'names nothing but the function and a direction on a %s',
    (type) => {
      const { direction: _direction, ...undirected } = byOrder;
      for (const refused of [
        { ...byOrder, type: 'person' },
        { ...byOrder, property: 'name' },
        { ...byOrder, order: ['a'] },
        { ...undirected, order: ['a'] },
        undirected,
      ]) {
        expect(
          problemsWith(type, [refused], { [ORDER]: EXISTING_ORDER }).map(
            ({ path }) => path,
          ),
        ).toEqual([`${STAGES[type].path}.0`]);
      }
    },
  );

  it.each(Object.keys(STAGES) as StageType[])(
    'takes the place of the property "*" on a %s',
    (type) => {
      const message =
        'A sort rule cannot use "*". To sort by the order in which the nodes were added, or by the order of the rows in a data file, use the function "Existing order".';
      expect(
        problemsWith(type, [rule({ property: '*' })]).map(
          (problem) => problem.message,
        ),
      ).toContain(message);
      expect(
        problemsWith(type, [byProperty(type, '*')]).map(
          (problem) => problem.message,
        ),
      ).toContain(message);
    },
  );

  it('is refused about another node than the one that is sorted', () => {
    for (const type of ['OrdinalBin', 'NameGeneratorRoster'] as const) {
      expect(
        problemsWith(type, [byOrder], {
          [ORDER]: { ...EXISTING_ORDER, about: 'dyadSource' },
        }),
      ).toEqual([
        {
          path: `${STAGES[type].path}.0.function`,
          message:
            'A sort rule can use only a function that reads a value of the node that is sorted, and otherwise only values of the ego or of the interview. This is not true of the "Existing order" function in this sort rule.',
        },
      ]);
    }
  });
});

describe('a sort rule by a function', () => {
  it.each([
    ['Node number', { function: 'nodeNumber', about: 'node' }],
    ['Number of edges', { function: 'numberOfEdges', about: 'node' }],
    [
      'Number of edges, of one type',
      { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
    ],
    [
      'Find attribute',
      { function: 'findAttribute', about: 'node', search: { text: 'age n' } },
    ],
    [
      'First letters',
      {
        function: 'firstLetters',
        from: { value: node('name') },
        count: { number: 1 },
      },
    ],
    ['Initials', { function: 'initials', from: { value: node('name') } }],
    ['Add', sumOf(node('age'))],
    [
      'Add, of a dynamic attribute',
      sumOf(dynamicAttributeName('node', DYNAMIC.number)),
    ],
    [
      'Add, with the ego and the interview',
      sumOf(
        node('age'),
        attributeName('ego', testVariableId('egoAge')),
        interviewDynamicAttributeName(DYNAMIC.ofInterview),
      ),
    ],
  ])('is accepted for %s, which reads the node', (_name, use) => {
    for (const type of NODE_STAGES) {
      expect(problemsWith(type, [byOther], { [OTHER]: use })).toEqual([]);
    }
  });

  it.each([
    ['Today’s date', { function: 'today' }],
    [
      'Number of nodes',
      { function: 'numberOfNodes', nodeType: testTypeId('person') },
    ],
    ['Add', sumOf(attributeName('ego', testVariableId('egoAge')))],
    ['Add', sumOf(attributeName('dyadSource', testVariableId('age')))],
    [
      'Add',
      sumOf(node('age'), attributeName('edge', testVariableId('duration'))),
    ],
  ])('is refused for %s when it does not read only the node', (name, use) => {
    expect(problemsWith('OrdinalBin', [byOther], { [OTHER]: use })).toEqual([
      {
        path: `${STAGES.OrdinalBin.path}.0.function`,
        message: `A sort rule can use only a function that reads a value of the node that is sorted, and otherwise only values of the ego or of the interview. This is not true of the "${name}" function in this sort rule.`,
      },
    ]);
  });

  it('is refused for a function that the stage does not have', () => {
    for (const type of ['Sociogram', 'NameGeneratorRoster'] as const) {
      expect(problemsWith(type, [byOther])).toEqual([
        {
          path: `${STAGES[type].path}.0.function`,
          message: 'This sort rule uses a function that no longer exists.',
        },
      ]);
    }
  });

  it('is refused for a function that reads an encrypted answer', () => {
    expect(
      problemsWith('OrdinalBin', [byOther], {
        [OTHER]: { function: 'initials', from: { value: node('secret') } },
      }),
    ).toEqual([
      {
        path: `${STAGES.OrdinalBin.path}.0.function`,
        message:
          'The "Initials" function reads the attribute "Secret", which is encrypted, so it cannot be used to sort. The values of dynamic attributes and functions are worked out without the participant’s passphrase, so they cannot use its answers to sort.',
      },
    ]);
  });

  it('cannot read a value that only a string is given', () => {
    expect(
      problemsWith('OrdinalBin', [byOther], {
        [OTHER]: {
          function: 'firstLetters',
          from: { value: PROTOCOL_NAME },
          count: { value: node('age') },
        },
      }),
    ).toContainEqual({
      path: `stages.0.functions.${OTHER}.from.value`,
      message:
        'The "First letters" function cannot read an interview attribute, because a sort rule uses the function.',
    });
  });
});

describe('a sort rule by a dynamic attribute', () => {
  it.each(['text', 'number', 'boolean', 'date', 'categorical'] as const)(
    'is accepted for a dynamic attribute of the node type: %s',
    (key) => {
      for (const type of NODE_STAGES) {
        expect(problemsWith(type, [byProperty(type, DYNAMIC[key])])).toEqual(
          [],
        );
      }
    },
  );

  it('can give an order of options', () => {
    for (const type of NODE_STAGES) {
      const { direction: _direction, ...undirected } = byProperty(
        type,
        DYNAMIC.categorical,
      );
      expect(
        problemsWith(type, [{ ...undirected, order: ['no', 'yes'] }]),
      ).toEqual([]);
    }
  });

  it.each(['ofEdge', 'ofEgo', 'ofInterview'] as const)(
    'is refused for a dynamic attribute of another owner: %s',
    (key) => {
      for (const type of NODE_STAGES) {
        expect(problemsWith(type, [byProperty(type, DYNAMIC[key])])).toEqual([
          {
            path: `${STAGES[type].path}.0.property`,
            message: expect.stringContaining(
              'does not belong to the node type that this sort rule is about',
            ),
          },
        ]);
      }
    },
  );

  it('is refused for a dynamic attribute of another node type', () => {
    const protocol = protocolWith(
      STAGES.OrdinalBin.stage([rule({ property: DYNAMIC.ofColleague })]),
    );
    const colleague: unknown = Reflect.get(
      protocol.codebook.node,
      testTypeId('colleague'),
    );
    if (!isRecord(colleague)) throw new Error('No colleague type');
    colleague.dynamicAttributes = {
      [DYNAMIC.ofColleague]: fixed('Of colleague'),
    };
    expect(problemsOf(protocol)).toEqual([
      {
        path: `${STAGES.OrdinalBin.path}.0.property`,
        message:
          'The dynamic attribute "Of colleague" does not belong to the node type that this sort rule is about. Choose an attribute or a dynamic attribute of that node type.',
      },
    ]);
  });

  it('is refused when its value reads an encrypted answer, where the attribute itself is accepted', () => {
    for (const type of NODE_STAGES) {
      expect(problemsWith(type, [byProperty(type, DYNAMIC.secret)])).toEqual([
        {
          path: `${STAGES[type].path}.0.property`,
          message:
            'The dynamic attribute "Whispered" reads the answer to an encrypted attribute, so it cannot be used to sort. The values of dynamic attributes and functions are worked out without the participant’s passphrase, so they cannot use its answers to sort.',
        },
      ]);
      expect(problemsWith(type, [byProperty(type, 'secret')])).toEqual([]);
    }
  });

  it('is still accepted once the attribute that it names is deleted', () => {
    expect(
      problemsWith('OrdinalBin', [rule({ property: testVariableId('gone') })]),
    ).toEqual([]);
  });
});

describe('a sort rule about the rows of a data file', () => {
  it('accepts a mapped attribute and Existing order together', () => {
    expect(
      problemsWith(
        'NameGeneratorRoster',
        [rule({ id: testId('by name'), property: 'name' }), byOrder],
        { [ORDER]: EXISTING_ORDER },
      ),
    ).toEqual([]);
  });

  it.each([
    ['Node number', { function: 'nodeNumber', about: 'node' }],
    ['Number of edges', { function: 'numberOfEdges', about: 'node' }],
  ])('refuses every other function, such as %s', (name, use) => {
    expect(
      problemsWith('NameGeneratorRoster', [byOther], { [OTHER]: use }),
    ).toEqual([
      {
        path: `${STAGES.NameGeneratorRoster.path}.0.function`,
        message: `The rows of a data file can be sorted by an attribute that a column is mapped to, or by the function "Existing order", and not by the "${name}" function.`,
      },
    ]);
  });

  it('refuses a dynamic attribute with one problem, which says why', () => {
    expect(
      problemsWith('NameGeneratorRoster', [rule({ property: DYNAMIC.text })]),
    ).toEqual([
      {
        path: `${STAGES.NameGeneratorRoster.path}.0.property`,
        message:
          'The rows of a data file cannot be sorted by the dynamic attribute "As text", because the file does not contain its values. Sort by an attribute that a column is mapped to, or by the function "Existing order".',
      },
    ]);
  });
});

describe('Existing order outside a sort rule', () => {
  const functions = { [ORDER]: EXISTING_ORDER };
  const only = 'The "Existing order" function can only be used in a sort rule.';
  const declared = {
    path: `stages.0.functions.${ORDER}.function`,
    message: only,
  };
  const functionRule = {
    type: 'function',
    id: testId('function rule'),
    options: { function: ORDER, operator: 'GREATER_THAN', value: 1 },
  };
  const { stage: ordinalBin } = STAGES.OrdinalBin;
  const problemsOfStage = (stage: Fields) => problemsOf(protocolWith(stage));

  it('is accepted when nothing uses it', () => {
    expect(problemsOfStage({ ...ordinalBin([]), functions })).toEqual([]);
    // Also where no string of the stage refers to a node.
    expect(
      problemsOfStage({
        ...NAME_GENERATOR,
        functions: { [ORDER]: { ...EXISTING_ORDER, about: 'focal' } },
      }),
    ).toEqual([]);
  });

  it('is refused in text, also when a sort rule uses it too', () => {
    const [prompt] = ordinalBin([byOrder]).prompts;
    expect(
      problemsOfStage({
        ...ordinalBin([]),
        functions,
        prompts: [
          { ...prompt, text: localized(`Place {${functionName(ORDER)}}`) },
        ],
      }),
    ).toContainEqual(declared);
  });

  it('is refused in a condition', () => {
    const CONDITION = testId('late');
    const [prompt] = ordinalBin([]).prompts;
    expect(
      problemsOfStage({
        ...ordinalBin([]),
        functions,
        conditions: {
          [CONDITION]: { about: 'node', rules: [functionRule] },
        },
        prompts: [
          {
            ...prompt,
            text: localized(
              `{${conditionName(CONDITION)}, select, true {Late} other {Early}}`,
            ),
          },
        ],
      }),
    ).toContainEqual(declared);
  });

  it('is refused in a filter and in skip logic', () => {
    expect(
      problemsOfStage({
        ...ordinalBin([]),
        functions,
        filter: { rules: [functionRule] },
      }),
    ).toEqual([declared]);
    expect(
      problemsOfStage({
        ...ordinalBin([]),
        functions,
        skipLogic: { action: 'SKIP', filter: { rules: [functionRule] } },
      }),
    ).toContainEqual(declared);
  });

  it('is refused in the definitions of the codebook', () => {
    const path = `codebook.node.${testTypeId('person')}.functions.${ORDER}.function`;
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            functions,
            dynamicAttributes: {
              [DYNAMIC.number]: {
                name: 'Position',
                type: 'number',
                value: { value: functionName(ORDER) },
              },
            },
          },
        }),
      ),
    ).toEqual([{ path, message: only }]);
  });

  it('is refused as a parameter of another function, also in a sort rule', () => {
    const adding = {
      [ORDER]: EXISTING_ORDER,
      [OTHER]: sumOf(functionName(ORDER)),
    };
    expect(problemsWith('OrdinalBin', [byOther], adding)).toEqual([
      {
        path: `stages.0.functions.${OTHER}.values.0.value`,
        message:
          'The "Add" function cannot use the result of the "Existing order" function, which can only be used in a sort rule.',
      },
    ]);
  });
});

describe('the sort rules of a stage', () => {
  it('are listed with what they sort and where they are, however little is written', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => [{ id }]);
    expect(
      stageSortRulesOf({
        prompts: [
          { sortOrder: a },
          null,
          { binSortOrder: b, bucketSortOrder: c },
        ],
        sortOptions: { sortOrder: d },
      }),
    ).toEqual([
      { site: 'nodes', path: ['prompts', 0, 'sortOrder'], rules: a },
      { site: 'nodes', path: ['prompts', 2, 'bucketSortOrder'], rules: c },
      { site: 'nodes', path: ['prompts', 2, 'binSortOrder'], rules: b },
      { site: 'dataFile', path: ['sortOptions', 'sortOrder'], rules: d },
    ]);
    for (const stage of [
      undefined,
      {},
      { prompts: {}, sortOptions: { sortOrder: 'name' } },
    ]) {
      expect(stageSortRulesOf(stage)).toEqual([]);
    }
  });

  it('can use every function on nodes that reads them, and only Existing order on a data file', () => {
    const roles = new Set(['node', 'ego'] as const);
    expect(
      FUNCTION_KINDS.filter((kind) =>
        sortSiteAllowsFunction('nodes', kind, roles),
      ),
    ).toEqual([...FUNCTION_KINDS]);
    expect(
      FUNCTION_KINDS.filter((kind) =>
        sortSiteAllowsFunction('dataFile', kind, roles),
      ),
    ).toEqual(['existingOrder']);
  });
});
