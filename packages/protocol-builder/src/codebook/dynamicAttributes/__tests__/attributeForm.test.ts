import { describe, expect, it } from 'vitest';

import {
  type CodebookDynamicAttribute,
  type Condition,
  CurrentProtocolSchema,
  type FunctionUse,
} from '@codaco/protocol-validation';

import type { TextDefinitions } from '../../../fields/dynamicText/editorEnvironment.ts';
import { functionIdOf } from '../../../fields/dynamicText/functionPill.ts';
import {
  conditionVersionKey,
  OTHERWISE_VERSION,
} from '../../../localization/messageDocument.ts';
import {
  AGE,
  attributeValue,
  BORN,
  CLOSENESS,
  dynamicAttributeCodebook,
  dynamicAttributeProtocol,
  FRIEND,
  functionValue,
  NICKNAME,
} from '../../../testing/dynamicAttributeProtocol.ts';
import { testId } from '../../../testing/testId.ts';
import {
  type AttributeForm,
  attributeFromForm,
  formFromAttribute,
  hasValue,
  startingCases,
  startingRules,
  UNCHOSEN,
} from '../attributeForm.ts';

const EDITED = testId('edited');
const CONDITION = testId('condition');
const OTHER = testId('other condition');
const HALF = testId('half');
const TOTAL = testId('total');
const ADULT = testId('adult');
const CHILD = testId('child');

const ageRule = (id: string, operator: string, value: number) =>
  ({
    id: testId(id),
    type: 'node',
    options: { type: FRIEND, attribute: AGE, operator, value },
  }) as Condition['rules'][number];

const DEFINITIONS = {
  conditions: {
    [CONDITION]: {
      about: 'node',
      rules: [ageRule('young', 'LESS_THAN', 18)],
    },
    [OTHER]: {
      about: 'node',
      rules: [ageRule('old', 'GREATER_THAN', 64)],
    },
  } satisfies Record<string, Condition>,
  functions: {
    [HALF]: {
      function: 'divide',
      dividend: functionValue(TOTAL),
      divisor: { number: 2 },
    },
    [TOTAL]: {
      function: 'add',
      values: [attributeValue('node', AGE), { number: 1 }],
    },
  } satisfies Record<string, FunctionUse>,
};

const OPTIONS = [
  { id: CHILD, label: { en: 'Child' }, value: 'child' },
  { id: ADULT, label: { en: 'Adult' }, value: 'adult' },
];

const cases = <Value>(first: Value, second: Value, otherwise?: Value) => ({
  cases: [
    { conditionId: CONDITION, when: 'met' as const, value: first },
    { conditionId: OTHER, when: 'notMet' as const, value: second },
  ],
  ...(otherwise !== undefined && { otherwise }),
});

const ATTRIBUTES: Readonly<Record<string, CodebookDynamicAttribute>> = {
  'a Text that is an attribute': {
    name: 'x',
    type: 'text',
    value: attributeValue('node', NICKNAME),
  },
  'a Text that depends on rules, without a value otherwise': {
    name: 'x',
    type: 'text',
    value: cases(
      attributeValue('node', NICKNAME),
      attributeValue('node', NICKNAME),
    ),
  },
  'a number': { name: 'x', type: 'number', value: { number: 0 } },
  'a Number that is a function of a function': {
    name: 'x',
    type: 'number',
    value: functionValue(HALF),
    description: 'Half of it.',
  },
  'a Number that depends on rules, with a value otherwise': {
    name: 'x',
    type: 'number',
    value: cases<{ number: number } | { value: string }>(
      { number: 1 },
      functionValue(HALF),
      { number: 3 },
    ),
  },
  'a Number that depends on rules, without a value otherwise': {
    name: 'x',
    type: 'number',
    value: cases({ number: 1 }, { number: 2 }),
  },
  'a date': { name: 'x', type: 'datetime', value: { date: '2020-05-01' } },
  'a Date that depends on rules': {
    name: 'x',
    type: 'datetime',
    value: cases<{ date: string } | { value: string }>(
      { date: '2020-05-01' },
      attributeValue('node', BORN),
    ),
  },
  'a Boolean': { name: 'x', type: 'boolean', conditionId: CONDITION },
  'a Categorical with a value otherwise': {
    name: 'x',
    type: 'categorical',
    options: OPTIONS,
    value: cases({ option: CHILD }, { option: ADULT }, { option: ADULT }),
  },
  'a Categorical without a value otherwise': {
    name: 'x',
    type: 'categorical',
    options: OPTIONS,
    value: cases({ option: CHILD }, { option: ADULT }),
  },
};

