import { describe, expect, it } from 'vitest';

import {
  definitionsUsing,
  dynamicAttributeUses,
} from '@codaco/protocol-builder-core/derived/dynamicAttributes';
import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type CodebookDynamicAttribute,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

const PERSON = testTypeId('person');
const FRIENDS = testTypeId('friends');
/** The dynamic attributes that are looked for, one of each owner. */
const NODE = testId('node attribute');
const EDGE = testId('edge attribute');
const EGO = testId('ego attribute');
const INTERVIEW = testId('interview attribute');
const READER = testId('reader');
const CONDITION = testId('condition');
const FUNCTION = testId('function');
const INNER = testId('inner function');

const interviewValue = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: INTERVIEW,
});
const conditionValue = dynamicValueNameFor({
  kind: 'condition',
  conditionId: CONDITION,
});

const number = (name: string): CodebookDynamicAttribute => ({
  name,
  type: 'number',
  value: { number: 1 },
});

/** What a test adds to an owner: a reader, its conditions and functions. */
type Additions = Readonly<Record<string, unknown>>;

/** The codebook with one dynamic attribute for each owner, and `additions`. */
const codebookWith = ({
  node = {},
  edge = {},
  ego = {},
  interview = {},
}: Readonly<{
  node?: Additions;
  edge?: Additions;
  ego?: Additions;
  interview?: Additions;
}> = {}): Codebook => {
  const owner = (
    id: string,
    name: string,
    { reader, ...more }: Additions,
  ): object => ({
    ...more,
    dynamicAttributes: {
      [id]: number(name),
      ...(reader !== undefined && { [READER]: reader }),
    },
  });
  // The tests' additions are parts of definitions that the schema accepts.
  return {
    node: {
      [PERSON]: {
        ...nodeTypeFixture({ name: 'Person' }),
        label: { en: 'Somebody' },
        ...owner(NODE, 'Of a node', node),
      },
    },
    edge: {
      [FRIENDS]: {
        name: 'Friends',
        color: 'edge-color-seq-1',
        ...owner(EDGE, 'Of an edge', edge),
      },
    },
    ego: owner(EGO, 'Of the participant', ego),
    interview: owner(INTERVIEW, 'Of the interview', interview),
  };
};

const STAGE = { id: testId('stage'), type: 'Sociogram', label: 'Map' };
const IN_STAGE = { kind: 'stage', id: STAGE.id, label: 'Map' };

const usesOf = (
  id: string,
  {
    codebook = codebookWith(),
    stage = {},
    interfaceText,
  }: Readonly<{
    codebook?: Codebook;
    stage?: Readonly<Record<string, unknown>>;
    interfaceText?: unknown;
  }>,
) => {
  const stages = [
    { id: testId('other stage'), type: 'Information', label: 'Start' },
    { ...STAGE, ...stage },
  ];
  return (
    dynamicAttributeUses({ codebook, stages, interfaceText }).get(id) ?? []
  );
};

const nodeRule = (operator = 'GREATER_THAN') => ({
  id: testId('rule'),
  type: 'node',
  options: { type: PERSON, attribute: NODE, operator, value: 2 },
});
const interviewRule = {
  id: testId('interview rule'),
  type: 'interview',
  options: { attribute: INTERVIEW, operator: 'GREATER_THAN', value: 2 },
};
const filterOf = (rule: unknown) => ({ join: 'AND', rules: [rule] });

