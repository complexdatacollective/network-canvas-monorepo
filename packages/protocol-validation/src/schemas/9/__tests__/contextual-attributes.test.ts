import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import {
  attributeName,
  formOf,
  functionName,
} from '../../../testing/fixtures.ts';
import { rewriteCodebookIds } from '../../../utils/codebookIdRewrite.ts';
import {
  collectEntityTypeReferences,
  collectEntityTypeUses,
} from '../../../utils/collectEntityAttributeReferences.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import {
  CONTEXTUAL_ATTRIBUTE_KEYS,
  type ContextualAttribute,
  definitionContextualRefusal,
} from '../contextual-attributes.ts';
import {
  dynamicValueNameFor,
  isContextualName,
  type LabelledDynamicValueRole,
  optionCaseKey,
} from '../dynamic-value-names.ts';
import { ProtocolStructureSchema } from '../protocol-structure.ts';
import { contextualRuleOperators } from '../rule-attributes.ts';
import { contextualRuleRefusal, type RuleSite } from '../rule-sites.ts';
import { contextualSortRefusal } from '../sort-sites.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

type Fields = Readonly<Record<string, unknown>>;

const COLLEAGUE = testTypeId('colleague');
const CONDITION = testId('condition');
const DYNAMIC = testId('dynamic');
const FUNCTION = testId('function');

const [NAME_GENERATOR, SOCIOGRAM] = createBaseProtocol().stages;

const typeOf = (role: LabelledDynamicValueRole) =>
  dynamicValueNameFor({
    kind: 'contextualAttribute',
    attribute: 'nodeType',
    role,
  });
const numberOf = (role: LabelledDynamicValueRole) =>
  dynamicValueNameFor({
    kind: 'contextualAttribute',
    attribute: 'nodeNumber',
    role,
  });

/** The name of each contextual attribute that has one, about `node`. */
const NAMES = {
  nodeType: typeOf('node'),
  nodeNumber: numberOf('node'),
  interviewId: 'interviewId',
  protocolName: 'protocolName',
  interviewLanguage: 'interviewLanguage',
  today: 'today',
} as const satisfies Partial<Record<ContextualAttribute, string>>;

type Named = keyof typeof NAMES;
const NAMED = Object.keys(NAMES) as Named[];

/** A value with which each is compared by EXACTLY. */
const VALUES: Readonly<Record<Named, unknown>> = {
  nodeType: PERSON,
  nodeNumber: 2,
  interviewId: 'a',
  protocolName: 'Study',
  interviewLanguage: 'en',
  today: '2026-12-24',
};

const ruleOf = (attribute: string, operator: string, value?: unknown) => ({
  type: 'contextual',
  id: testId('contextual rule'),
  options: { attribute, operator, ...(value !== undefined && { value }) },
});
const exactly = (attribute: Named) =>
  ruleOf(NAMES[attribute], 'EXACTLY', VALUES[attribute]);

const ASSETS = {
  people: {
    id: 'people',
    type: 'network',
    name: 'People',
    source: 'people.csv',
  },
};

const problemsWithStage = (stage: Fields) =>
  problemsOf({
    ...protocolWithDefinitions({ stages: [stage] }),
    assetManifest: ASSETS,
  });

/** A stage on which text is about one node, of the person type. */
const alterForm = (prompt: string, extra: Fields = {}): Fields => ({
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
  ...extra,
});

const information = (content: string, extra: Fields = {}): Fields => ({
  id: testId('information'),
  type: 'Information',
  label: 'Welcome',
  content: localized(content),
  ...extra,
});

const conditionOf = (rule: Fields): Fields => ({
  conditions: { [CONDITION]: { rules: [rule] } },
});
const conditional = `{condition_${CONDITION.replaceAll('-', '_')}, select, true {Yes} other {No}}`;

describe('the names of contextual attributes', () => {
  it('cannot be the name of a value of built-in wording', () => {
    for (const name of [
      'interviewId',
      'protocolName',
      'interviewLanguage',
      'today',
    ]) {
      expect(isContextualName(name)).toBe(false);
    }
    expect(isContextualName('personName')).toBe(true);
  });
});

