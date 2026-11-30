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
 * An Information stage with three functions (the initials of the
 * participant's name, the first letter of those initials, and the number of
 * people), a condition that compares the number of people, and text that
 * shows the first letter and chooses by the condition.
 */
const information = {
  id: testId('stage/information'),
  type: 'Information',
  label: { en: 'Welcome' },
  functions: {
    [INITIALS]: { function: 'initials', value: EGO_NAME },
    [LETTERS]: {
      function: 'firstLetters',
      value: functionName(INITIALS),
      count: 1,
    },
    [COUNT]: { function: 'numberOfNodes', nodeType: testTypeId('person') },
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
      [INITIALS, LETTERS, COUNT],
    );
    const copy = fragment as Stage;
    const keys = Object.keys(copy.functions);
    expect(keys).toHaveLength(3);
    for (const taken of [INITIALS, LETTERS, COUNT]) {
      expect(keys).not.toContain(taken);
    }
    const initials = idMap.get(INITIALS);
    const letters = idMap.get(LETTERS);
    const count = idMap.get(COUNT);
    expect(keys).toEqual([initials, letters, count]);

    // A function that reads another function's result reads the copy's.
    expect(copy.functions[letters ?? '']?.value).toBe(
      functionName(initials ?? ''),
    );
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
    ]);
  });

  it('keeps the key of a function that is free', () => {
    const { fragment } = freshenProtocolFragmentIds(information as unknown, []);
    expect(Object.keys((fragment as Stage).functions)).toEqual([
      INITIALS,
      LETTERS,
      COUNT,
    ]);
    expect((fragment as Stage).content).toEqual(information.content);
  });
});

describe('freshenProtocolFragmentIds and dynamic attributes', () => {
  it('keeps the name of a codebook entity type’s dynamic attribute that a stage shows', () => {
    const NICKNAME = testId('nickname');
    // LEGACY(W3-E): a stage's own dynamic attribute, whose key is also the
    // id of the person type's dynamic attribute that the stage shows.
    const own = dynamicValueNameFor({ kind: 'dynamicAttribute', id: NICKNAME });
    const codebook = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: NICKNAME,
    });
    const stage = {
      id: testId('stage/information'),
      type: 'Information',
      label: { en: 'Welcome' },
      dynamicAttributes: {
        [NICKNAME]: {
          logic: 'participant',
          participant: { en: 'You' },
          otherwise: { en: 'Pal' },
        },
      },
      content: { en: `Hello {${own}} and {${codebook}}.` },
    };
    const { fragment, idMap } = freshenProtocolFragmentIds(stage as unknown, [
      NICKNAME,
    ]);
    const renamed = idMap.get(NICKNAME);
    expect(renamed).toBeDefined();
    expect(renamed).not.toBe(NICKNAME);
    const names = dynamicValueReferencesIn(
      (fragment as Pick<Stage, 'content'>).content.en ?? '',
    ).map(({ name }) => name);
    expect(names).toEqual([
      dynamicValueNameFor({ kind: 'dynamicAttribute', id: renamed ?? '' }),
      codebook,
    ]);
  });
});
