import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  type CodebookDynamicAttribute,
  type Condition,
  dynamicValueNameFor,
  FUNCTION_KINDS,
  type FunctionUse,
} from '@codaco/protocol-validation';

import type { CodebookSubject } from '../../../protocol-context.ts';
import { enIntl } from '../../../testing/i18n.ts';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '../../../testing/testId.ts';
import { definitionSummary } from '../describeDefinition.ts';

const PERSON = testTypeId('person');
const FRIENDS = testTypeId('friends');
const AGE = testId('age');
const BORN = testId('born');
const NICKNAME = testId('nickname');
const EMPLOYED = testId('employed');
const STRENGTH = testVariableId('strength');
const DOUBLE = testId('double');
const SIZE = testId('size');
const MOOD = testId('mood');
const HAPPY = testOptionId(MOOD, 'happy');
const FUNCTION = testId('function');
const INNER = testId('inner');
const CONDITION = testId('condition');
const OTHER_CONDITION = testId('other-condition');

const nodeAttribute = (variableId: string) => ({
  value: dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId }),
});
const functionValue = (id: string) => ({
  value: dynamicValueNameFor({ kind: 'function', id }),
});

const PERSON_OWNER = { entity: 'node', type: PERSON } as const;

const codebook = ({
  functions = {},
  conditions = {},
}: Readonly<{
  functions?: Record<string, FunctionUse>;
  conditions?: Record<string, Condition>;
}> = {}): Codebook => ({
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      icon: 'add-a-person',
      shape: { default: 'circle' },
      label: { en: 'Person' },
      variables: {
        [AGE]: { name: 'age', type: 'number' },
        [BORN]: { name: 'born', type: 'datetime' },
        [NICKNAME]: { name: 'nickname', type: 'text' },
        [EMPLOYED]: { name: 'employed', type: 'boolean' },
        [MOOD]: {
          name: 'mood',
          type: 'categorical',
          options: [{ id: HAPPY, label: { en: 'Happy' }, value: 'happy' }],
        },
      },
      dynamicAttributes: {
        [DOUBLE]: {
          name: 'double age',
          type: 'number',
          value: nodeAttribute(AGE),
        },
      },
      functions,
      conditions,
    },
  },
  edge: {
    [FRIENDS]: {
      name: 'Friends',
      color: 'edge-color-seq-1',
      variables: { [STRENGTH]: { name: 'strength', type: 'number' } },
      conditions,
    },
  },
  interview: {
    dynamicAttributes: {
      [SIZE]: { name: 'network size', type: 'number', value: { number: 3 } },
    },
  },
});

const summary = (
  definition: CodebookDynamicAttribute,
  definitions: Parameters<typeof codebook>[0] = {},
  owner: CodebookSubject = PERSON_OWNER,
) =>
  definitionSummary(enIntl, definition, {
    codebook: codebook(definitions),
    owner,
  });

const ofFunction = (
  use: FunctionUse,
  type: 'number' | 'text' | 'datetime' = 'number',
  inner?: FunctionUse,
) =>
  summary(
    { name: 'described', type, value: functionValue(FUNCTION) },
    {
      functions: {
        [FUNCTION]: use,
        ...(inner !== undefined && { [INNER]: inner }),
      },
    },
  );

const rule = (attribute: string, operator: string, value?: unknown) =>
  ({
    id: testId(`${attribute}-${operator}`),
    type: 'node',
    options: {
      type: PERSON,
      attribute,
      operator,
      ...(value !== undefined && { value }),
    },
  }) as Condition['rules'][number];

const ofRules = (
  condition: Omit<Condition, 'about'>,
  functions: Record<string, FunctionUse> = {},
) =>
  summary(
    { name: 'described', type: 'boolean', conditionId: CONDITION },
    {
      conditions: { [CONDITION]: { about: 'node', ...condition } },
      functions,
    },
  );

const FUNCTION_SUMMARIES: Record<
  (typeof FUNCTION_KINDS)[number],
  readonly [string | undefined, string]
> = {
  add: [
    ofFunction({
      function: 'add',
      values: [nodeAttribute(AGE), { number: 1 }],
    }),
    'the sum of age and 1',
  ],
  subtract: [
    ofFunction({
      function: 'subtract',
      from: nodeAttribute(AGE),
      subtract: { number: 0.5 },
    }),
    'age minus 0.5',
  ],
  multiply: [
    ofFunction({
      function: 'multiply',
      values: [nodeAttribute(AGE), { number: 2 }, { number: 3 }],
    }),
    'the product of age, 2, and 3',
  ],
  divide: [
    ofFunction({
      function: 'divide',
      dividend: nodeAttribute(AGE),
      divisor: { number: 2 },
    }),
    'age divided by 2',
  ],
  average: [
    ofFunction({
      function: 'average',
      values: [nodeAttribute(AGE), { number: 2 }],
    }),
    'the average of age and 2',
  ],
  yearsSince: [
    ofFunction({ function: 'yearsSince', date: nodeAttribute(BORN) }),
    'the number of whole years since born',
  ],
  today: [
    ofFunction({ function: 'today' }, 'datetime'),
    'the date of the interview',
  ],
  numberOfNodes: [
    ofFunction({ function: 'numberOfNodes', nodeType: PERSON }),
    'the number of Person nodes',
  ],
  nodeNumber: [
    ofFunction({ function: 'nodeNumber', about: 'node' }),
    'the position of the node among the nodes of its type, in the order in which they were added',
  ],
  firstLetters: [
    ofFunction(
      {
        function: 'firstLetters',
        from: nodeAttribute(NICKNAME),
        count: { number: 2 },
      },
      'text',
    ),
    'the first 2 letters of nickname',
  ],
  initials: [
    ofFunction({ function: 'initials', from: nodeAttribute(NICKNAME) }, 'text'),
    'the initials of nickname',
  ],
  findAttribute: [
    ofFunction(
      { function: 'findAttribute', about: 'node', search: { text: 'name' } },
      'text',
    ),
    'the answer to the Text attribute with “name” in its name',
  ],
};

