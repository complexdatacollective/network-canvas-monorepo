import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { collectEntityAttributeReferences } from '../../../utils/collectEntityAttributeReferences.ts';
import { collectLocalizedStrings } from '../../../utils/collectLocalizedStrings.ts';
import { CodebookTextSchema, codebookTextOf } from '../codebook/label.ts';
import {
  CodebookDynamicAttributeSchema,
  CodebookDynamicAttributesSchema,
  createDynamicAttributeId,
  DYNAMIC_ATTRIBUTE_TYPES,
  isValueCases,
} from '../dynamic-attributes.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import {
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const NICKNAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('nickname'),
});
const KNOWN = testId('known');
const known = dynamicValueNameFor({ kind: 'condition', conditionId: KNOWN });

describe('a node type’s label', () => {
  it('is text of its own', () => {
    expect(CodebookTextSchema.parse({ en: `**{${NICKNAME}}** 🌟` })).toEqual({
      en: `**{${NICKNAME}}** 🌟`,
    });
    expect(CodebookTextSchema.safeParse('default').success).toBe(false);
    expect(CodebookTextSchema.safeParse('custom').success).toBe(false);
  });

  it('is one line of text, which may contain conditional text', () => {
    expect(
      CodebookTextSchema.safeParse({
        en: `{${known}, select, true {{${NICKNAME}}} other {Someone}}`,
      }).success,
    ).toBe(true);
    expect(
      parseIssues(CodebookTextSchema.safeParse({ en: 'Some\none' })).map(
        ({ message }) => message,
      ),
    ).toContain('This wording cannot contain a line break.');
    expect(
      parseIssues(CodebookTextSchema.safeParse({ en: ' ' })).map(
        ({ message }) => message,
      ),
    ).toContain('This wording cannot be blank.');
  });

  it('is found as text', () => {
    const texts = (label: unknown) =>
      collectLocalizedStrings(
        protocolWithDefinitions({ person: { label } }),
      ).filter(
        ({ path }) => path.join('.') === `codebook.node.${PERSON}.label`,
      );
    expect(texts({ en: 'Someone' })).toMatchObject([
      {
        value: { en: 'Someone' },
        format: 'markdown',
        lines: 'single',
        dynamicValues: 'codebookDefinition',
        place: { kind: 'text', owner: ['codebook', 'node', PERSON] },
      },
    ]);
  });

  it('is read leniently', () => {
    expect(codebookTextOf({ en: 'Someone' })).toEqual({ en: 'Someone' });
    expect(codebookTextOf({ en: 3 })).toEqual({});
    expect(codebookTextOf(undefined)).toEqual({});
  });
});

const FRIEND = testId('friend');
const OTHER = testId('other');
const OPTIONS = [
  { id: FRIEND, value: 'friend', label: { en: 'Friend', fr: 'Ami' } },
  { id: OTHER, value: 'other', label: { en: 'Other', fr: 'Autre' } },
];
const NAMED = { value: NICKNAME };
const FIXED_NUMBER = { number: 1 };

/** A case for when a condition is met, and the value otherwise, if any. */
const casesOf = (value: unknown, otherwise?: unknown) => ({
  cases: [{ conditionId: KNOWN, when: 'met', value }],
  ...(otherwise !== undefined && { otherwise }),
});

type Draft = Readonly<Record<string, unknown>>;

const parse = (definition: Draft) =>
  CodebookDynamicAttributeSchema.safeParse({
    name: 'Attribute',
    ...definition,
  });

