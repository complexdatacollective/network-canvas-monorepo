import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { formOf } from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import type { RuleSite } from '../rule-sites.ts';
import { problemsOf, protocolWithDefinitions } from './codebookFixtures.ts';

type Rule = Readonly<Record<string, unknown>>;

const PERSON_VARIABLES = createBaseProtocol().codebook.node.person.variables;
const KNOWS_VARIABLES = createBaseProtocol().codebook.edge.knows.variables;
const EGO_VARIABLES = createBaseProtocol().codebook.ego.variables;

const CONDITION = testId('condition');
const NODE_DYNAMIC = testId('node dynamic');
const EDGE_DYNAMIC = testId('edge dynamic');
const EGO_DYNAMIC = testId('ego dynamic');
const WAVE = testId('wave');

const attribute = (role: 'node' | 'edge' | 'ego', variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role,
    variableId: testVariableId(variable),
  });

const TODAY = testId('today');
const WAVE_SUM = testId('wave sum');
const EGO_SUM = testId('ego sum');
const NODE_SUM = testId('node sum');
const EDGE_SUM = testId('edge sum');
const NODE_WITH_EGO = testId('node with ego');
const NODE_WITH_EDGE = testId('node with edge');

const sumOf = (...values: readonly string[]) => ({
  function: 'add',
  values:
    values.length === 1
      ? [{ value: values[0] }, { number: 1 }]
      : values.map((value) => ({ value })),
});

/** The stage's functions, by the roles whose values they read. */
const FUNCTIONS: Readonly<Record<string, Rule>> = {
  [TODAY]: { function: 'today' },
  [WAVE_SUM]: sumOf(
    dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id: WAVE }),
  ),
  [EGO_SUM]: sumOf(attribute('ego', 'egoAge')),
  [NODE_SUM]: sumOf(attribute('node', 'age')),
  [EDGE_SUM]: sumOf(attribute('edge', 'duration')),
  [NODE_WITH_EGO]: sumOf(attribute('node', 'age'), attribute('ego', 'egoAge')),
  [NODE_WITH_EDGE]: sumOf(
    attribute('node', 'age'),
    attribute('edge', 'duration'),
  ),
};

const rule = (type: string, options: Rule): Rule => ({
  type,
  id: testId('the rule'),
  options: { operator: 'EXISTS', ...options },
});
const functionRule = (id: string) => rule('function', { function: id });

const RULES = {
  'node': rule('node', { type: 'person', attribute: 'age' }),
  'node dynamic attribute': rule('node', {
    type: 'person',
    attribute: NODE_DYNAMIC,
  }),
  'edge': rule('edge', { type: 'knows', attribute: 'duration' }),
  'edge dynamic attribute': rule('edge', {
    type: 'knows',
    attribute: EDGE_DYNAMIC,
  }),
  'participant': rule('ego', { attribute: 'egoAge' }),
  'participant dynamic attribute': rule('ego', { attribute: EGO_DYNAMIC }),
  'interview': rule('interview', { attribute: WAVE }),
  'function of today': functionRule(TODAY),
  'function of the interview': functionRule(WAVE_SUM),
  'function of the participant': functionRule(EGO_SUM),
  'function of a node': functionRule(NODE_SUM),
  'function of an edge': functionRule(EDGE_SUM),
  'function of a node and the participant': functionRule(NODE_WITH_EGO),
  'function of a node and an edge': functionRule(NODE_WITH_EDGE),
} as const satisfies Record<string, Rule>;

type RuleKind = keyof typeof RULES;

const ENTITY_FILTER: readonly RuleKind[] = [
  'node',
  'node dynamic attribute',
  'edge',
  'edge dynamic attribute',
  'function of a node',
  'function of an edge',
  'function of a node and the participant',
];