describe('a contextual attribute in text', () => {
  it.each(NAMED)('%s can be shown where a node is on screen', (attribute) => {
    const name = NAMES[attribute];
    expect(problemsWithStage(alterForm(`About {${name}}`))).toEqual([]);
    expect(
      problemsWithStage(
        alterForm(`{${name}, select, missing {nothing} other {{${name}}}}`),
      ),
    ).toEqual([]);
  });

  it('about a node is refused where no node is on screen', () => {
    for (const attribute of ['nodeType', 'nodeNumber'] as const) {
      expect(problemsWithStage(information(`{${NAMES[attribute]}}`))).toEqual([
        {
          path: 'stages.0.content.en',
          message: expect.stringContaining('of the node'),
        },
      ]);
    }
    expect(problemsWithStage(information('On {today}'))).toEqual([]);
  });

  it('chooses by the node type with a case for each type that the node can be of', () => {
    const choosing = (type: string) =>
      `{${typeOf('node')}, select, ${optionCaseKey(type)} {them} other {it}}`;
    expect(problemsWithStage(alterForm(choosing(PERSON)))).toEqual([]);
    expect(problemsWithStage(alterForm(choosing(COLLEAGUE)))).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining(
          'for a node type that the node cannot have',
        ),
      },
    ]);
  });

  it('chooses by the type of each node of a census of several node types, whose attributes it cannot show', () => {
    const census = (text: string) => ({
      id: testId('census'),
      type: 'DyadCensus',
      label: 'Census',
      prompts: [
        {
          id: testId('prompt'),
          text: localized(text),
          createEdge: 'knows',
          nodeTypes: ['person', 'colleague'],
        },
      ],
    });
    const choosing = `{${typeOf('dyadSource')}, select, ${optionCaseKey(PERSON)} {a} ${optionCaseKey(COLLEAGUE)} {b} other {c}}`;
    expect(problemsWithStage(census(choosing))).toEqual([]);
    expect(problemsWithStage(census(`{${numberOf('dyadTarget')}}`))).toEqual(
      [],
    );
    expect(
      problemsWithStage(
        census(`{${attributeName('dyadSource', testVariableId('age'))}}`),
      ),
    ).not.toEqual([]);
  });

  it('shows the type and the number of the two nodes that an edge joins', () => {
    const edgeForm = (prompt: string) => ({
      id: testId('edge form'),
      type: 'AlterEdgeForm',
      label: 'About it',
      subject: { entity: 'edge', type: 'knows' },
      form: formOf([
        {
          id: testId('field-duration'),
          variable: 'duration',
          prompt: localized(prompt),
        },
      ]),
    });
    // Its ends can be of every node type.
    expect(
      problemsWithStage(
        edgeForm(
          `{${typeOf('edgeFrom')}, select, ${optionCaseKey(PERSON)} {a} ${optionCaseKey(COLLEAGUE)} {b} other {c}} {${numberOf('edgeTo')}}`,
        ),
      ),
    ).toEqual([]);
  });

  // Once every node has been placed, a bin stage in select mode has no node.
  describe.each([
    ['nodeType', `select, ${optionCaseKey(PERSON)} {a} other {b}`],
    ['nodeNumber', 'plural, one {a} other {b}'],
  ] as const)('a choice by %s', (attribute, versions) => {
    const name = NAMES[attribute];
    const choosing = `{${name}, ${versions}}`;
    const bin = (text: string, interactionMode: string) => ({
      id: testId('bin'),
      type: 'OrdinalBin',
      label: 'Bin',
      subject: { entity: 'node', types: ['person'] },
      behaviours: { interactionMode },
      prompts: [
        {
          id: testId('prompt'),
          text: localized(text),
          variable: 'strength',
          color: 'ord-color-seq-1',
        },
      ],
    });

    it('needs a case for when it is not known where the node can be absent', () => {
      expect(problemsWithStage(bin(choosing, 'select'))).toEqual([
        {
          path: 'stages.0.prompts.0.text.en',
          message: expect.stringContaining(
            'which may not be known here, so it also needs a case for when it is not known',
          ),
        },
      ]);
    });

    it('is accepted there with that case, also around another choice by it', () => {
      const missing =
        attribute === 'nodeType'
          ? choosing.replace('select,', 'select, missing {c}')
          : `{${name}, select, missing {c} other {${choosing}}}`;
      expect(problemsWithStage(bin(missing, 'select'))).toEqual([]);
    });

    it('needs no such case where the node is always on screen', () => {
      expect(problemsWithStage(alterForm(choosing))).toEqual([]);
    });
  });

  it('gives no choice by each interview language', () => {
    expect(
      problemsWithStage(
        information(
          '{interviewLanguage, select, missing {x} en {y} other {z}}',
        ),
      ),
    ).toEqual([
      {
        path: 'stages.0.content.en',
        message: expect.stringContaining(
          'the wording already has a translation for each language',
        ),
      },
    ]);
  });
});