describe('where a dynamic attribute is used', () => {
  it('is nowhere when nothing reads it', () => {
    for (const id of [NODE, EDGE, EGO, INTERVIEW]) {
      expect(usesOf(id, {}), id).toEqual([]);
    }
  });

  it.each<[string, string, Record<string, unknown>]>([
    [
      'the text of a stage',
      NODE,
      {
        prompts: [
          {
            id: testId('p'),
            text: { en: `{${dynamicAttributeName('node', NODE)}}` },
          },
        ],
      },
    ],
    [
      'the text of a stage, about one of two nodes',
      NODE,
      {
        type: 'DyadCensus',
        prompts: [
          {
            id: testId('p'),
            text: { en: `{${dynamicAttributeName('dyadTarget', NODE)}}` },
          },
        ],
      },
    ],
    [
      'the text of a stage, for the interview',
      INTERVIEW,
      { prompts: [{ id: testId('p'), text: { en: `{${interviewValue}}` } }] },
    ],
    [
      'a condition of a stage',
      NODE,
      { conditions: { [CONDITION]: { about: 'node', rules: [nodeRule()] } } },
    ],
    [
      'a function of a stage',
      EGO,
      {
        functions: {
          [FUNCTION]: {
            function: 'add',
            values: [
              { value: dynamicAttributeName('ego', EGO) },
              { number: 1 },
            ],
          },
        },
      },
    ],
    [
      'the skip logic of a stage',
      INTERVIEW,
      { skipLogic: { action: 'SKIP', filter: filterOf(interviewRule) } },
    ],
    ['the filter of a stage', NODE, { filter: filterOf(nodeRule()) }],
    [
      'the filter of a side panel',
      NODE,
      {
        type: 'NameGeneratorQuickAdd',
        panels: [
          {
            id: testId('panel'),
            title: { en: 'People' },
            dataSource: 'existing',
            filter: filterOf(nodeRule()),
          },
        ],
      },
    ],
    [
      'the filter of a preset',
      NODE,
      {
        type: 'Narrative',
        presets: [
          { id: testId('preset'), label: 'One', filter: filterOf(nodeRule()) },
        ],
      },
    ],
    [
      'a sort rule of a prompt',
      NODE,
      {
        prompts: [
          {
            id: testId('p'),
            text: { en: 'Place them.' },
            sortOrder: [
              {
                id: testId('sort'),
                type: PERSON,
                property: NODE,
                direction: 'asc',
              },
            ],
          },
        ],
      },
    ],
    [
      'a rule that only tests whether it has an answer',
      NODE,
      { filter: filterOf(nodeRule('EXISTS')) },
    ],
  ])('finds %s', (_place, id, stage) => {
    expect(usesOf(id, { stage })).toEqual([IN_STAGE]);
  });

  it('finds the interface text of the protocol', () => {
    expect(
      usesOf(INTERVIEW, {
        interfaceText: { navigation: { back: { en: `{${interviewValue}}` } } },
      }),
    ).toEqual([{ kind: 'interfaceText' }]);
  });

  it('finds the label of a node type, directly and through a condition or a function', () => {
    const label = { kind: 'label', type: PERSON, name: 'Person' };
    expect(
      usesOf(NODE, {
        codebook: codebookWith({
          node: { label: { en: `{${dynamicAttributeName('node', NODE)}}` } },
        }),
      }),
    ).toEqual([label]);
    expect(
      usesOf(INTERVIEW, {
        codebook: codebookWith({
          node: {
            label: {
              en: `{${conditionValue}, select, true {A} other {B}}`,
            },
            conditions: { [CONDITION]: { rules: [interviewRule] } },
          },
        }),
      }),
    ).toEqual([label]);
    expect(
      usesOf(NODE, {
        codebook: codebookWith({
          node: {
            label: { en: `{${functionName(FUNCTION)}}` },
            functions: {
              [FUNCTION]: {
                function: 'add',
                values: [
                  { value: functionName(INNER) },
                  { value: functionName(INNER) },
                ],
              },
              [INNER]: {
                function: 'subtract',
                from: { value: dynamicAttributeName('node', NODE) },
                subtract: { number: 1 },
              },
            },
          },
        }),
      }),
    ).toEqual([label]);
  });

  it.each([
    ['node', { entity: 'node', type: PERSON }, NODE],
    ['edge', { entity: 'edge', type: FRIENDS }, EDGE],
    ['ego', { entity: 'ego' }, EGO],
  ] as const)(
    'finds another dynamic attribute of the same %s, and one that reads the interview’s',
    (entity, owner, id) => {
      const reader = (value: string) => ({
        name: 'Reader',
        type: 'number',
        value: { value },
      });
      const use = {
        kind: 'dynamicAttribute',
        owner,
        id: READER,
        name: 'Reader',
      };
      expect(
        usesOf(id, {
          codebook: codebookWith({
            [entity]: { reader: reader(dynamicAttributeName(entity, id)) },
          }),
        }),
      ).toEqual([use]);
      expect(
        usesOf(INTERVIEW, {
          codebook: codebookWith({
            [entity]: { reader: reader(interviewValue) },
          }),
        }),
      ).toEqual([use]);
    },
  );

  it('finds a dynamic attribute whose condition has a rule about it', () => {
    expect(
      usesOf(INTERVIEW, {
        codebook: codebookWith({
          interview: {
            reader: {
              name: 'Reader',
              type: 'boolean',
              conditionId: CONDITION,
            },
            conditions: { [CONDITION]: { rules: [interviewRule] } },
          },
        }),
      }),
    ).toEqual([
      {
        kind: 'dynamicAttribute',
        owner: { entity: 'interview' },
        id: READER,
        name: 'Reader',
      },
    ]);
  });

  it('lists each place once, and only those that read it directly', () => {
    const LAST = testId('last');
    const codebook = codebookWith({
      ego: {
        reader: {
          name: 'Reader',
          type: 'number',
          value: { value: dynamicAttributeName('ego', EGO) },
        },
      },
    });
    const ego = {
      ...codebook.ego,
      dynamicAttributes: {
        ...codebook.ego?.dynamicAttributes,
        [LAST]: {
          name: 'Last',
          type: 'number' as const,
          value: { value: dynamicAttributeName('ego', READER) },
        },
      },
    };
    expect(
      usesOf(EGO, {
        codebook: { ...codebook, ego },
        stage: {
          prompts: [
            {
              id: testId('a'),
              text: { en: `{${dynamicAttributeName('ego', EGO)}}` },
            },
            {
              id: testId('b'),
              text: { en: `{${dynamicAttributeName('ego', EGO)}}` },
            },
          ],
        },
      }),
    ).toEqual([
      IN_STAGE,
      {
        kind: 'dynamicAttribute',
        owner: { entity: 'ego' },
        id: READER,
        name: 'Reader',
      },
    ]);
  });
});

