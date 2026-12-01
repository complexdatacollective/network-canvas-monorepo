import { describe, expect, it } from 'vitest';

import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import { ConditionSchema } from '../conditions.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { getEntityTypeReferenceDescriptor } from '../entity-type-reference.ts';
import {
  createFunctionId,
  findAttributeCandidates,
  FUNCTION_KINDS,
  FUNCTION_RESULT_TYPES,
  functionInputName,
  type FunctionUse,
  FunctionUseSchema,
  FunctionsSchema,
} from '../functions.ts';

const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('name'),
});
const OTHER_FUNCTION = dynamicValueNameFor({
  kind: 'function',
  id: testId('function'),
});

/** One use of each function. */
const USES: Readonly<Record<FunctionUse['function'], FunctionUse>> = {
  findAttribute: { function: 'findAttribute', about: 'node', search: 'name' },
  nodeNumber: { function: 'nodeNumber', about: 'dyadSource' },
  numberOfNodes: { function: 'numberOfNodes', nodeType: testTypeId('person') },
  firstLetters: { function: 'firstLetters', value: NAME, count: 1 },
  initials: { function: 'initials', value: OTHER_FUNCTION },
};

describe('a use of a function', () => {
  it.each(FUNCTION_KINDS)('parses a use of %s', (kind) => {
    expect(FunctionUseSchema.parse(USES[kind])).toEqual(USES[kind]);
  });

  it('reads Find attribute and Node number on any node on screen', () => {
    for (const about of [
      'node',
      'dyadSource',
      'dyadTarget',
      'focal',
      'edgeFrom',
      'edgeTo',
    ]) {
      expect(
        FunctionUseSchema.safeParse({ function: 'nodeNumber', about }).success,
      ).toBe(true);
    }
    for (const about of ['ego', 'edge', 'someone']) {
      expect(
        FunctionUseSchema.safeParse({ function: 'nodeNumber', about }).success,
      ).toBe(false);
    }
  });

  it.each([
    ['blank', ' ', 'Find attribute needs some text to look for.'],
    ['empty', '', 'Find attribute needs some text to look for.'],
    [
      'padded',
      ' name',
      'The text that Find attribute looks for cannot start or end with a space.',
    ],
  ])('refuses a search for text that is %s', (_case, search, message) => {
    expect(
      parseIssues(
        FunctionUseSchema.safeParse({
          function: 'findAttribute',
          about: 'node',
          search,
        }),
      ),
    ).toEqual([{ path: 'search', code: 'custom', message }]);
  });

  it('refuses a search longer than 100 characters', () => {
    expect(
      FunctionUseSchema.safeParse({
        function: 'findAttribute',
        about: 'node',
        search: 'a'.repeat(100),
      }).success,
    ).toBe(true);
    expect(
      parseIssues(
        FunctionUseSchema.safeParse({
          function: 'findAttribute',
          about: 'node',
          search: 'a'.repeat(101),
        }),
      ),
    ).toEqual([{ path: 'search', code: 'too_big' }]);
  });

  it('keeps between 1 and 100 whole characters with First letters', () => {
    const firstLetters = (count: unknown) =>
      FunctionUseSchema.safeParse({
        function: 'firstLetters',
        value: NAME,
        count,
      }).success;
    expect(firstLetters(1)).toBe(true);
    expect(firstLetters(100)).toBe(true);
    expect(firstLetters(0)).toBe(false);
    expect(firstLetters(101)).toBe(false);
    expect(firstLetters(1.5)).toBe(false);
    expect(firstLetters('2')).toBe(false);
  });

  it('refuses a parameter that a function does not take, and an unknown function', () => {
    expect(
      parseIssues(
        FunctionUseSchema.safeParse({
          function: 'nodeNumber',
          about: 'node',
          search: 'name',
        }),
      ),
    ).toEqual([{ path: '', code: 'unrecognized_keys', keys: ['search'] }]);
    expect(FunctionUseSchema.safeParse({ function: 'today' }).success).toBe(
      false,
    );
    expect(FunctionUseSchema.safeParse({ function: 'initials' }).success).toBe(
      false,
    );
  });

  it('marks the node type of Number of nodes, so the walkers find it', () => {
    const option = FunctionUseSchema.options.find(
      (candidate) => candidate.shape.function.value === 'numberOfNodes',
    );
    const nodeType =
      option !== undefined && 'nodeType' in option.shape
        ? option.shape.nodeType
        : undefined;
    expect(
      nodeType === undefined
        ? undefined
        : getEntityTypeReferenceDescriptor(nodeType),
    ).toEqual({ entity: 'node' });
  });

  it('names the value that First letters and Initials read, and none for the rest', () => {
    expect(functionInputName(USES.firstLetters)).toBe(NAME);
    expect(functionInputName(USES.initials)).toBe(OTHER_FUNCTION);
    expect(functionInputName(USES.findAttribute)).toBeUndefined();
    expect(functionInputName(USES.nodeNumber)).toBeUndefined();
    expect(functionInputName(USES.numberOfNodes)).toBeUndefined();
  });

  it('gives text from a search or an answer, and a number from counting', () => {
    expect(FUNCTION_RESULT_TYPES).toEqual({
      findAttribute: 'text',
      nodeNumber: 'number',
      numberOfNodes: 'number',
      firstLetters: 'text',
      initials: 'text',
    });
  });
});