describe('a rule about a contextual attribute in the condition of text', () => {
  it.each(NAMED)('%s is accepted where a node is on screen', (attribute) => {
    expect(
      problemsWithStage(
        alterForm(conditional, conditionOf(exactly(attribute))),
      ),
    ).toEqual([]);
  });

  it('is refused about a node that no wording on the stage refers to', () => {
    expect(
      problemsWithStage(
        information(conditional, conditionOf(exactly('nodeNumber'))),
      ),
    ).toContainEqual({
      path: `stages.0.conditions.${CONDITION}.rules.0.options.attribute`,
      message: expect.stringContaining(
        'no wording on this stage refers to that node',
      ),
    });
    expect(
      problemsWithStage(
        information(conditional, conditionOf(exactly('today'))),
      ),
    ).toEqual([]);
  });

  describe('about the type of the focal node of a One-to-Many Dyad Census', () => {
    const census = (type: string): Fields => ({
      id: testId('census'),
      type: 'OneToManyDyadCensus',
      label: 'Census',
      ...conditionOf(ruleOf(typeOf('focal'), 'EXACTLY', type)),
      prompts: [
        {
          id: testId('prompt'),
          text: localized(conditional),
          createEdge: 'knows',
          focalTypes: ['person'],
          listedTypes: ['colleague'],
        },
      ],
    });

    it('accepts a type that the focal node can have', () => {
      expect(problemsWithStage(census(PERSON))).toEqual([]);
    });

    it('refuses a type that only the listed nodes have', () => {
      expect(problemsWithStage(census(COLLEAGUE))).toEqual([
        {
          path: `stages.0.conditions.${CONDITION}.rules.0.options.value`,
          message:
            'This rule compares the node type with one that the node cannot have.',
        },
      ]);
    });
  });

  const OPERATORS: Readonly<Record<Named, readonly string[]>> = {
    nodeType: ['EXACTLY', 'NOT', 'INCLUDES', 'EXCLUDES'],
    interviewLanguage: ['EXACTLY', 'NOT', 'INCLUDES', 'EXCLUDES'],
    nodeNumber: [
      'EXISTS',
      'NOT_EXISTS',
      'EXACTLY',
      'NOT',
      'GREATER_THAN',
      'GREATER_THAN_OR_EQUAL',
      'LESS_THAN',
      'LESS_THAN_OR_EQUAL',
    ],
    today: [
      'EXISTS',
      'NOT_EXISTS',
      'EXACTLY',
      'NOT',
      'GREATER_THAN',
      'GREATER_THAN_OR_EQUAL',
      'LESS_THAN',
      'LESS_THAN_OR_EQUAL',
    ],
    interviewId: [
      'EXISTS',
      'NOT_EXISTS',
      'EXACTLY',
      'NOT',
      'CONTAINS',
      'DOES_NOT_CONTAIN',
    ],
    protocolName: [
      'EXISTS',
      'NOT_EXISTS',
      'EXACTLY',
      'NOT',
      'CONTAINS',
      'DOES_NOT_CONTAIN',
    ],
  };
  it.each(NAMED)('%s has the comparisons of its type', (attribute) => {
    expect([...contextualRuleOperators(attribute)].toSorted()).toEqual(
      [...OPERATORS[attribute]].toSorted(),
    );
    const refused = {
      path: `stages.0.conditions.${CONDITION}.rules.0.options.operator`,
      message: expect.stringContaining('is not available for'),
    };
    for (const [operator, value] of [
      ['OPTIONS_EQUALS', 1],
      ['EXACTLY', VALUES[attribute]],
    ] as const) {
      const problems = problemsWithStage(
        alterForm(
          conditional,
          conditionOf(ruleOf(NAMES[attribute], operator, value)),
        ),
      );
      expect(problems).toEqual(
        OPERATORS[attribute].includes(operator) ? [] : [refused],
      );
    }
  });

  it('must compare with a value of its type', () => {
    const problemsComparing = (attribute: Named, value: unknown) =>
      problemsWithStage(
        alterForm(
          conditional,
          conditionOf(ruleOf(NAMES[attribute], 'EXACTLY', value)),
        ),
      );
    for (const [attribute, value] of [
      ['nodeNumber', 'two'],
      ['today', 3],
      ['protocolName', 3],
      ['interviewLanguage', ['en']],
      ['nodeType', [PERSON]],
    ] as const) {
      expect(problemsComparing(attribute, value)).toEqual([
        {
          path: `stages.0.conditions.${CONDITION}.rules.0.options.value`,
          message: expect.stringContaining('must be'),
        },
      ]);
    }
    expect(problemsComparing('nodeType', COLLEAGUE)).toEqual([
      expect.objectContaining({
        message:
          'This rule compares the node type with one that the node cannot have.',
      }),
    ]);
    expect(problemsComparing('nodeType', testTypeId('gone'))).toEqual([
      expect.objectContaining({
        message: 'This rule is about a node type that is not in the codebook.',
      }),
    ]);
  });

  it('can compare a node type with one of several', () => {
    expect(
      problemsWithStage(
        alterForm(
          conditional,
          conditionOf(ruleOf(typeOf('node'), 'INCLUDES', [PERSON])),
        ),
      ),
    ).toEqual([]);
  });

  it('must name a contextual attribute', () => {
    expect(
      problemsWithStage(
        alterForm(conditional, conditionOf(ruleOf('personName', 'EXISTS'))),
      ),
    ).toEqual([
      {
        path: `stages.0.conditions.${CONDITION}.rules.0.options.attribute`,
        message:
          'This rule does not name a contextual attribute. Choose the value that it compares.',
      },
    ]);
  });
});