/** The rules that each site accepts, written out rather than read. */
const ACCEPTED: Readonly<Record<RuleSite, readonly RuleKind[]>> = {
  skipLogic: [
    'node',
    'node dynamic attribute',
    'edge',
    'edge dynamic attribute',
    'participant',
    'participant dynamic attribute',
    'interview',
    'function of today',
    'function of the interview',
    'function of the participant',
  ],
  stageFilter: ENTITY_FILTER,
  presetFilter: ENTITY_FILTER,
  panelNetwork: [
    'node',
    'node dynamic attribute',
    'edge',
    'edge dynamic attribute',
    'participant',
    'participant dynamic attribute',
    'interview',
    'function of today',
    'function of the interview',
    'function of the participant',
    'function of a node',
    'function of a node and the participant',
  ],
  panelDataFile: ['node'],
};

const panel = (dataSource: string, rules: readonly Rule[]) => ({
  panels: [
    {
      id: testId('panel'),
      title: localized('People'),
      dataSource,
      ...(dataSource !== 'existing' && {
        columnMapping: [{ column: 'Age', variable: 'age' }],
      }),
      filter: { rules },
    },
  ],
});

const [NAME_GENERATOR, SOCIOGRAM] = createBaseProtocol().stages;

/** A stage with `rules` at `site`, and the stage's path to them. */
const STAGES: Readonly<
  Record<RuleSite, { stage: (rules: readonly Rule[]) => Rule; path: string }>
> = {
  skipLogic: {
    stage: (rules) => ({
      ...NAME_GENERATOR,
      skipLogic: { action: 'SKIP', filter: { rules } },
    }),
    path: 'stages.0.skipLogic.filter.rules',
  },
  stageFilter: {
    stage: (rules) => ({ ...SOCIOGRAM, filter: { rules } }),
    path: 'stages.0.filter.rules',
  },
  presetFilter: {
    stage: (rules) => ({
      id: testId('narrative'),
      type: 'Narrative',
      label: 'Narrative',
      subject: { entity: 'node', types: ['person'] },
      background: { concentricCircles: 3 },
      presets: [
        {
          id: testId('preset'),
          label: localized('Preset'),
          layout: 'layoutPosition',
          filter: { rules },
        },
      ],
    }),
    path: 'stages.0.presets.0.filter.rules',
  },
  panelNetwork: {
    stage: (rules) => ({ ...NAME_GENERATOR, ...panel('existing', rules) }),
    path: 'stages.0.panels.0.filter.rules',
  },
  panelDataFile: {
    stage: (rules) => ({ ...NAME_GENERATOR, ...panel('people', rules) }),
    path: 'stages.0.panels.0.filter.rules',
  },
};

const numberFrom = (name: string, value: string) => ({
  name,
  type: 'number',
  value: { value },
});