describe('the form of a dynamic attribute', () => {
  it.each(Object.entries(ATTRIBUTES))(
    'reads %s and writes it back unchanged',
    (_name, attribute) => {
      const form = formFromAttribute(attribute, DEFINITIONS);
      expect(attributeFromForm(form, DEFINITIONS)).toEqual({
        attribute,
        ...DEFINITIONS,
      });
      // What was written back is what the schema takes.
      const protocol = dynamicAttributeProtocol(
        dynamicAttributeCodebook({
          friend: {
            dynamicAttributes: { [EDITED]: attribute },
            ...DEFINITIONS,
          },
        }),
      );
      expect(
        CurrentProtocolSchema.safeParse(protocol).error?.issues ?? [],
      ).toEqual([]);
    },
  );

  it('stores the name normalized, and the description without the space around it', () => {
    const attributeNamed = (name: string, description: string) =>
      attributeFromForm(
        {
          name,
          description,
          type: 'number',
          numberValue: { uses: {}, value: { number: 1 } },
        },
        DEFINITIONS,
      )?.attribute;
    const stored = { type: 'number', value: { number: 1 } };
    expect(attributeNamed(' Cafe\u0301 ', ' A note. ')).toStrictEqual({
      ...stored,
      name: 'Caf\u00e9',
      description: 'A note.',
    });
    expect(attributeNamed('Size', ' ')).toStrictEqual({
      ...stored,
      name: 'Size',
    });
  });

  it('tells “Otherwise” that is not chosen from “No value”', () => {
    const withoutOtherwise = (type: string, ruled: AttributeForm) =>
      attributeFromForm({ name: 'x', type, ...ruled }, DEFINITIONS);
    const [first] = startingCases(DEFINITIONS).conditionVersions;
    if (first === undefined) throw new Error('No case');
    const key = conditionVersionKey(first.conditionId);
    const drafted = (chosen: object, otherwise?: object) => ({
      ...DEFINITIONS,
      conditions: {
        ...DEFINITIONS.conditions,
        [first.conditionId]: DEFINITIONS.conditions[CONDITION],
      },
      conditionVersions: [first],
      outcomes: {
        [key]: chosen,
        ...(otherwise !== undefined && { [OTHERWISE_VERSION]: otherwise }),
      },
    });
    const VALUES = {
      text: { uses: {}, value: attributeValue('node', NICKNAME) },
      number: { uses: {}, value: { number: 1 } },
      datetime: { uses: {}, value: { date: '2020-05-01' } },
    };
    for (const [type, value] of Object.entries(VALUES)) {
      const ruled = (otherwise?: object) => ({
        [`${type}ByRules`]: true,
        [`${type}Cases`]: drafted(value, otherwise),
      });
      expect(withoutOtherwise(type, ruled())).toBeUndefined();
      expect(withoutOtherwise(type, ruled(UNCHOSEN))).toBeUndefined();
      const stored = withoutOtherwise(type, ruled({ none: true }))?.attribute;
      expect(stored).toHaveProperty('value.cases');
      expect(stored).not.toHaveProperty('value.otherwise');
    }
    const optioned = (otherwise?: object) => ({
      options: OPTIONS,
      optionCases: drafted({ option: CHILD }, otherwise),
    });
    expect(withoutOtherwise('categorical', optioned())).toBeUndefined();
    expect(
      withoutOtherwise('categorical', optioned({ none: true }))?.attribute,
    ).not.toHaveProperty('value.otherwise');
  });

  it('gives functions that were changed new ids, and keeps the stored ones', () => {
    const form = formFromAttribute(
      { name: 'x', type: 'number', value: functionValue(HALF) },
      DEFINITIONS,
    );
    const draft = form.numberValue as {
      uses: Record<string, Record<string, unknown>>;
      value: unknown;
    };
    const changed = attributeFromForm(
      {
        ...form,
        numberValue: {
          ...draft,
          uses: {
            ...draft.uses,
            [HALF]: {
              ...draft.uses[HALF],
              parameters: {
                dividend: functionValue(TOTAL),
                divisor: { number: 4 },
              },
            },
          },
        },
      },
      DEFINITIONS,
    );
    if (changed === undefined) throw new Error('The form is not complete');
    const { value } = changed.attribute as { value: { value: string } };
    const id = functionIdOf(value.value) ?? '';
    expect(id).not.toBe(HALF);
    expect(changed.functions).toMatchObject(DEFINITIONS.functions);
    expect(changed.functions[id]).toMatchObject({
      function: 'divide',
      divisor: { number: 4 },
    });
  });

  it('has nothing to store while a part is missing', () => {
    const NONE: TextDefinitions = { conditions: {}, functions: {} };
    const incomplete: readonly AttributeForm[] = [
      {},
      { type: 'text' },
      { type: 'number', numberValue: UNCHOSEN },
      { type: 'number', numberValue: { uses: {}, value: { numberText: '' } } },
      { type: 'datetime', datetimeValue: { uses: {}, value: { date: '' } } },
      { type: 'boolean', rules: startingRules(NONE) },
      {
        type: 'categorical',
        options: OPTIONS,
        optionCases: startingCases(NONE),
      },
      {
        type: 'number',
        numberByRules: true,
        numberCases: startingCases(NONE),
      },
    ];
    for (const form of incomplete) {
      expect(attributeFromForm(form, NONE)).toBeUndefined();
    }
  });

  it('knows whether there is anything to lose', () => {
    const none: TextDefinitions = { conditions: {}, functions: {} };
    expect(hasValue({ type: 'number', numberValue: UNCHOSEN })).toBe(false);
    expect(hasValue({ type: 'boolean', rules: startingRules(none) })).toBe(
      false,
    );
    expect(
      hasValue({ type: 'categorical', optionCases: startingCases(none) }),
    ).toBe(false);
    for (const attribute of Object.values(ATTRIBUTES)) {
      expect(hasValue(formFromAttribute(attribute, DEFINITIONS))).toBe(true);
    }
  });

  it('reads closeness as an attribute that a value can be', () => {
    const attribute: CodebookDynamicAttribute = {
      name: 'x',
      type: 'number',
      value: attributeValue('node', CLOSENESS),
    };
    expect(
      attributeFromForm(formFromAttribute(attribute, DEFINITIONS), DEFINITIONS)
        ?.attribute,
    ).toEqual(attribute);
  });
});
