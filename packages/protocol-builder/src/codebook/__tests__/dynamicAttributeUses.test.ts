import { describe, expect, it } from 'vitest';

import {
  type AttributeDynamicValueRole,
  type Codebook,
  type CodebookDynamicAttribute,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { testId, testTypeId } from '../../testing/testId.ts';
import { dynamicAttributeUses } from '../dynamicAttributeUses.ts';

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

const valueOf = (role: AttributeDynamicValueRole, id: string) =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', role, id });
const interviewValue = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: INTERVIEW,
});
const functionValue = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });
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
          { id: testId('p'), text: { en: `{${valueOf('node', NODE)}}` } },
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
            text: { en: `{${valueOf('dyadTarget', NODE)}}` },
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
            values: [{ value: valueOf('ego', EGO) }, { number: 1 }],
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
          node: { label: { en: `{${valueOf('node', NODE)}}` } },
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
            label: { en: `{${functionValue(FUNCTION)}}` },
            functions: {
              [FUNCTION]: {
                function: 'add',
                values: [
                  { value: functionValue(INNER) },
                  { value: functionValue(INNER) },
                ],
              },
              [INNER]: {
                function: 'subtract',
                from: { value: valueOf('node', NODE) },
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
            [entity]: { reader: reader(valueOf(entity, id)) },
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
          value: { value: valueOf('ego', EGO) },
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
          value: { value: valueOf('ego', READER) },
        },
      },
    };
    expect(
      usesOf(EGO, {
        codebook: { ...codebook, ego },
        stage: {
          prompts: [
            { id: testId('a'), text: { en: `{${valueOf('ego', EGO)}}` } },
            { id: testId('b'), text: { en: `{${valueOf('ego', EGO)}}` } },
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