describe('the uses of functions of an owner', () => {
  it('are keyed by a UUID', () => {
    const id = createFunctionId();
    expect(FunctionsSchema.parse({ [id]: USES.nodeNumber })).toEqual({
      [id]: USES.nodeNumber,
    });
    expect(
      FunctionsSchema.safeParse({ first: USES.nodeNumber }).error?.issues,
    ).toEqual([
      expect.objectContaining({
        code: 'invalid_key',
        path: ['first'],
        message:
          'The function id "first" is not a UUID. Every function id must be a UUID.',
      }),
    ]);
  });

  it('refuses a use that is not one', () => {
    expect(
      FunctionsSchema.safeParse({ [testId('f')]: { function: 'today' } })
        .success,
    ).toBe(false);
  });
});

describe('rules that compare a function’s result, or ask whether a node is the participant', () => {
  const functionRule = (options: Readonly<Record<string, unknown>>) => ({
    type: 'function',
    id: testId('function-rule'),
    options: { function: testId('function'), ...options },
  });
  const participantRule = (is: unknown) => ({
    type: 'participant',
    id: testId('participant-rule'),
    options: { is },
  });

  it('compares a function’s result by any operator, with a value where it needs one', () => {
    for (const options of [
      { operator: 'EXISTS' },
      { operator: 'GREATER_THAN', value: 3 },
      { operator: 'CONTAINS', value: 'son' },
    ]) {
      expect(
        ConditionSchema.safeParse({ rules: [functionRule(options)] }).success,
      ).toBe(true);
    }
    expect(
      ConditionSchema.safeParse({
        rules: [functionRule({ operator: 'SOUNDS_LIKE' })],
      }).success,
    ).toBe(false);
    expect(
      ConditionSchema.safeParse({
        rules: [
          {
            ...functionRule({ operator: 'EXISTS' }),
            options: { function: 'find-name', operator: 'EXISTS' },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('needs no entity for a condition of only ego and function rules, but does for a participant rule', () => {
    // A function says itself which node it is read on.
    expect(
      parseIssues(
        ConditionSchema.safeParse({
          join: 'AND',
          rules: [
            functionRule({ operator: 'EXISTS' }),
            {
              type: 'ego',
              id: testId('ego-rule'),
              options: {
                attribute: testVariableId('age'),
                operator: 'EXISTS',
              },
            },
          ],
        }),
      ),
    ).toEqual([]);
    expect(
      parseIssues(
        ConditionSchema.safeParse({ rules: [participantRule(true)] }),
      ),
    ).toEqual([
      {
        path: 'about',
        code: 'custom',
        message:
          'A condition with a node or edge rule must say which node or edge it is about.',
      },
    ]);
    expect(
      ConditionSchema.safeParse({
        about: 'node',
        rules: [participantRule(false)],
      }).success,
    ).toBe(true);
  });

  it('asks whether a node is the participant with yes or no only', () => {
    expect(
      ConditionSchema.safeParse({
        about: 'node',
        rules: [participantRule('yes')],
      }).success,
    ).toBe(false);
  });
});

describe('the attributes that Find attribute looks at', () => {
  const NAME_ATTRIBUTE = testVariableId('name');
  const FIRST_NAME = testVariableId('first-name');
  const NICKNAME = testVariableId('nickname');
  const AGE = testVariableId('age');
  const NAMED = testVariableId('named');
  const variables = {
    [FIRST_NAME]: { name: 'First name', type: 'text' },
    [AGE]: { name: 'Name age', type: 'number' },
    [NICKNAME]: { name: 'nickname', type: 'text' },
    [NAME_ATTRIBUTE]: { name: 'NAME', type: 'text' },
    [NAMED]: { name: 'Named after', type: 'text' },
  } as const;

  it('puts the attribute whose name is exactly the text first, then the others in codebook order, and never one that is not text', () => {
    expect(findAttributeCandidates('name', variables)).toEqual([
      NAME_ATTRIBUTE,
      FIRST_NAME,
      NICKNAME,
      NAMED,
    ]);
  });

  it('ignores case and composes the names it compares', () => {
    expect(findAttributeCandidates('NiCk', variables)).toEqual([NICKNAME]);
    expect(
      findAttributeCandidates('zoe\u0301', {
        [NAME_ATTRIBUTE]: { name: 'Zo\u00e9', type: 'text' },
      }),
    ).toEqual([NAME_ATTRIBUTE]);
  });

  it('finds nothing when no text attribute contains the text', () => {
    expect(findAttributeCandidates('zzz', variables)).toEqual([]);
  });
});
