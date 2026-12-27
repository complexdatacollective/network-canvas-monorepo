import { describe, expect, it } from 'vitest';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds.ts';
import {
  dynamicValueNameFor,
  dynamicValueReferencesIn,
  optionCaseKey,
} from '../../schemas/9/dynamic-values.ts';
import { ProtocolStructureSchema } from '../../schemas/9/protocol-structure.ts';
import { conditionName, functionName } from '../../testing/fixtures.ts';
import { freshenProtocolFragmentIds } from '../freshenProtocolFragmentIds.ts';
import { valueAt } from '../protocolObjectIdRewrite.ts';

const INITIALS = testId('initials');
const LETTERS = testId('letters');
const COUNT = testId('count');
const AGAIN = testId('again');
const MANY = testId('many');

const EGO_NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: testVariableId('egoName'),
});

type Stage = Readonly<{
  functions: Record<string, Record<string, unknown>>;
  conditions: Record<string, { rules: { options: Record<string, unknown> }[] }>;
  content: Record<string, string>;
}>;

/**
 * An Information stage with four functions (the initials of the
 * participant's name, as many letters of those initials as there are people,
 * the number of people, and the attribute whose name contains the
 * initials), a condition that compares the number of people, and text that
 * shows those letters and chooses by the condition.
 */
const information = {
  id: testId('stage/information'),
  type: 'Information',
  label: 'Welcome',
  functions: {
    [INITIALS]: { function: 'initials', from: { value: EGO_NAME } },
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: functionName(INITIALS) },
      count: { value: functionName(COUNT) },
    },
    [COUNT]: { function: 'numberOfNodes', nodeType: testTypeId('person') },
    [AGAIN]: {
      function: 'initials',
      from: { value: functionName(INITIALS) },
    },
  },
  conditions: {
    [MANY]: {
      rules: [
        {
          type: 'function',
          id: testId('rule'),
          options: { function: COUNT, operator: 'GREATER_THAN', value: 1 },
        },
      ],
    },
  },
  content: {
    en: `Hello {${functionName(LETTERS)}}{${conditionName(MANY)}, select, true {, and everyone} other {}}.`,
  },
};

describe('freshenProtocolFragmentIds and functions', () => {
  it('gives a function whose key is taken a new one, and everything that names it its new name', () => {
    const { fragment, idMap } = freshenProtocolFragmentIds(
      information as unknown,
      [INITIALS, LETTERS, COUNT, AGAIN],
    );
    const copy = fragment as Stage;
    const keys = Object.keys(copy.functions);
    expect(keys).toHaveLength(4);
    for (const taken of [INITIALS, LETTERS, COUNT, AGAIN]) {
      expect(keys).not.toContain(taken);
    }
    const initials = idMap.get(INITIALS);
    const letters = idMap.get(LETTERS);
    const count = idMap.get(COUNT);
    const again = idMap.get(AGAIN);
    expect(keys).toEqual([initials, letters, count, again]);

    // A function that reads another function's result, through any
    // parameter, reads the copy's.
    expect(copy.functions[letters ?? '']).toEqual(
      expect.objectContaining({
        from: { value: functionName(initials ?? '') },
        count: { value: functionName(count ?? '') },
      }),
    );
    expect(copy.functions[again ?? '']?.from).toEqual({
      value: functionName(initials ?? ''),
    });
    // A rule compares the copy's function.
    expect(copy.conditions[MANY]?.rules[0]?.options.function).toBe(count);
    // The text shows the copy's function.
    expect(
      dynamicValueReferencesIn(copy.content.en ?? '').map(({ name }) => name),
    ).toContain(functionName(letters ?? ''));
    // The stage it was given is left as it was.
    expect(Object.keys(information.functions)).toEqual([
      INITIALS,
      LETTERS,
      COUNT,
      AGAIN,
    ]);
  });

  it('takes each new id from the caller, when it supplies them', () => {
    const copy = () => {
      let created = 0;
      return freshenProtocolFragmentIds(
        information as unknown,
        [information.id, INITIALS, LETTERS],
        undefined,
        () => testId(`copy/${String(created++)}`),
      );
    };
    const { fragment, idMap } = copy();
    expect([...idMap.values()]).toEqual([
      testId('copy/0'),
      testId('copy/1'),
      testId('copy/2'),
    ]);
    expect(copy().fragment).toEqual(fragment);
  });

  it('keeps the key of a function that is free', () => {
    const { fragment } = freshenProtocolFragmentIds(information as unknown, []);
    expect(Object.keys((fragment as Stage).functions)).toEqual([
      INITIALS,
      LETTERS,
      COUNT,
      AGAIN,
    ]);
    expect((fragment as Stage).content).toEqual(information.content);
  });
});

