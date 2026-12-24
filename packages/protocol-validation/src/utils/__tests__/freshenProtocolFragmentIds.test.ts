import { describe, expect, it } from 'vitest';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds.ts';
import {
  dynamicValueNameFor,
  dynamicValueReferencesIn,
} from '../../schemas/9/dynamic-values.ts';
import { freshenProtocolFragmentIds } from '../freshenProtocolFragmentIds.ts';

const INITIALS = testId('initials');
const LETTERS = testId('letters');
const COUNT = testId('count');
const SEARCH = testId('search');
const MANY = testId('many');

const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });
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
    [SEARCH]: {
      function: 'findAttribute',
      about: 'node',
      search: { value: functionName(INITIALS) },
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
    en: `Hello {${functionName(LETTERS)}}{${dynamicValueNameFor({ kind: 'condition', conditionId: MANY })}, select, true {, and everyone} other {}}.`,
  },
};

describe('freshenProtocolFragmentIds and functions', () => {
  it('gives a function whose key is taken a new one, and everything that names it its new name', () => {
    const { fragment, idMap } = freshenProtocolFragmentIds(
      information as unknown,
      [INITIALS, LETTERS, COUNT, SEARCH],
    );
    const copy = fragment as Stage;
    const keys = Object.keys(copy.functions);
    expect(keys).toHaveLength(4);
    for (const taken of [INITIALS, LETTERS, COUNT, SEARCH]) {
      expect(keys).not.toContain(taken);
    }
    const initials = idMap.get(INITIALS);
    const letters = idMap.get(LETTERS);
    const count = idMap.get(COUNT);
    const search = idMap.get(SEARCH);
    expect(keys).toEqual([initials, letters, count, search]);

    // A function that reads another function's result, through any
    // parameter, reads the copy's.
    expect(copy.functions[letters ?? '']).toEqual(
      expect.objectContaining({
        from: { value: functionName(initials ?? '') },
        count: { value: functionName(count ?? '') },
      }),
    );
    expect(copy.functions[search ?? '']?.search).toEqual({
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
      SEARCH,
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
      SEARCH,
    ]);
    expect((fragment as Stage).content).toEqual(information.content);
  });
});

describe('freshenProtocolFragmentIds and dynamic attributes', () => {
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