describe('the definitions that something in the codebook belongs to', () => {
  const PERSON_READER = {
    kind: 'dynamicAttribute',
    owner: { entity: 'node', type: PERSON },
    id: READER,
    name: 'Reader',
  };
  const LABEL = {
    kind: 'label',
    type: PERSON,
    name: 'Person',
  };
  const outerUse = {
    function: 'initials',
    from: { value: functionName(INNER) },
  };
  const innerUse = { function: 'initials', from: { value: interviewValue } };
  const codebook = codebookWith({
    node: {
      label: { en: `{${conditionValue}, select, true {Yes} other {No}}` },
      conditions: { [CONDITION]: filterOf(nodeRule()) },
      functions: { [FUNCTION]: outerUse, [INNER]: innerUse },
      reader: {
        name: 'Reader',
        type: 'text',
        value: { value: functionName(FUNCTION) },
      },
    },
  });
  const inPerson = (...path: (string | number)[]) =>
    definitionsUsing(codebook, ['node', PERSON, ...path]);

  it.each([
    ['the label itself', ['label', 'en'], [LABEL]],
    [
      'a dynamic attribute itself',
      ['dynamicAttributes', READER, 'value'],
      [PERSON_READER],
    ],
    [
      'a condition that the label uses',
      ['conditions', CONDITION, 'rules', 0],
      [LABEL],
    ],
    [
      'a function that a dynamic attribute uses',
      ['functions', FUNCTION, 'from'],
      [PERSON_READER],
    ],
    [
      'a function that another function passes on',
      ['functions', INNER, 'from'],
      [PERSON_READER],
    ],
  ] as const)('are found for %s', (_what, path, expected) => {
    expect(inPerson(...path)).toEqual(expected);
  });

  it('are found for a condition whose rules read no value', () => {
    const asks = codebookWith({
      interview: {
        conditions: {
          [CONDITION]: filterOf({
            id: testId('rule'),
            type: 'node',
            options: { type: PERSON, operator: 'EXISTS' },
          }),
        },
        reader: { name: 'Reader', type: 'boolean', conditionId: CONDITION },
      },
    });
    expect(
      definitionsUsing(asks, [
        'interview',
        'conditions',
        CONDITION,
        'rules',
        0,
      ]),
    ).toEqual([{ ...PERSON_READER, owner: { entity: 'interview' } }]);
  });

  it('are none for another part of the codebook, and for a function that nothing uses', () => {
    expect(inPerson('variables', 'x', 'validation')).toEqual([]);
    expect(inPerson('functions', testId('unused'), 'from')).toEqual([]);
    expect(
      definitionsUsing(codebook, ['ego', 'conditions', CONDITION]),
    ).toEqual([]);
  });
});
