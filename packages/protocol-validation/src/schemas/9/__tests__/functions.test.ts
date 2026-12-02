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
  FUNCTION_DEFINITIONS,
  FUNCTION_RESULT_TYPES,
  type FunctionDefinition,
  functionInputs,
  type FunctionUse,
  FunctionUseSchema,
  functionReadsDynamicAttribute,
  type Functions,
  functionUseSchemaOf,
  FunctionsSchema,
  valueReadsFunction,
  attributesReadByFunction,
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
  findAttribute: {
    function: 'findAttribute',
    about: 'node',
    search: { text: 'name' },
  },
  nodeNumber: { function: 'nodeNumber', about: 'dyadSource' },
  numberOfNodes: { function: 'numberOfNodes', nodeType: testTypeId('person') },
  firstLetters: {
    function: 'firstLetters',
    from: { value: NAME },
    count: { number: 1 },
  },
  initials: { function: 'initials', from: { value: OTHER_FUNCTION } },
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

  const findAttribute = (search: unknown) =>
    FunctionUseSchema.safeParse({
      function: 'findAttribute',
      about: 'node',
      search,
    });

  it.each([
    [
      'blank',
      { text: ' ' },
      'search.text',
      'The "Find attribute" function needs some text in "Text to look for".',
    ],
    [
      'empty',
      { text: '' },
      'search.text',
      'The "Find attribute" function needs some text in "Text to look for".',
    ],
    [
      'padded',
      { text: ' name' },
      'search.text',
      'In the "Find attribute" function, the text in "Text to look for" cannot start or end with a space.',
    ],
    [
      'longer than 100 characters',
      { text: 'a'.repeat(101) },
      'search.text',
      'In the "Find attribute" function, the text in "Text to look for" can be at most 100 characters long.',
    ],
    [
      'an empty regular expression',
      { pattern: '' },
      'search.pattern',
      'The "Find attribute" function needs a regular expression in "Text to look for".',
    ],
    [
      'a regular expression longer than 100 characters',
      { pattern: 'a'.repeat(101) },
      'search.pattern',
      'In the "Find attribute" function, the regular expression in "Text to look for" can be at most 100 characters long.',
    ],
    [
      'a regular expression that does not compile',
      { pattern: '(' },
      'search.pattern',
      'In the "Find attribute" function, the regular expression in "Text to look for" is not valid.',
    ],
    [
      // Valid without the `u` flag, refused with it.
      'a regular expression that only compiles without the Unicode flag',
      { pattern: '\\-' },
      'search.pattern',
      'In the "Find attribute" function, the regular expression in "Text to look for" is not valid.',
    ],
  ])('refuses a search that is %s', (_case, search, path, message) => {
    expect(parseIssues(findAttribute(search))).toEqual([
      { path, code: 'custom', message },
    ]);
  });

  it('looks for text, a regular expression or a value, up to 100 characters', () => {
    expect(findAttribute({ text: 'a'.repeat(100) }).success).toBe(true);
    expect(findAttribute({ pattern: '^n' }).success).toBe(true);
    expect(findAttribute({ pattern: 'a'.repeat(100) }).success).toBe(true);
    expect(findAttribute({ value: NAME }).success).toBe(true);
  });

  it('refuses a search of a kind that it does not take, or with two kinds', () => {
    for (const search of [
      'name',
      { number: 1 },
      { text: 'a', value: NAME },
      { text: 'a', pattern: 'a' },
    ]) {
      expect(parseIssues(findAttribute(search))).toEqual([
        { path: 'search', code: 'invalid_union' },
      ]);
    }
    expect(findAttribute({ number: 1 }).error?.issues[0]?.message).toBe(
      'The "Find attribute" function can only take text, a regular expression or the name of a value as "Text to look for".',
    );
    expect(
      FunctionUseSchema.safeParse({ function: 'findAttribute', about: 'node' })
        .error?.issues[0]?.message,
    ).toBe('The "Find attribute" function needs "Text to look for".');
  });

  it('keeps a whole number of characters from 1 to 100 with First letters, or a number that a value gives', () => {
    const firstLetters = (count: unknown) =>
      FunctionUseSchema.safeParse({
        function: 'firstLetters',
        from: { value: NAME },
        count,
      });
    expect(firstLetters({ number: 1 }).success).toBe(true);
    expect(firstLetters({ number: 100 }).success).toBe(true);
    expect(firstLetters({ value: NAME }).success).toBe(true);
    expect(parseIssues(firstLetters({ number: 0 }))).toEqual([
      {
        path: 'count.number',
        code: 'custom',
        message:
          'In the "First letters" function, "How many letters" must be from 1 to 100.',
      },
    ]);
    expect(firstLetters({ number: 101 }).success).toBe(false);
    expect(parseIssues(firstLetters({ number: 1.5 }))).toEqual([
      {
        path: 'count.number',
        code: 'custom',
        message:
          'In the "First letters" function, "How many letters" must be a whole number.',
      },
    ]);
    for (const count of [1, '2', { text: '1' }, { pattern: '1' }]) {
      expect(firstLetters(count).success).toBe(false);
    }
  });

  it('reads the answer that First letters and Initials change only from a value', () => {
    for (const kind of ['firstLetters', 'initials'] as const) {
      const parse = (from: unknown) =>
        FunctionUseSchema.safeParse({
          function: kind,
          from,
          ...(kind === 'firstLetters' && { count: { number: 1 } }),
        });
      expect(parse({ value: NAME }).success).toBe(true);
      expect(parse({ text: 'x' }).success).toBe(false);
      expect(parse(NAME).success).toBe(false);
      expect(parseIssues(parse({ value: '' }))).toEqual([
        {
          path: 'from.value',
          code: 'custom',
          message: `The "${kind === 'initials' ? 'Initials' : 'First letters'}" function needs a value in "Attribute".`,
        },
      ]);
    }
  });

  it('refuses a parameter that a function does not take, and an unknown function', () => {
    expect(
      parseIssues(
        FunctionUseSchema.safeParse({
          function: 'nodeNumber',
          about: 'node',
          search: { text: 'name' },
        }),
      ),
    ).toEqual([{ path: '', code: 'unrecognized_keys', keys: ['search'] }]);
    expect(
      parseIssues(
        FunctionUseSchema.safeParse({
          function: 'initials',
          value: NAME,
        }),
      ),
    ).toEqual([
      { path: '', code: 'unrecognized_keys', keys: ['value'] },
      { path: 'from', code: 'invalid_type' },
    ]);
    expect(FunctionUseSchema.safeParse({ function: 'today' }).success).toBe(
      false,
    );
    expect(FunctionUseSchema.safeParse({ function: 'initials' }).success).toBe(
      false,
    );
  });

  it.each(FUNCTION_KINDS)(
    'builds the schema of a use of %s from its definition',
    (kind) => {
      const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
      const { shape } = functionUseSchemaOf(kind);
      expect(Object.keys(shape)).toEqual([
        'function',
        ...(definition.about ? ['about'] : []),
        ...definition.parameters.map(({ key }) => key),
      ]);
      const samples = {
        text: { text: 'a' },
        pattern: { pattern: 'a' },
        number: { number: 1 },
        value: { value: NAME },
      } as const;
      for (const parameter of definition.parameters) {
        if (parameter.literals.includes('nodeType')) continue;
        for (const [accepted, sample] of Object.entries(samples)) {
          const takes =
            accepted === 'value'
              ? parameter.values !== undefined
              : parameter.literals.some((literal) => literal === accepted);
          expect(
            FunctionUseSchema.safeParse({
              ...USES[kind],
              [parameter.key]: sample,
            }).success,
          ).toBe(takes);
        }
      }
    },
  );

  it('marks the node type of Number of nodes, so the walkers find it', () => {
    const { shape } = functionUseSchemaOf('numberOfNodes');
    const nodeType = Object.entries(shape).find(
      ([key]) => key === 'nodeType',
    )?.[1];
    expect(
      nodeType === undefined
        ? undefined
        : getEntityTypeReferenceDescriptor(nodeType),
    ).toEqual({ entity: 'node' });
  });

  it('lists the values that each use reads by name, with the effect of each parameter', () => {
    expect(functionInputs(USES.firstLetters)).toEqual([
      { key: 'from', name: NAME, effect: 'subject', values: 'text' },
    ]);
    expect(
      functionInputs({
        function: 'firstLetters',
        from: { value: NAME },
        count: { value: OTHER_FUNCTION },
      }),
    ).toEqual([
      { key: 'from', name: NAME, effect: 'subject', values: 'text' },
      {
        key: 'count',
        name: OTHER_FUNCTION,
        effect: 'control',
        values: 'number',
      },
    ]);
    expect(functionInputs(USES.initials)).toEqual([
      { key: 'from', name: OTHER_FUNCTION, effect: 'subject', values: 'text' },
    ]);
    expect(
      functionInputs({
        function: 'findAttribute',
        about: 'node',
        search: { value: NAME },
      }),
    ).toEqual([
      { key: 'search', name: NAME, effect: 'control', values: 'text' },
    ]);
    expect(functionInputs(USES.findAttribute)).toEqual([]);
    expect(functionInputs(USES.nodeNumber)).toEqual([]);
    expect(functionInputs(USES.numberOfNodes)).toEqual([]);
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
    expect(findAttributeCandidates({ text: 'name' }, variables)).toEqual([
      NAME_ATTRIBUTE,
      FIRST_NAME,
      NICKNAME,
      NAMED,
    ]);
  });

  it('ignores case and composes the names it compares', () => {
    expect(findAttributeCandidates({ text: 'NiCk' }, variables)).toEqual([
      NICKNAME,
    ]);
    expect(
      findAttributeCandidates(
        { text: 'zoe\u0301' },
        {
          [NAME_ATTRIBUTE]: { name: 'Zo\u00e9', type: 'text' },
        },
      ),
    ).toEqual([NAME_ATTRIBUTE]);
  });

  it('finds nothing when no text attribute contains the text', () => {
    expect(findAttributeCandidates({ text: 'zzz' }, variables)).toEqual([]);
  });

  it('finds the names that a regular expression matches, those matched whole first, ignoring case, and never an attribute that is not text', () => {
    const FIRST = testVariableId('pattern-first');
    const WHOLE = testVariableId('pattern-name');
    const NICK = testVariableId('pattern-nickname');
    const NUMBER = testVariableId('pattern-number');
    const named = {
      [FIRST]: { name: 'first name', type: 'text' },
      [WHOLE]: { name: 'name', type: 'text' },
      [NICK]: { name: 'nickname', type: 'text' },
      [NUMBER]: { name: 'name', type: 'number' },
    } as const;
    expect(findAttributeCandidates({ pattern: 'name$' }, named)).toEqual([
      WHOLE,
      FIRST,
      NICK,
    ]);
    expect(findAttributeCandidates({ pattern: 'NAME' }, named)).toEqual([
      WHOLE,
      FIRST,
      NICK,
    ]);
    // One code point outside the Basic Multilingual Plane is one character
    // only with the Unicode flag.
    const EMOJI = testVariableId('pattern-emoji');
    expect(
      findAttributeCandidates(
        { pattern: '^.$' },
        { [EMOJI]: { name: '\u{1F600}', type: 'text' } },
      ),
    ).toEqual([EMOJI]);
    expect(findAttributeCandidates({ pattern: '(' }, named)).toEqual([]);
  });

  it('works out the candidates once for each search and each codebook state', () => {
    const first = findAttributeCandidates({ pattern: 'name' }, variables);
    expect(findAttributeCandidates({ pattern: 'name' }, variables)).toBe(first);
    expect(findAttributeCandidates({ text: 'name' }, variables)).not.toBe(
      first,
    );
    expect(
      findAttributeCandidates({ pattern: 'name' }, { ...variables }),
    ).not.toBe(first);
    expect(
      findAttributeCandidates({ pattern: 'name' }, { ...variables }),
    ).toEqual(first);
  });
});