describe('freshenProtocolFragmentIds and every place that names a function', () => {
  const USED = testId('used');
  const SUM = testId('sum');
  const compares = (id: string) => ({
    rules: [
      {
        type: 'function',
        id: testId('comparing rule'),
        options: { function: id, operator: 'EXISTS' },
      },
    ],
  });
  const panel = {
    id: testId('panel'),
    title: { en: 'People' },
    dataSource: 'existing',
  };

  it.each([
    [
      'skip logic',
      { skipLogic: { action: 'SKIP', filter: compares(USED) } },
      ['skipLogic', 'filter'],
    ],
    ['the filter of the stage', { filter: compares(USED) }, ['filter']],
    [
      'the filter of a preset',
      { presets: [{ id: testId('preset'), filter: compares(USED) }] },
      ['presets', 0, 'filter'],
    ],
    [
      'the filter of a side panel',
      { panels: [{ ...panel, filter: compares(USED) }] },
      ['panels', 0, 'filter'],
    ],
    [
      'a condition',
      { conditions: { [MANY]: compares(USED) } },
      ['conditions', MANY],
    ],
  ])(
    'gives the function that a rule of %s compares its new key',
    (_, extra, path) => {
      const stage = {
        id: testId('stage/any'),
        type: 'Information',
        label: 'Welcome',
        functions: {
          [USED]: { function: 'numberOfNodes', nodeType: testTypeId('person') },
        },
        content: { en: 'Hello' },
        ...extra,
      };
      const { fragment } = freshenProtocolFragmentIds(stage as unknown, [USED]);
      const [key] = Object.keys((fragment as Stage).functions);
      expect(key).not.toBe(USED);
      expect(
        valueAt(fragment, [...path, 'rules', 0, 'options', 'function']),
      ).toBe(key);
    },
  );

  it.each([
    ...['sortOrder', 'bucketSortOrder', 'binSortOrder'].map((key) => ({
      where: `the ${key} of a prompt`,
      settings: (sort: unknown) => ({
        prompts: [{ id: testId('prompt'), [key]: sort }],
      }),
      path: ['prompts', 0, key],
    })),
    {
      where: 'the order in which a roster starts',
      settings: (sort: unknown) => ({ sortOptions: { sortOrder: sort } }),
      path: ['sortOptions', 'sortOrder'],
    },
  ])(
    'gives the function that $where sorts by its new key',
    ({ settings, path }) => {
      const stage = {
        id: testId('stage/any'),
        type: 'Information',
        label: 'Welcome',
        functions: { [USED]: { function: 'numberOfEdges', about: 'node' } },
        content: { en: 'Hello' },
        ...settings([
          { id: testId('by name'), property: 'name', direction: 'asc' },
          { id: testId('by edges'), function: USED, direction: 'desc' },
        ]),
      };
      const { fragment } = freshenProtocolFragmentIds(stage as unknown, [USED]);
      const [key] = Object.keys((fragment as Stage).functions);
      expect(key).not.toBe(USED);
      expect(valueAt(fragment, path)).toMatchObject([
        { property: 'name', direction: 'asc' },
        { function: key, direction: 'desc' },
      ]);
    },
  );

  it('keeps the edge type that a copied function counts', () => {
    const edges = {
      function: 'numberOfEdges',
      about: 'node',
      edgeType: testTypeId('knows'),
    };
    const stage = {
      id: testId('stage/any'),
      type: 'Information',
      label: 'Welcome',
      functions: { [USED]: edges },
      filter: {
        rules: [
          {
            type: 'function',
            id: testId('comparing rule'),
            options: { function: USED, operator: 'MOST' },
          },
        ],
      },
    };
    const { fragment } = freshenProtocolFragmentIds(stage as unknown, [
      USED,
      edges.edgeType,
    ]);
    const { functions } = fragment as Stage;
    const [key] = Object.keys(functions);
    expect(key).not.toBe(USED);
    expect(Object.values(functions)).toEqual([edges]);
    expect(valueAt(fragment, ['filter', 'rules', 0, 'options'])).toEqual({
      function: key,
      operator: 'MOST',
    });
  });

  it('gives the function that the second value of another reads its new key', () => {
    const stage = {
      id: testId('stage/any'),
      type: 'Information',
      label: 'Welcome',
      functions: {
        [SUM]: {
          function: 'add',
          values: [{ number: 1 }, { value: functionName(USED) }],
        },
        [USED]: { function: 'numberOfNodes', nodeType: testTypeId('person') },
      },
      content: { en: `{${functionName(SUM)}}` },
    };
    const { fragment, idMap } = freshenProtocolFragmentIds(stage as unknown, [
      USED,
    ]);
    expect(valueAt(fragment, ['functions', SUM, 'values', 1, 'value'])).toBe(
      functionName(idMap.get(USED) ?? ''),
    );
  });
});