describe('a dynamic attribute', () => {
  const VALID: Readonly<
    Record<
      (typeof DYNAMIC_ATTRIBUTE_TYPES)[number],
      readonly (readonly [string, Draft])[]
    >
  > = {
    text: [
      ['a named value', { value: NAMED }],
      ['cases', { value: casesOf(NAMED, NAMED) }],
      ['cases with no value otherwise', { value: casesOf(NAMED) }],
    ],
    number: [
      ['a named value', { value: NAMED }],
      ['a fixed decimal', { value: { number: -1.5 } }],
      ['a fixed 0', { value: { number: 0 } }],
      ['cases of both kinds', { value: casesOf(NAMED, { number: 0 }) }],
      ['cases with no value otherwise', { value: casesOf({ number: 1 }) }],
    ],
    boolean: [['a condition', { conditionId: KNOWN }]],
    datetime: [
      ['a named value', { value: NAMED }],
      ['a fixed date', { value: { date: '2024-02-29' } }],
      [
        'cases of both kinds',
        { value: casesOf({ date: '2024-02-29' }, NAMED) },
      ],
      ['cases with no value otherwise', { value: casesOf(NAMED) }],
    ],
    categorical: [
      [
        'cases that choose options',
        {
          options: OPTIONS,
          value: casesOf({ option: FRIEND }, { option: OTHER }),
        },
      ],
      [
        'cases with no value otherwise',
        { options: OPTIONS, value: casesOf({ option: FRIEND }) },
      ],
    ],
  };

  it.each(
    DYNAMIC_ATTRIBUTE_TYPES.flatMap((type) =>
      VALID[type].map(([what, fields]) => [type, what, fields] as const),
    ),
  )('of type %s accepts %s, unchanged', (type, _, fields) => {
    const stored = { name: 'Attribute', type, ...fields };
    expect(CodebookDynamicAttributeSchema.parse(stored)).toEqual(stored);
  });

  it('applies a case when its condition is met, or when it is not', () => {
    const when = (each: string) =>
      parse({
        type: 'text',
        value: { cases: [{ conditionId: KNOWN, when: each, value: NAMED }] },
      }).success;
    expect(when('met')).toBe(true);
    expect(when('notMet')).toBe(true);
    expect(when('sometimes')).toBe(false);
  });

  it.each<readonly [string, Draft]>([
    ['words in Text', { type: 'text', value: { text: 'Pal' } }],
    [
      'words in a case of Text',
      { type: 'text', value: casesOf({ text: 'Pal' }) },
    ],
    ['words for each language', { type: 'text', text: { en: 'Pal' } }],
    ['a fixed number in Text', { type: 'text', value: { number: 1 } }],
    ['a fixed date in Text', { type: 'text', value: { date: '2024-01-01' } }],
    [
      'a fixed date in Number',
      { type: 'number', value: { date: '2024-01-01' } },
    ],
    ['a number written as text', { type: 'number', value: { number: '1' } }],
    [
      'a number that is not finite',
      { type: 'number', value: { number: Number.POSITIVE_INFINITY } },
    ],
    ['a fixed number in Date', { type: 'datetime', value: { number: 2024 } }],
    [
      'a day that does not exist',
      { type: 'datetime', value: { date: '2023-02-29' } },
    ],
    ['a date without a day', { type: 'datetime', value: { date: '2023-02' } }],
    ['a value of Boolean', { type: 'boolean', value: NAMED }],
    [
      'a condition and cases of Boolean',
      { type: 'boolean', conditionId: KNOWN, value: casesOf(NAMED) },
    ],
    [
      'an option without cases',
      { type: 'categorical', options: OPTIONS, value: { option: FRIEND } },
    ],
    [
      'a named value in Categorical',
      { type: 'categorical', options: OPTIONS, value: casesOf(NAMED) },
    ],
    [
      'Categorical without options',
      { type: 'categorical', value: casesOf({ option: FRIEND }) },
    ],
    [
      'Categorical with one option',
      {
        type: 'categorical',
        options: OPTIONS.slice(0, 1),
        value: casesOf({ option: FRIEND }),
      },
    ],
    [
      'two options with one value',
      {
        type: 'categorical',
        options: OPTIONS.map((option) => ({ ...option, value: 'same' })),
        value: casesOf({ option: FRIEND }),
      },
    ],
    ['options of Text', { type: 'text', options: OPTIONS, value: NAMED }],
    ['a definition without a value', { type: 'number' }],
    [
      'a value together with cases',
      { type: 'text', value: { ...NAMED, ...casesOf(NAMED) } },
    ],
    ['a definition without a type', { value: NAMED }],
    ['a type that is not offered', { type: 'ordinal', value: NAMED }],
  ])('refuses %s', (_, definition) => {
    expect(parse(definition).success).toBe(false);
  });

  it('says what is wrong with an empty value, an impossible date and an empty list of cases', () => {
    const issuesOf = (definition: Draft) => parseIssues(parse(definition));
    expect(issuesOf({ type: 'text', value: { value: '' } })).toMatchObject([
      {
        path: 'value.value',
        message: 'Choose the value of this dynamic attribute.',
      },
    ]);
    expect(
      issuesOf({ type: 'datetime', value: { date: '2023-02-29' } }),
    ).toMatchObject([
      {
        path: 'value.date',
        message: 'A fixed date must be a calendar date, written as YYYY-MM-DD.',
      },
    ]);
    expect(
      parse({ type: 'text', value: { cases: [], otherwise: NAMED } }).error
        ?.issues,
    ).toMatchObject([
      {
        path: ['value', 'cases'],
        message: 'A value that depends on rules needs at least one case.',
      },
    ]);
  });

  it.each<readonly [string, Draft, string]>([
    ['a value of Text', { type: 'text', value: { value: '' } }, 'value.value'],
    [
      'a value of Number',
      { type: 'number', value: { value: '' } },
      'value.value',
    ],
    [
      'a value of Date',
      { type: 'datetime', value: { value: '' } },
      'value.value',
    ],
    [
      'the value of a case',
      { type: 'number', value: casesOf({ value: '' }, FIXED_NUMBER) },
      'value.cases.0.value.value',
    ],
    [
      'the value otherwise',
      { type: 'number', value: casesOf(FIXED_NUMBER, { value: '' }) },
      'value.otherwise.value',
    ],
  ])(
    'is reported once in a protocol when it does not have %s yet',
    (_, definition, path) => {
      const EMPTY = testId('empty');
      const problems = problemsOf(
        protocolWithDefinitions({
          person: {
            conditions: {
              [KNOWN]: {
                about: 'node',
                rules: [
                  {
                    type: 'node',
                    id: testId('known rule'),
                    options: {
                      type: PERSON,
                      attribute: testVariableId('name'),
                      operator: 'EXISTS',
                    },
                  },
                ],
              },
            },
            dynamicAttributes: { [EMPTY]: { name: 'Empty', ...definition } },
          },
        }),
      );
      expect(problems).toEqual([
        {
          path: `codebook.node.${PERSON}.dynamicAttributes.${EMPTY}.${path}`,
          message: 'Choose the value of this dynamic attribute.',
        },
      ]);
    },
  );

  it('has a name, and may have a note that is not blank', () => {
    const value = { type: 'text', value: NAMED };
    expect(CodebookDynamicAttributeSchema.safeParse(value).success).toBe(false);
    expect(parse({ ...value, description: 'As others say it' }).success).toBe(
      true,
    );
    expect(parse({ ...value, description: ' ' }).success).toBe(false);
  });

  it('is stored by a UUID', () => {
    const attribute = { name: 'Nickname', type: 'text', value: NAMED };
    const id = createDynamicAttributeId();
    expect(CodebookDynamicAttributesSchema.parse({ [id]: attribute })).toEqual({
      [id]: attribute,
    });
    expect(
      CodebookDynamicAttributesSchema.safeParse({ nickname: attribute }).error
        ?.issues[0]?.message,
    ).toBe(
      'The dynamic attribute id "nickname" is not a UUID. Every dynamic attribute id must be a UUID.',
    );
  });

  it('uses the attribute that each of its values names', () => {
    const ONE = testId('one');
    const BY_CASES = testId('by-cases');
    const protocol = protocolWithDefinitions({
      person: {
        dynamicAttributes: {
          [ONE]: { name: 'One', type: 'text', value: NAMED },
          [BY_CASES]: {
            name: 'By cases',
            type: 'text',
            value: casesOf(NAMED, NAMED),
          },
        },
      },
    });
    const at = ['codebook', 'node', PERSON, 'dynamicAttributes'];
    expect(
      collectEntityAttributeReferences(protocol)
        .filter(({ variableId }) => variableId === testVariableId('nickname'))
        .map(({ path }) => path),
    ).toEqual([
      [...at, ONE, 'value', 'value'],
      [...at, BY_CASES, 'value', 'cases', 0, 'value', 'value'],
      [...at, BY_CASES, 'value', 'otherwise', 'value'],
    ]);
  });

  it('tells a value with cases from any other', () => {
    expect(isValueCases({ cases: [] })).toBe(true);
    expect(isValueCases({ value: NICKNAME })).toBe(false);
    expect(isValueCases({ number: 1 })).toBe(false);
  });
});