describe('what a use of a function reads', () => {
  const TEXT_A = testVariableId('read-text-a');
  const TEXT_B = testVariableId('read-text-b');
  const AGE = testVariableId('read-age');
  const EGO_TEXT = testVariableId('read-ego-text');
  const nodeVariables = {
    [TEXT_A]: { name: 'name', type: 'text' },
    [TEXT_B]: { name: 'nickname', type: 'text' },
    [AGE]: { name: 'age', type: 'number' },
  } as const;
  const egoVariables = { [EGO_TEXT]: { name: 'which', type: 'text' } } as const;
  const variablesFor = (
    role: string,
  ): readonly Readonly<Record<string, { name: string; type: string }>>[] =>
    role === 'node' ? [nodeVariables] : role === 'ego' ? [egoVariables] : [];
  const SEARCH = testId('read-search');
  const LETTERS = testId('read-letters');
  const COUNTED = testId('read-counted');

  it('reads every text attribute, not certainly, when the search is taken from an answer, and the answer itself certainly', () => {
    const functions: Functions = {
      [SEARCH]: {
        function: 'findAttribute',
        about: 'node',
        search: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'ego',
            variableId: EGO_TEXT,
          }),
        },
      },
    };
    expect(attributesReadByFunction(SEARCH, functions, variablesFor)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'node',
          variableId: TEXT_A,
          certain: false,
        }),
        expect.objectContaining({
          role: 'node',
          variableId: TEXT_B,
          certain: false,
        }),
        expect.objectContaining({
          role: 'ego',
          variableId: EGO_TEXT,
          certain: true,
        }),
      ]),
    );
    expect(
      attributesReadByFunction(SEARCH, functions, variablesFor).map(
        ({ variableId }) => variableId,
      ),
    ).not.toContain(AGE);
  });

  it('follows every parameter: the attribute that a count reads, and the functions that it reads', () => {
    const functions: Functions = {
      [LETTERS]: {
        function: 'firstLetters',
        from: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: TEXT_A,
          }),
        },
        count: {
          value: dynamicValueNameFor({ kind: 'function', id: COUNTED }),
        },
      },
      [COUNTED]: {
        function: 'firstLetters',
        from: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: TEXT_B,
          }),
        },
        count: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: AGE,
          }),
        },
      },
    };
    expect(
      attributesReadByFunction(LETTERS, functions, variablesFor).map(
        ({ variableId, certain }) => [variableId, certain],
      ),
    ).toEqual([
      [TEXT_A, true],
      [TEXT_B, true],
      [AGE, true],
    ]);
  });

  it('reads a Label or a dynamic attribute when only a count reads one', () => {
    const functions: Functions = {
      [LETTERS]: {
        function: 'firstLetters',
        from: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: TEXT_A,
          }),
        },
        count: {
          value: dynamicValueNameFor({ kind: 'function', id: COUNTED }),
        },
      },
      [COUNTED]: {
        function: 'initials',
        from: { value: dynamicValueNameFor({ kind: 'label', role: 'node' }) },
      },
    };
    expect(functionReadsDynamicAttribute(LETTERS, functions)).toBe(true);
    expect(
      functionReadsDynamicAttribute(LETTERS, {
        ...functions,
        [COUNTED]: { function: 'numberOfNodes', nodeType: testTypeId('p') },
      }),
    ).toBe(false);
  });

  it('finds a function among the values that a value reads, through every parameter and the text of definitions', () => {
    const functions: Functions = {
      [LETTERS]: {
        function: 'firstLetters',
        from: { value: dynamicValueNameFor({ kind: 'label', role: 'node' }) },
        count: { number: 1 },
      },
    };
    const label = dynamicValueNameFor({ kind: 'label', role: 'node' });
    const letters = dynamicValueNameFor({ kind: 'function', id: LETTERS });
    expect(valueReadsFunction(letters, LETTERS, functions)).toBe(true);
    expect(valueReadsFunction(label, LETTERS, functions)).toBe(false);
    expect(
      valueReadsFunction(label, LETTERS, functions, (name) =>
        name === label ? [letters] : [],
      ),
    ).toBe(true);
  });
});