describe('a rule about a contextual attribute in skip logic and in a filter', () => {
  const panel = (dataSource: string, rules: readonly Fields[]) => ({
    ...NAME_GENERATOR,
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
  const STAGES: Readonly<
    Record<
      RuleSite,
      { stage: (rules: readonly Fields[]) => Fields; accepts: Named[] }
    >
  > = {
    skipLogic: {
      stage: (rules) => ({
        ...NAME_GENERATOR,
        skipLogic: { action: 'SKIP', filter: { rules } },
      }),
      accepts: ['interviewId', 'protocolName', 'interviewLanguage', 'today'],
    },
    stageFilter: {
      stage: (rules) => ({ ...SOCIOGRAM, filter: { rules } }),
      accepts: ['nodeNumber'],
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
      accepts: ['nodeNumber'],
    },
    panelNetwork: {
      stage: (rules) => panel('existing', rules),
      accepts: [
        'nodeNumber',
        'interviewId',
        'protocolName',
        'interviewLanguage',
        'today',
      ],
    },
    panelDataFile: { stage: (rules) => panel('people', rules), accepts: [] },
  };
  const cells = (Object.keys(STAGES) as RuleSite[]).flatMap((site) =>
    NAMED.map((attribute) => [site, attribute] as const),
  );

  it.each(cells)('%s, %s', (site, attribute) => {
    const { stage, accepts } = STAGES[site];
    const accepted = accepts.includes(attribute);
    expect(problemsWithStage(stage([exactly(attribute)]))).toEqual(
      accepted
        ? []
        : [
            {
              path: expect.stringMatching(/rules\.0\.options\.attribute$/),
              message: expect.stringMatching(/cannot (compare|filter)/),
            },
          ],
    );
    expect(contextualRuleRefusal(site, attribute) === undefined).toBe(accepted);
  });

  it('says why each value cannot be used', () => {
    expect(contextualRuleRefusal('skipLogic', 'nodeNumber')).toBe('aboutNode');
    expect(contextualRuleRefusal('stageFilter', 'today')).toBe('sameForAll');
    expect(contextualRuleRefusal('stageFilter', 'nodeType')).toBe(
      'typeIsKnown',
    );
    expect(contextualRuleRefusal('panelDataFile', 'nodeNumber')).toBe(
      'notInDataFile',
    );
    expect(contextualRuleRefusal('panelNetwork', 'existingOrder')).toBe(
      'sortOnly',
    );
  });

  it('is about the node that is filtered', () => {
    expect(
      problemsWithStage(
        STAGES.stageFilter.stage([ruleOf(numberOf('focal'), 'EXACTLY', 1)]),
      ),
    ).toEqual([
      expect.objectContaining({
        message:
          'This rule must be about the node that is filtered. Remove this rule.',
      }),
    ]);
  });
});

describe('a sort rule by a contextual attribute', () => {
  const sociogram = (rules: readonly Fields[], types = ['person']) => ({
    ...SOCIOGRAM,
    subject: { entity: 'node', types },
    prompts: [
      {
        id: testId('p'),
        text: localized('Place'),
        sortOrder: rules,
      },
    ],
  });
  const ordinal = (rules: readonly Fields[]) => ({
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
  });
  const roster = (rules: readonly Fields[]) => ({
    id: testId('roster'),
    type: 'NameGeneratorRoster',
    label: 'Roster',
    subject: { entity: 'node', types: ['person'] },
    dataSource: 'people',
    columnMapping: [{ column: 'Name', variable: 'name' }],
    sortOptions: { sortOrder: rules },
    prompts: [{ id: testId('p'), text: localized('Who?') }],
    behaviours: {},
  });
  const id = testId('sort rule');
  const directed = (contextual: string) => ({
    id,
    contextual,
    direction: 'asc',
  });
  const byType = (...order: string[]) => ({
    id,
    contextual: 'nodeType',
    order,
  });
  const TWO = ['person', 'colleague'];

  it.each(['nodeNumber', 'existingOrder'])('%s sorts nodes', (contextual) => {
    expect(problemsWithStage(ordinal([directed(contextual)]))).toEqual([]);
    expect(problemsWithStage(sociogram([directed(contextual)]))).toEqual([]);
    expect(problemsWithStage(sociogram([directed(contextual)], TWO))).toEqual(
      [],
    );
  });

  it('names no node type', () => {
    expect(
      problemsWithStage(
        sociogram([{ ...directed('nodeNumber'), type: 'person' }], TWO),
      ),
    ).not.toEqual([]);
  });

  it('sorts by node type only a list of several node types, each listed once', () => {
    expect(
      problemsWithStage(sociogram([byType(COLLEAGUE, PERSON)], TWO)),
    ).toEqual([]);
    const oneType = [
      expect.objectContaining({
        message: expect.stringContaining('only one node type'),
      }),
    ];
    expect(problemsWithStage(sociogram([byType(PERSON)]))).toEqual(oneType);
    expect(problemsWithStage(ordinal([byType(PERSON)]))).toEqual([
      expect.objectContaining({
        message:
          'Only a stage that shows several node types can sort by node type.',
      }),
    ]);
    expect(
      problemsWithStage(sociogram([byType(PERSON, PERSON)], TWO)),
    ).not.toEqual([]);
    expect(
      problemsWithStage(sociogram([byType(testTypeId('gone'))], TWO)),
    ).not.toEqual([]);
    expect(
      problemsWithStage(
        sociogram([byType(PERSON), { ...byType(COLLEAGUE), id: DYNAMIC }], TWO),
      ),
    ).not.toEqual([]);
  });

  it('sorts the rows of a data file only by their existing order', () => {
    expect(problemsWithStage(roster([directed('existingOrder')]))).toEqual([]);
    expect(problemsWithStage(roster([directed('nodeNumber')]))).toEqual([
      {
        path: 'stages.0.sortOptions.sortOrder.0.contextual',
        message: expect.stringContaining('the file does not contain it'),
      },
    ]);
    expect(problemsWithStage(roster([byType(PERSON)]))).not.toEqual([]);
  });

  it.each(['interviewId', 'protocolName', 'interviewLanguage', 'today'])(
    '%s is the same for everything that is sorted',
    (contextual) => {
      for (const stage of [
        ordinal([directed(contextual)]),
        sociogram([directed(contextual)], TWO),
        roster([directed(contextual)]),
      ]) {
        expect(problemsWithStage(stage)).toContainEqual(
          expect.objectContaining({
            message: expect.stringContaining(
              'because it is the same for everything that is sorted',
            ),
          }),
        );
      }
    },
  );

  it('gives each reason', () => {
    expect(contextualSortRefusal('nodes', 'nodeType', [PERSON])).toBe(
      'typeIsKnown',
    );
    expect(
      contextualSortRefusal('nodes', 'nodeType', [PERSON, COLLEAGUE]),
    ).toBeUndefined();
    expect(contextualSortRefusal('dataFile', 'nodeNumber', [PERSON])).toBe(
      'notInDataFile',
    );
    expect(contextualSortRefusal('nodes', 'today', [PERSON])).toBe(
      'sameForAll',
    );
  });
});

describe('a contextual attribute in the definitions of the codebook', () => {
  const OWNERS = ['node', 'edge', 'ego', 'interview'] as const;
  type Owner = (typeof OWNERS)[number];
  const READS: Readonly<Record<Owner, readonly Named[]>> = {
    node: ['nodeNumber', 'interviewId', 'protocolName', 'today'],
    edge: ['interviewId', 'protocolName', 'today'],
    ego: ['interviewId', 'protocolName', 'today'],
    interview: ['interviewId', 'protocolName', 'today'],
  };
  const TYPES: Readonly<Record<Named, string>> = {
    nodeType: 'text',
    nodeNumber: 'number',
    interviewId: 'text',
    protocolName: 'text',
    interviewLanguage: 'text',
    today: 'datetime',
  };
  const withDefinition = (owner: Owner, definition: Fields) =>
    problemsOf(
      protocolWithDefinitions({
        [{ node: 'person', edge: 'knows', ego: 'ego', interview: 'interview' }[
          owner
        ]]: definition,
        stages: [information('Hello')],
      }),
    );
  const cells = OWNERS.flatMap((owner) =>
    NAMED.map((attribute) => [owner, attribute] as const),
  );

  it.each(cells)('%s dynamic attribute, %s', (owner, attribute) => {
    const readable = READS[owner].includes(attribute);
    const problems = withDefinition(owner, {
      dynamicAttributes: {
        [DYNAMIC]: {
          name: 'Dynamic',
          type: TYPES[attribute],
          value: { value: NAMES[attribute] },
        },
      },
    });
    expect(problems).toEqual(
      readable
        ? []
        : [
            {
              path: expect.stringContaining(`${DYNAMIC}.value.value`),
              message: expect.stringContaining('cannot read'),
            },
          ],
    );
    expect(definitionContextualRefusal(owner, attribute) === undefined).toBe(
      readable,
    );
  });

  it('gives each reason', () => {
    expect(definitionContextualRefusal('node', 'interviewLanguage')).toBe(
      'notRecorded',
    );
    expect(definitionContextualRefusal('ego', 'nodeNumber')).toBe('aboutNode');
    expect(definitionContextualRefusal('node', 'nodeType')).toBe('typeIsKnown');
    expect(definitionContextualRefusal('node', 'existingOrder')).toBe(
      'sortOnly',
    );
  });

  it.each(NAMED)('the condition of a node type, %s', (attribute) => {
    const problems = withDefinition('node', {
      conditions: { [CONDITION]: { rules: [exactly(attribute)] } },
      dynamicAttributes: {
        [DYNAMIC]: { name: 'Dynamic', type: 'boolean', conditionId: CONDITION },
      },
    });
    expect(problems).toEqual(
      READS.node.includes(attribute)
        ? []
        : [
            {
              path: expect.stringContaining('rules.0.options.attribute'),
              message: expect.stringContaining('This rule cannot read'),
            },
          ],
    );
  });

  it.each(NAMED)('the Label of a node type, %s', (attribute) => {
    const name = NAMES[attribute];
    const shown = ['interviewId', 'protocolName', 'interviewLanguage'].includes(
      attribute,
    )
      ? `{${name}, select, missing {none} other {{${name}}}}`
      : `{${name}}`;
    const problems = withDefinition('node', {
      label: localized(`Person ${shown}`),
    });
    expect(problems.length === 0).toBe(READS.node.includes(attribute));
  });
});

describe('a contextual attribute as the parameter of a function', () => {
  const add = (value: string) => ({
    [FUNCTION]: { function: 'add', values: [{ value }, { number: 1 }] },
  });
  const initials = (value: string) => ({
    [FUNCTION]: { function: 'initials', from: { value } },
  });
  const yearsSince = (value: string) => ({
    [FUNCTION]: { function: 'yearsSince', date: { value } },
  });
  const shown = `{${functionName(FUNCTION)}, select, missing {none} other {some}}`;

  it('is accepted where its type is that of the parameter', () => {
    expect(
      problemsWithStage(alterForm(shown, { functions: add(numberOf('node')) })),
    ).toEqual([]);
    for (const name of ['interviewId', 'protocolName']) {
      expect(
        problemsWithStage(alterForm(shown, { functions: initials(name) })),
      ).toEqual([]);
    }
    expect(
      problemsWithStage(alterForm(shown, { functions: yearsSince('today') })),
    ).toEqual([]);
  });

  it('is refused where the type is another, so that a node type and a language are never accepted', () => {
    for (const functions of [
      initials(typeOf('node')),
      initials('interviewLanguage'),
      add('today'),
      initials(numberOf('node')),
    ]) {
      expect(problemsWithStage(alterForm(shown, { functions }))).not.toEqual(
        [],
      );
    }
  });

  it('is refused about a node that the wording does not refer to', () => {
    expect(
      problemsWithStage(
        information(shown, { functions: add(numberOf('node')) }),
      ),
    ).not.toEqual([]);
  });
});

describe('the node types that contextual attributes name', () => {
  const choosing = `{${typeOf('node')}, select, ${optionCaseKey(PERSON)} {them} ${optionCaseKey(COLLEAGUE)} {us} other {it}}`;
  const protocol = protocolWithDefinitions({
    stages: [
      alterForm(choosing, {
        conditions: {
          [CONDITION]: {
            rules: [ruleOf(typeOf('node'), 'INCLUDES', [COLLEAGUE])],
          },
        },
      }),
    ],
  });
  const PROMPT = 'stages.0.form.fields.0.prompt.en';
  const RULE = `stages.0.conditions.${CONDITION}.rules.0.options.value.0`;
  const pathsOf = (hits: readonly { typeId: string; path: unknown[] }[]) =>
    hits
      .filter(({ typeId }) => typeId === COLLEAGUE)
      .map(({ path }) => path.join('.'));

  it('are found, so that a node type in use cannot be deleted', () => {
    expect(pathsOf(collectEntityTypeReferences(protocol))).toEqual(
      expect.arrayContaining([PROMPT, RULE]),
    );
    expect(pathsOf(collectEntityTypeUses(protocol))).toEqual(
      expect.arrayContaining([PROMPT, RULE]),
    );
  });

  it('are not looked for in a rule about another contextual attribute', () => {
    const other = protocolWithDefinitions({
      stages: [
        information(
          conditional,
          conditionOf(ruleOf('protocolName', 'EXACTLY', COLLEAGUE)),
        ),
      ],
    });
    expect(pathsOf(collectEntityTypeReferences(other))).toEqual([]);
  });

  it('are renamed with the codebook, and nothing else of the text changes', () => {
    const renamed = testId('renamed');
    const copy = structuredClone(protocol);
    rewriteCodebookIds(ProtocolStructureSchema, copy, {
      typeId: (id) => (id === COLLEAGUE ? renamed : id),
    });
    const rewritten = JSON.stringify(copy);
    expect(rewritten).toContain(
      `${optionCaseKey(PERSON)} {them} ${optionCaseKey(renamed)} {us} other {it}`,
    );
    expect(rewritten).toContain(`"value":["${renamed}"]`);
    expect(rewritten).not.toContain(optionCaseKey(COLLEAGUE));
  });
});

it('lists every contextual attribute once', () => {
  expect(CONTEXTUAL_ATTRIBUTE_KEYS).toEqual([
    'nodeType',
    'existingOrder',
    'nodeNumber',
    'interviewId',
    'protocolName',
    'interviewLanguage',
    'today',
  ]);
  expect(KNOWS).not.toBe(PERSON);
});