const protocolWithStage = (
  stage: Rule,
  codebook: Omit<
    NonNullable<Parameters<typeof protocolWithDefinitions>[0]>,
    'stages'
  > = {},
) => ({
  ...protocolWithDefinitions({
    person: {
      dynamicAttributes: {
        [NODE_DYNAMIC]: numberFrom('Of node', attribute('node', 'age')),
      },
    },
    knows: {
      dynamicAttributes: {
        [EDGE_DYNAMIC]: numberFrom('Of edge', attribute('edge', 'duration')),
      },
    },
    ego: {
      dynamicAttributes: {
        [EGO_DYNAMIC]: numberFrom('Of ego', attribute('ego', 'egoAge')),
      },
    },
    interview: {
      dynamicAttributes: {
        [WAVE]: { name: 'Wave', type: 'number', value: { number: 2 } },
      },
    },
    ...codebook,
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

/** The functions that `rules` name, which the stage then declares. */
const functionsOf = (rules: readonly Rule[]): Rule =>
  Object.fromEntries(
    Object.entries(FUNCTIONS).filter(([id]) =>
      rules.some(({ options }) => JSON.stringify(options).includes(id)),
    ),
  );

const problemsAt = (site: RuleSite, rules: readonly Rule[]) =>
  problemsOf(
    protocolWithStage({
      ...STAGES[site].stage(rules),
      functions: functionsOf(rules),
    }),
  );

describe('the rules that each place on a stage can have', () => {
  const pairs = (Object.keys(ACCEPTED) as RuleSite[]).flatMap((site) =>
    (Object.keys(RULES) as RuleKind[]).map(
      (kind) => [site, kind, ACCEPTED[site].includes(kind)] as const,
    ),
  );

  it.each(pairs)('%s, a rule about the %s: %s', (site, kind, accepted) => {
    const paths = problemsAt(site, [RULES[kind]]).map(({ path }) => path);
    if (accepted) {
      expect(paths).toEqual([]);
      return;
    }
    // One problem, at the rule.
    expect(paths).toHaveLength(1);
    expect(paths[0]).toContain(`${STAGES[site].path}.0.`);
  });

  it('says why a rule cannot be there', () => {
    const messageOf = (site: RuleSite, kind: RuleKind) =>
      problemsAt(site, [RULES[kind]]).map(({ message }) => message);
    expect(messageOf('stageFilter', 'interview')).toEqual([
      expect.stringContaining('has the same value for every node and edge'),
    ]);
    expect(messageOf('skipLogic', 'function of a node')).toEqual([
      expect.stringContaining('reads a value of a node or an edge'),
    ]);
    expect(messageOf('panelDataFile', 'node dynamic attribute')).toEqual([
      expect.stringContaining('the file does not contain its values'),
    ]);
  });
});

describe('the comparison of a rule', () => {
  const options = [
    { id: testId('option a'), value: 'a', label: localized('A') },
    { id: testId('option b'), value: 'b', label: localized('B') },
  ];
  const ALWAYS = testId('always');
  /** An interview dynamic attribute of each type but Text. */
  const TYPED: Readonly<Record<string, Rule>> = {
    number: { name: 'Typed', type: 'number', value: { number: 1 } },
    datetime: {
      name: 'Typed',
      type: 'datetime',
      value: { date: '2024-01-01' },
    },
    boolean: { name: 'Typed', type: 'boolean', conditionId: ALWAYS },
    categorical: {
      name: 'Typed',
      type: 'categorical',
      options,
      value: {
        cases: [
          {
            conditionId: ALWAYS,
            when: 'met',
            value: { option: testId('option a') },
          },
        ],
      },
    },
  };

  const comparing = (type: string, operator: string, value: unknown) => {
    const TYPED_ID = testId('typed');
    // Text cannot be a fixed value, so a Text attribute is the participant's.
    const ofEgo = type === 'text';
    const definition = ofEgo
      ? {
          name: 'Typed',
          type: 'text',
          value: { value: attribute('ego', 'egoName') },
        }
      : TYPED[type];
    const conditions = {
      [ALWAYS]: {
        rules: [
          {
            type: 'interview',
            id: testId('always rule'),
            options: { attribute: WAVE, operator: 'EXISTS' },
          },
        ],
      },
    };
    const wave = {
      [WAVE]: { name: 'Wave', type: 'number', value: { number: 2 } },
    };
    return problemsOf(
      protocolWithStage(
        STAGES.skipLogic.stage([
          rule(ofEgo ? 'ego' : 'interview', {
            attribute: TYPED_ID,
            operator,
            ...(value !== undefined && { value }),
          }),
        ]),
        {
          ego: ofEgo ? { dynamicAttributes: { [TYPED_ID]: definition } } : {},
          interview: {
            conditions,
            dynamicAttributes: {
              ...wave,
              ...(!ofEgo && { [TYPED_ID]: definition }),
            },
          },
        },
      ),
    ).map(({ path }) => path);
  };
  const refused = ['stages.0.skipLogic.filter.rules.0.options.operator'];

  it.each([
    ['text', 'CONTAINS', 'a', 'GREATER_THAN', 1],
    ['number', 'GREATER_THAN', 1, 'CONTAINS', 'a'],
    ['datetime', 'EXACTLY', '2024-01-01', 'CONTAINS', 'a'],
    ['boolean', 'EXACTLY', true, 'GREATER_THAN', 1],
    ['categorical', 'INCLUDES', ['a'], 'GREATER_THAN', 1],
  ])(
    'is one that a %s dynamic attribute has: %s %j, not %s %j',
    (type, valid, value, invalid, wrong) => {
      expect(comparing(type, valid, value)).toEqual([]);
      expect(comparing(type, 'EXISTS', undefined)).toEqual([]);
      expect(comparing(type, invalid, wrong)).toEqual(refused);
    },
  );
});

describe('rules on what an encrypted answer decides', () => {
  const HAS_SECRET = testId('has secret');
  const SECRET_TEXT = testId('secret text');
  const secret = { name: 'Secret', type: 'text', encrypted: true };
  const secretVariables = { ...PERSON_VARIABLES, secret };
  const conditions = {
    [CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'node',
          id: testId('secret rule'),
          options: { type: 'person', attribute: 'secret', operator: 'EXISTS' },
        },
      ],
    },
  };
  const answered = {
    [HAS_SECRET]: {
      name: 'Has secret',
      type: 'boolean',
      conditionId: CONDITION,
    },
  };
  const comparing = (id: string, dynamicAttributes: Rule, comparison: Rule) =>
    problemsOf(
      protocolWithStage(
        STAGES.stageFilter.stage([
          rule('node', { type: 'person', attribute: id, ...comparison }),
        ]),
        {
          person: { variables: secretVariables, conditions, dynamicAttributes },
        },
      ),
    );
  const casesOf = (value: string) => ({
    name: 'Text of secret',
    type: 'text',
    value: {
      cases: [{ conditionId: CONDITION, when: 'met', value: { value } }],
    },
  });

  it('can compare a Boolean, or a Text, that only depends on whether there is an answer', () => {
    expect(
      comparing(HAS_SECRET, answered, { operator: 'EXACTLY', value: true }),
    ).toEqual([]);
    expect(
      comparing(
        SECRET_TEXT,
        { [SECRET_TEXT]: casesOf(attribute('node', 'name')) },
        { operator: 'EXACTLY', value: 'Jo' },
      ),
    ).toEqual([]);
  });

  it('can only test whether there is a value where the value reads the answer', () => {
    const readingSecret = {
      [SECRET_TEXT]: casesOf(attribute('node', 'secret')),
    };
    expect(
      comparing(SECRET_TEXT, readingSecret, { operator: 'EXISTS' }),
    ).toEqual([]);
    expect(
      comparing(SECRET_TEXT, readingSecret, {
        operator: 'EXACTLY',
        value: 'Jo',
      }),
    ).toEqual([
      {
        path: 'stages.0.filter.rules.0.options.operator',
        message:
          'The dynamic attribute "Text of secret" reads the answer to an encrypted attribute, so a rule can only check whether it has a value. Rules are checked without the participant\'s passphrase, so they cannot compare its answers.',
      },
    ]);
  });

  const FIND_NAME = testId('find name');
  const encryptedColleague = (types: readonly string[]) => {
    const protocol = protocolWithStage({
      ...NAME_GENERATOR,
      subject: { entity: 'node', types },
      functions: {
        [FIND_NAME]: {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'name' },
        },
      },
      conditions: {
        [CONDITION]: {
          about: 'node',
          rules: [
            {
              type: 'function',
              id: testId('find rule'),
              options: {
                function: FIND_NAME,
                operator: 'EXACTLY',
                value: 'Jo',
              },
            },
          ],
        },
      },
      form: {
        ...NAME_GENERATOR?.form,
        fields: [
          {
            id: testId('field-name'),
            variable: testVariableId(
              types[0] === 'person' ? 'name' : 'colleagueName',
            ),
            prompt: localized(
              `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {Jo?} other {Name?}}`,
            ),
          },
        ],
      },
    });
    for (const type of Object.values(protocol.codebook.node)) {
      const variables: Record<string, Record<string, unknown>> = type.variables;
      const name = variables[testVariableId('colleagueName')];
      if (name !== undefined) name.encrypted = true;
    }
    return problemsOf(protocol).map(({ path }) => path);
  };

  it('can compare Find attribute on a stage of one node type, whatever another type encrypts', () => {
    expect(encryptedColleague(['person'])).toEqual([]);
    expect(encryptedColleague(['colleague'])).toContain(
      `stages.0.conditions.${CONDITION}.rules.0.options.operator`,
    );
  });

  it('refuses to compare an answer that is read of an edge on a stage without a subject', () => {
    const EDGE_LETTERS = testId('edge letters');
    const problems = problemsOf(
      protocolWithStage(
        {
          id: testId('composer'),
          type: 'NetworkComposer',
          label: 'Build the network',
          nodes: [
            {
              id: testId('person entry'),
              subject: { entity: 'node', type: 'person' },
              label: localized('Person'),
              quickAdd: 'name',
            },
          ],
          layout: 'layoutPosition',
          background: { concentricCircles: 4 },
          functions: {
            [EDGE_LETTERS]: {
              function: 'firstLetters',
              from: { value: attribute('edge', 'secret') },
              count: { number: 1 },
            },
          },
          conditions: {
            [CONDITION]: {
              rules: [
                rule('function', {
                  function: EDGE_LETTERS,
                  operator: 'EXACTLY',
                  value: 'J',
                }),
              ],
            },
          },
        },
        { knows: { variables: { ...KNOWS_VARIABLES, secret } } },
      ),
    );
    expect(problems).toContainEqual({
      path: `stages.0.conditions.${CONDITION}.rules.0.options.operator`,
      message:
        'The attribute "Secret" is encrypted, and the "First letters" function reads it, so a rule can only check whether the function gives a result. Rules are checked without the participant\'s passphrase, so they cannot compare its answers.',
    });
  });
});

describe('a function on a stage of several node types', () => {
  const LETTERS = testId('department letters');
  const functions = {
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: attribute('node', 'department') },
      count: { number: 2 },
    },
  };
  const lettersName = dynamicValueNameFor({ kind: 'function', id: LETTERS });
  const severalTypes = {
    ...SOCIOGRAM,
    subject: { entity: 'node', types: ['person', 'colleague'] },
    functions,
  };

  it('can read an attribute of one of the types in a filter, but not in text', () => {
    expect(
      problemsOf(
        protocolWithStage({
          ...severalTypes,
          filter: { rules: [functionRule(LETTERS)] },
        }),
      ),
    ).toEqual([]);
    expect(
      problemsOf(
        protocolWithStage({
          ...severalTypes,
          prompts: [
            { id: testId('prompt'), text: localized(`Place {${lettersName}}`) },
          ],
        }),
      ).map(({ path }) => path),
    ).toContain(`stages.0.functions.${LETTERS}.from.value`);
  });

  it('can read an attribute of another type than the stage’s in a filter, but not where text or a condition also uses it', () => {
    const problemsWith = (prompt: string, extra: Rule) =>
      problemsOf(
        protocolWithStage({
          id: testId('alter form'),
          type: 'AlterForm',
          label: 'About them',
          subject: { entity: 'node', types: ['person'] },
          form: formOf([
            {
              id: testId('field-name'),
              variable: 'name',
              prompt: localized(prompt),
            },
          ]),
          functions,
          ...extra,
        }),
      );
    const filter = { rules: [functionRule(LETTERS)] };
    const refused = {
      path: `stages.0.functions.${LETTERS}.from.value`,
      message:
        'The "First letters" function reads an attribute that the wording on this stage cannot read, because the wording does not refer to a single node type that has it.',
    };
    expect(problemsWith('Name?', { filter })).toEqual([]);
    expect(problemsWith(`Name {${lettersName}}?`, {})).toContainEqual(refused);
    expect(
      problemsWith('Name?', {
        filter,
        conditions: {
          [CONDITION]: {
            rules: [{ ...functionRule(LETTERS), id: testId('condition rule') }],
          },
        },
      }),
    ).toContainEqual(refused);
  });
});