describe('freshenProtocolFragmentIds and dynamic attributes', () => {
  it('gives an option of a dynamic attribute a new id, in its value and in the text that chooses by it', () => {
    const GROUP = testId('group');
    const CHILD = testId('child');
    const ADULT = testId('adult');
    const group = dynamicValueNameFor({
      kind: 'interviewDynamicAttribute',
      id: GROUP,
    });
    const protocol = {
      codebook: {
        interview: {
          dynamicAttributes: {
            [GROUP]: {
              name: 'Group',
              type: 'categorical',
              options: [
                { id: CHILD, value: 'child', label: { en: 'Child' } },
                { id: ADULT, value: 'adult', label: { en: 'Adult' } },
              ],
              value: {
                cases: [
                  { conditionId: MANY, when: 'met', value: { option: CHILD } },
                ],
                otherwise: { option: ADULT },
              },
            },
          },
        },
      },
      stages: [
        {
          id: testId('stage/information'),
          type: 'Information',
          label: 'Welcome',
          content: {
            en: `{${group}, select, missing {} ${optionCaseKey(CHILD)} {Hi} ${optionCaseKey(ADULT)} {Hello} other {}}`,
          },
        },
      ],
    };
    const { fragment, idMap } = freshenProtocolFragmentIds(
      protocol as unknown,
      [CHILD, ADULT],
      ProtocolStructureSchema,
    );
    const child = idMap.get(CHILD) ?? '';
    const adult = idMap.get(ADULT) ?? '';
    expect(
      valueAt(fragment, [
        'codebook',
        'interview',
        'dynamicAttributes',
        GROUP,
        'value',
      ]),
    ).toEqual({
      cases: [{ conditionId: MANY, when: 'met', value: { option: child } }],
      otherwise: { option: adult },
    });
    expect(valueAt(fragment, ['stages', 0, 'content', 'en'])).toBe(
      `{${group}, select, missing {} ${optionCaseKey(child)} {Hi} ${optionCaseKey(adult)} {Hello} other {}}`,
    );
  });

  it('keeps the name of a codebook entity type’s dynamic attribute that a stage shows', () => {
    const NICKNAME = testId('nickname');
    const codebook = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: NICKNAME,
    });
    const stage = {
      id: testId('stage/information'),
      type: 'Information',
      label: 'Welcome',
      content: { en: `Hello {${codebook}}.` },
    };
    // The id is taken, but it is the codebook's, not the stage's own.
    const { fragment } = freshenProtocolFragmentIds(stage as unknown, [
      NICKNAME,
    ]);
    expect((fragment as Pick<Stage, 'content'>).content).toEqual(stage.content);
  });
});