describe('the summary of a dynamic attribute', () => {
  it.each(FUNCTION_KINDS)('describes the function %s', (kind) => {
    const [described, expected] = FUNCTION_SUMMARIES[kind];
    expect(described).toBe(expected);
  });

  it('describes a value of each type', () => {
    expect(
      summary({ name: 'x', type: 'text', value: nodeAttribute(NICKNAME) }),
    ).toBe('nickname');
    expect(summary({ name: 'x', type: 'number', value: { number: 1.5 } })).toBe(
      '1.5',
    );
    expect(
      summary({ name: 'x', type: 'datetime', value: { date: '2001-02-03' } }),
    ).toBe('February 3, 2001');
    expect(ofRules({ rules: [rule(AGE, 'GREATER_THAN', 17)] })).toBe(
      'True when age is greater than 17',
    );
    expect(
      summary({
        name: 'x',
        type: 'categorical',
        options: [
          { id: testId('child'), label: { en: 'Child' }, value: 'child' },
          { id: testId('adult'), label: { en: 'Adult' }, value: 'adult' },
        ],
        value: {
          cases: [
            {
              conditionId: CONDITION,
              when: 'met',
              value: { option: testId('child') },
            },
            {
              conditionId: OTHER_CONDITION,
              when: 'met',
              value: { option: testId('adult') },
            },
          ],
        },
      }),
    ).toBe('Child, Adult, or no value');
  });

  it('names dynamic attributes, of the owner and of the interview', () => {
    expect(
      ofFunction({
        function: 'add',
        values: [
          {
            value: dynamicValueNameFor({
              kind: 'dynamicAttribute',
              role: 'node',
              id: DOUBLE,
            }),
          },
          {
            value: dynamicValueNameFor({
              kind: 'interviewDynamicAttribute',
              id: SIZE,
            }),
          },
        ],
      }),
    ).toBe('the sum of double age and network size');
  });

  it('puts a calculation inside another in parentheses', () => {
    expect(
      ofFunction(
        {
          function: 'divide',
          dividend: functionValue(INNER),
          divisor: { number: 2 },
        },
        'number',
        { function: 'add', values: [nodeAttribute(AGE), { number: 1 }] },
      ),
    ).toBe('(the sum of age and 1) divided by 2');
  });

  it('lists the values of cases once each, with the otherwise value last', () => {
    const met = (value: { number: number }, conditionId: string) => ({
      conditionId,
      when: 'met' as const,
      value,
    });
    expect(
      summary({
        name: 'x',
        type: 'number',
        value: {
          cases: [
            met({ number: 40 }, CONDITION),
            met({ number: 20 }, OTHER_CONDITION),
          ],
          otherwise: { number: 40 },
        },
      }),
    ).toBe('40 or 20');
  });

  it('describes rules about each kind of attribute and about functions', () => {
    expect(
      ofRules({
        join: 'OR',
        rules: [
          rule(EMPLOYED, 'EXACTLY', true),
          rule(DOUBLE, 'LESS_THAN_OR_EQUAL', 3),
          rule(NICKNAME, 'NOT_EXISTS'),
        ],
      }),
    ).toBe(
      'True when employed is Yes, double age is at most 3, or nickname has no answer',
    );
    expect(
      ofRules(
        {
          join: 'AND',
          rules: [
            {
              id: testId('interview-rule'),
              type: 'interview',
              options: { attribute: SIZE, operator: 'LESS_THAN', value: 4 },
            },
            {
              id: testId('function-rule'),
              type: 'function',
              options: {
                function: FUNCTION,
                operator: 'GREATER_THAN_OR_EQUAL',
                value: 18,
              },
            },
          ],
        },
        { [FUNCTION]: { function: 'yearsSince', date: nodeAttribute(BORN) } },
      ),
    ).toBe(
      'True when network size is less than 4 and the number of whole years since born is at least 18',
    );
  });

  // A rule about an edge names the edge type only where the reader does not
  // know it: on a node, not in the edge type's own definitions.
  it('describes a rule of an edge type by the attribute alone', () => {
    expect(
      summary(
        { name: 'x', type: 'boolean', conditionId: CONDITION },
        {
          conditions: {
            [CONDITION]: {
              about: 'edge',
              rules: [
                {
                  id: testId('edge-rule'),
                  type: 'edge',
                  options: {
                    type: FRIENDS,
                    attribute: STRENGTH,
                    operator: 'NOT',
                    value: 2,
                  },
                },
              ],
            } as Condition,
          },
        },
        { entity: 'edge', type: FRIENDS },
      ),
    ).toBe('True when strength is not 2');
  });

  it('is absent while a value is missing, or a function reads itself', () => {
    expect(
      summary({
        name: 'x',
        type: 'text',
        value: nodeAttribute(testId('gone')),
      }),
    ).toBeUndefined();
    expect(
      ofFunction({
        function: 'add',
        values: [functionValue(FUNCTION), { number: 1 }],
      }),
    ).toBeUndefined();
    expect(ofRules({ rules: [] })).toBeUndefined();
  });
});