describe('a function that both text and rules can use', () => {
  const LETTERS = testId('letters of a value');
  const lettersOf = (value: string) => ({
    [LETTERS]: {
      function: 'firstLetters',
      from: { value },
      count: { number: 2 },
    },
  });
  const lettersName = dynamicValueNameFor({ kind: 'function', id: LETTERS });
  const inSkipLogic = (functions: Rule) =>
    problemsOf(
      protocolWithStage({
        ...STAGES.skipLogic.stage([functionRule(LETTERS)]),
        functions,
      }),
    );

  // Only text is given these values, so a rule would never have a result.
  it.each([
    ['protocolName', 'an interview attribute'],
    ['personName', 'a contextual attribute'],
  ])('cannot read %s in a rule', (value, what) => {
    const problem = {
      path: `stages.0.functions.${LETTERS}.from.value`,
      message: `The "First letters" function cannot read ${what}, because a rule of skip logic or of a filter uses the function.`,
    };
    expect(inSkipLogic(lettersOf(value))).toEqual([problem]);
    // Through another function that the rule compares.
    const INNER = testId('inner letters');
    expect(
      inSkipLogic({
        ...lettersOf(dynamicValueNameFor({ kind: 'function', id: INNER })),
        [INNER]: lettersOf(value)[LETTERS],
      }),
    ).toEqual([{ ...problem, path: `stages.0.functions.${INNER}.from.value` }]);
  });

  it('can read an interview attribute in text', () => {
    expect(
      problemsOf(
        protocolWithStage({
          ...NAME_GENERATOR,
          functions: lettersOf('protocolName'),
          prompts: [
            { id: testId('prompt'), text: localized(`Who {${lettersName}}?`) },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('can search by an answer of the stage’s node type, whatever another type encrypts', () => {
    const FOUND = testId('found name');
    const searching = (type: string, field: string) => {
      const protocol = protocolWithStage({
        ...NAME_GENERATOR,
        subject: { entity: 'node', types: [type] },
        functions: {
          [FOUND]: {
            function: 'findAttribute',
            about: 'node',
            search: { text: 'name' },
          },
          [LETTERS]: {
            function: 'findAttribute',
            about: 'node',
            search: {
              value: dynamicValueNameFor({ kind: 'function', id: FOUND }),
            },
          },
        },
        form: {
          ...NAME_GENERATOR?.form,
          fields: [
            {
              id: testId('field-name'),
              variable: testVariableId(field),
              prompt: localized(`Name {${lettersName}}?`),
            },
          ],
        },
      });
      for (const definition of Object.values(protocol.codebook.node)) {
        const variables: Record<
          string,
          Record<string, unknown>
        > = definition.variables;
        const name = variables[testVariableId('colleagueName')];
        if (name !== undefined) name.encrypted = true;
      }
      return problemsOf(protocol).map(({ path }) => path);
    };
    const search = `stages.0.functions.${LETTERS}.search.value`;
    expect(searching('person', 'name')).toEqual([]);
    expect(searching('colleague', 'colleagueName')).toContain(search);
  });
});

describe('the conditions of the owners in the codebook', () => {
  const layoutRule = rule('node', {
    type: 'person',
    attribute: 'layoutPosition',
  });

  it.each([
    ['a node type', 'person', PERSON_VARIABLES],
    ['an edge type', 'knows', KNOWS_VARIABLES],
    ['the ego', 'ego', EGO_VARIABLES],
    ['the interview', 'interview', undefined],
  ] as const)('of %s cannot test a layout', (_, owner, variables) => {
    const problems = problemsOf(
      protocolWithDefinitions({
        [owner]: {
          ...(variables !== undefined && { variables }),
          conditions: {
            [CONDITION]: { about: 'node', rules: [layoutRule] },
          },
        },
      }),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]?.path).toContain(`.conditions.${CONDITION}.rules.0.`);
  });

  const ruleProblems = (owner: 'person' | 'knows', about: string, each: Rule) =>
    problemsOf(
      protocolWithDefinitions({
        [owner]: { conditions: { [CONDITION]: { about, rules: [each] } } },
      }),
    ).map(({ path }) => path.split('.rules.0.')[1]);
  const countRule: Rule = {
    type: 'edge',
    id: testId('count rule'),
    options: { type: 'knows', count: 'GREATER_THAN', value: 1 },
  };

  it('can count the edges of a node, but not of an edge', () => {
    expect(ruleProblems('person', 'node', countRule)).toEqual([]);
    expect(ruleProblems('knows', 'edge', countRule)).toEqual(['options.count']);
  });

  it('can test only the type that they belong to', () => {
    const ofType = (type: string, attributeId: string) =>
      rule('node', { type, attribute: attributeId });
    expect(ruleProblems('person', 'node', ofType('person', 'name'))).toEqual(
      [],
    );
    expect(
      ruleProblems('person', 'node', ofType('colleague', 'colleagueName')),
    ).toEqual(['options.type']);
  });
});