describe('the owners of dynamic attributes', () => {
  const SIZE = testId('size');
  const COUNT = testId('count');
  const LARGE = testId('large');
  const own = {
    dynamicAttributes: {
      [SIZE]: {
        name: 'Size',
        type: 'number',
        value: { value: dynamicValueNameFor({ kind: 'function', id: COUNT }) },
      },
    },
    functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
    conditions: {
      [LARGE]: {
        rules: [
          {
            type: 'function',
            id: testId('large-rule'),
            options: { function: COUNT, operator: 'GREATER_THAN', value: 10 },
          },
        ],
      },
    },
  };
  /** The base protocol with an interview that has `interview`. */
  const withInterview = (interview: unknown) => {
    const protocol = protocolWithDefinitions();
    return { ...protocol, codebook: { ...protocol.codebook, interview } };
  };

  it.each([
    [
      'a node type',
      protocolWithDefinitions({ person: { ...own, label: { en: 'Someone' } } }),
    ],
    ['an edge type', protocolWithDefinitions({ knows: own })],
    ['the participant', protocolWithDefinitions({ ego: own })],
    ['the interview', withInterview(own)],
  ])('include %s, with its conditions and functions', (_, protocol) => {
    expect(problemsOf(protocol)).toEqual([]);
  });

  it('give the interview no name, no attributes and no label', () => {
    for (const extra of [
      { name: 'Interview' },
      { variables: {} },
      { label: { en: 'Interview' } },
    ]) {
      expect(problemsOf(withInterview({ ...own, ...extra }))).toEqual([
        expect.objectContaining({ path: 'codebook.interview' }),
      ]);
    }
  });

  it('cannot have a dynamic attribute with the id of another attribute, dynamic attribute or layout', () => {
    const age = testVariableId('age');
    const layout = testVariableId('map');
    const idProblems = (id: string) => {
      const protocol = protocolWithDefinitions({ knows: own });
      return problemsOf({
        ...protocol,
        codebook: {
          ...protocol.codebook,
          layouts: {
            ...protocol.codebook.layouts,
            [layout]: { name: 'Map' },
          },
          interview: {
            dynamicAttributes: {
              [id]: { name: 'Copy', type: 'number', value: { number: 1 } },
            },
          },
        },
      });
    };
    expect(idProblems(testId('copy'))).toEqual([]);
    for (const [id, other] of [
      [age, 'another attribute or dynamic attribute'],
      [SIZE, 'another attribute or dynamic attribute'],
      [layout, 'a layout'],
    ] as const) {
      expect(idProblems(id)).toEqual([
        {
          path: `codebook.interview.dynamicAttributes.${id}`,
          message: `The id of the dynamic attribute "Copy" is also the id of ${other}. Every id in the codebook must be unique.`,
        },
      ]);
    }
  });
});
