import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type FunctionUse,
  type Variable,
} from '@codaco/protocol-validation';

import { conditionReads } from '../conditions.ts';
import { resolveTextParts } from '../entityText.ts';
import { functionReads } from '../functions.ts';
import { evaluateFunction } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { LogicSources } from '../sources.ts';
import {
  attributeName,
  formattersIn,
  functionName,
  testId,
  testVariableId,
} from './textFixtures.ts';

const FIRST_NAME = testVariableId('first name');
const NAME = testVariableId('name');
const NICKNAME = testVariableId('nickname');
const NAME_COUNT = testVariableId('name count');
const SURNAME = testVariableId('surname');

/** In codebook order: `name` is not first, so it is found first by matching exactly. */
const VARIABLES = {
  [FIRST_NAME]: { name: 'First Name', type: 'text' },
  [NAME_COUNT]: { name: 'name_count', type: 'number' },
  [NAME]: { name: 'NAME', type: 'text' },
  [SURNAME]: { name: 'surname', type: 'text' },
  [NICKNAME]: { name: 'nickname', type: 'text' },
} as Record<string, Variable>;

const node = (
  attributes: Record<string, unknown>,
  extra: Partial<LogicSources> = {},
): LogicSources => ({
  attributes: { node: attributes },
  variablesFor: (role) => (role === 'node' ? VARIABLES : undefined),
  ...extra,
});

const find = (search: string): FunctionUse => ({
  function: 'findAttribute',
  about: 'node',
  search: { text: search },
});

const valueOf = (use: FunctionUse, sources: LogicSources) => {
  const reading = evaluateFunction(use, sources);
  return reading.missing ? undefined : reading.value;
};

describe('Find attribute', () => {
  it('takes an attribute named exactly as the search first, ignoring case', () => {
    expect(
      valueOf(
        find('name'),
        node({ [FIRST_NAME]: 'Ada', [NAME]: 'Ada Lovelace' }),
      ),
    ).toBe('Ada Lovelace');
  });

  it('then takes the first text attribute in codebook order whose name contains it', () => {
    expect(
      valueOf(
        find('Name'),
        node({ [FIRST_NAME]: 'Ada', [SURNAME]: 'Lovelace', [NAME_COUNT]: 3 }),
      ),
    ).toBe('Ada');
    expect(
      valueOf(find('name'), node({ [SURNAME]: 'Lovelace', [NAME_COUNT]: 3 })),
    ).toBe('Lovelace');
  });

  it('reads only text attributes', () => {
    expect(
      evaluateFunction(find('name_count'), node({ [NAME_COUNT]: 3 })).missing,
    ).toBe(true);
  });

  it('passes over blank text, and finds nothing where nothing matches', () => {
    expect(
      valueOf(find('name'), node({ [NAME]: '   ', [SURNAME]: 'Lovelace' })),
    ).toBe('Lovelace');
    expect(evaluateFunction(find('name'), node({ [NAME]: '' })).missing).toBe(
      true,
    );
    expect(
      evaluateFunction(find('label'), node({ [NAME]: 'Ada' })).missing,
    ).toBe(true);
  });

  it('counts an encrypted answer as an answer, even before it is decrypted', () => {
    const reading = evaluateFunction(
      find('name'),
      node(
        { [NAME]: [1, 2, 3], [SURNAME]: 'Lovelace' },
        {
          readAttribute: (_role, variableId) =>
            variableId === NAME
              ? { kind: 'encrypted' }
              : { kind: 'value', value: 'Lovelace' },
        },
      ),
    );
    expect(reading).toMatchObject({
      missing: false,
      value: undefined,
      encrypted: { waitingFor: [{ variableId: NAME }] },
    });
  });
});

describe('Node number and Number of nodes', () => {
  const network = createNetworkIndex([
    { _uid: 'a', type: 'person', attributes: {} },
    { _uid: 'p', type: 'place', attributes: {} },
    { _uid: 'b', type: 'person', attributes: {} },
  ]);
  const nodeNumber: FunctionUse = { function: 'nodeNumber', about: 'node' };

  it('numbers a node by the order the nodes of its type were added', () => {
    expect(
      valueOf(nodeNumber, node({}, { entityIds: { node: 'b' }, network })),
    ).toBe(2);
    expect(evaluateFunction(nodeNumber, node({}, { network })).missing).toBe(
      true,
    );
  });

  it('takes the number the host gives a node that is not in the network yet', () => {
    expect(
      valueOf(nodeNumber, node({}, { nodeNumbers: { node: 7 }, network })),
    ).toBe(7);
  });

  it('counts the nodes of a type', () => {
    const count: FunctionUse = {
      function: 'numberOfNodes',
      nodeType: 'person',
    };
    expect(valueOf(count, node({}, { network }))).toBe(2);
    expect(
      valueOf(
        { function: 'numberOfNodes', nodeType: 'pet' },
        node({}, { network }),
      ),
    ).toBe(0);
  });
});

describe('First letters and Initials', () => {
  const FIND = testId('find name');
  const functions = { [FIND]: find('name') };

  it('takes the first characters, counting an emoji as one', () => {
    const sources = node({ [NICKNAME]: '👩🏽‍🔬Ada' });
    expect(
      valueOf(
        {
          function: 'firstLetters',
          from: { value: attributeName(NICKNAME, 'node') },
          count: { number: 2 },
        },
        sources,
      ),
    ).toBe('👩🏽‍🔬A');
  });

  it('takes the first character of each word', () => {
    expect(
      valueOf(
        { function: 'initials', from: { value: functionName(FIND) } },
        node({ [NAME]: '  Ada   King\tLovelace ' }, { functions }),
      ),
    ).toBe('AKL');
  });

  it('has no answer where its input has none, and waits where the input is encrypted', () => {
    const initials: FunctionUse = {
      function: 'initials',
      from: { value: functionName(FIND) },
    };
    expect(evaluateFunction(initials, node({}, { functions })).missing).toBe(
      true,
    );
    expect(
      evaluateFunction(
        initials,
        node(
          { [NAME]: [1] },
          { functions, readAttribute: () => ({ kind: 'encrypted' }) },
        ),
      ),
    ).toMatchObject({
      missing: false,
      encrypted: { waitingFor: [{ variableId: NAME }] },
    });
    expect(
      evaluateFunction(
        initials,
        node(
          { [NAME]: [1] },
          {
            functions,
            readAttribute: () => ({ kind: 'encrypted', plaintext: 'Ada King' }),
          },
        ),
      ),
    ).toMatchObject({ value: 'AK', encrypted: { waitingFor: [] } });
  });

  it('reads nothing of a function that takes its own result', () => {
    const LOOP = testId('loop');
    const loop: FunctionUse = {
      function: 'initials',
      from: { value: functionName(LOOP) },
    };
    expect(
      evaluateFunction(loop, node({}, { functions: { [LOOP]: loop } })).missing,
    ).toBe(true);
  });
});

describe('parameters that read a value', () => {
  const EGO_TEXT = testVariableId('ego text');
  const EGO_NUMBER = testVariableId('ego number');
  const egoVariables = {
    [EGO_TEXT]: { name: 'which', type: 'text' },
    [EGO_NUMBER]: { name: 'how many', type: 'number' },
  } as Record<string, Variable>;
  const withEgo = (
    nodeAttributes: Record<string, unknown>,
    egoAttributes: Record<string, unknown>,
  ): LogicSources => ({
    attributes: { node: nodeAttributes, ego: egoAttributes },
    variablesFor: (role) =>
      role === 'node' ? VARIABLES : role === 'ego' ? egoVariables : undefined,
  });
  const searchingFor: FunctionUse = {
    function: 'findAttribute',
    about: 'node',
    search: { value: attributeName(EGO_TEXT, 'ego') },
  };
  const counting: FunctionUse = {
    function: 'firstLetters',
    from: { value: attributeName(NAME, 'node') },
    count: { value: attributeName(EGO_NUMBER, 'ego') },
  };

  it('looks for the answer to a value as text, never as a regular expression', () => {
    expect(
      valueOf(
        searchingFor,
        withEgo(
          { [NICKNAME]: 'Ada', [NAME]: 'Ada Lovelace' },
          { [EGO_TEXT]: 'nickname' },
        ),
      ),
    ).toBe('Ada');
    // Blank: no search, so no answer.
    expect(
      valueOf(
        searchingFor,
        withEgo({ [NAME]: 'Ada Lovelace' }, { [EGO_TEXT]: ' ' }),
      ),
    ).toBeUndefined();
    // "(" is not a valid expression, and is looked for as text.
    const PAREN = testVariableId('paren');
    const parenthesised: LogicSources = {
      attributes: { node: { [PAREN]: 'found' }, ego: { [EGO_TEXT]: '(' } },
      variablesFor: (role) =>
        role === 'node'
          ? ({ [PAREN]: { name: 'a(b', type: 'text' } } as Record<
              string,
              Variable
            >)
          : egoVariables,
    };
    expect(valueOf(searchingFor, parenthesised)).toBe('found');
    // "." would match every name as an expression; as text it matches none.
    expect(
      valueOf(
        searchingFor,
        withEgo({ [NAME]: 'Ada Lovelace' }, { [EGO_TEXT]: '.' }),
      ),
    ).toBeUndefined();
  });

  it('looks for a regular expression, ignoring case', () => {
    expect(
      valueOf(
        {
          function: 'findAttribute',
          about: 'node',
          search: { pattern: '^sur|^nick' },
        },
        node({ [SURNAME]: 'Lovelace', [NICKNAME]: 'Ada' }),
      ),
    ).toBe('Lovelace');
  });

  it('looks for the answer as it is stored, so that text and logic find the same attribute', () => {
    const GENDER = testVariableId('gender');
    const ENGLISH_NAME = testVariableId('english name');
    const id = testId('find by language');
    const use: FunctionUse = {
      function: 'findAttribute',
      about: 'node',
      search: {
        value: dynamicValueNameFor({
          kind: 'intrinsic',
          name: 'interviewLanguage',
        }),
      },
    };
    const sources: LogicSources = {
      attributes: { node: { [GENDER]: 'woman', [ENGLISH_NAME]: 'Ada' } },
      intrinsics: { interviewLanguage: 'en' },
      variablesFor: (role) =>
        role === 'node'
          ? ({
              [GENDER]: { name: 'gender', type: 'text' },
              [ENGLISH_NAME]: { name: 'english name', type: 'text' },
            } as Record<string, Variable>)
          : undefined,
      functions: { [id]: use },
    };
    // "gender" contains "en"; "english name" contains "English", the name
    // that text shows the language by, but that is not what is looked for.
    expect(valueOf(use, sources)).toBe('woman');
    expect(
      resolveTextParts(
        `{${functionName(id)}}`,
        'en',
        sources,
        formattersIn('en'),
      ),
    ).toEqual([expect.objectContaining({ text: 'woman' })]);
  });

  it.each([
    [2.7, 'Lo'],
    [0, undefined],
    [-3, undefined],
    [500, 'Lovelace'],
    [undefined, undefined],
    ['3', undefined],
  ])('keeps as many letters as a number value gives (%s)', (count, kept) => {
    expect(
      valueOf(
        counting,
        withEgo(
          { [NAME]: 'Lovelace' },
          count === undefined ? {} : { [EGO_NUMBER]: count },
        ),
      ),
    ).toBe(kept);
  });
});

describe('functionReads', () => {
  const NUMBER = testId('number');
  const COUNT = testId('count');
  const LETTERS = testId('letters');
  const functions = {
    [NUMBER]: { function: 'nodeNumber', about: 'node' },
    [COUNT]: { function: 'numberOfNodes', nodeType: 'person' },
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: functionName(NUMBER) },
      count: { number: 1 },
    },
  } as const;

  it('says what a function reads of the network, through the functions it takes', () => {
    expect(functionReads(LETTERS, functions)).toEqual({
      nodeOrder: true,
      counts: false,
    });
    expect(functionReads(COUNT, functions)).toEqual({
      nodeOrder: false,
      counts: true,
    });
    expect(functionReads(testId('undeclared'), functions)).toEqual({
      nodeOrder: false,
      counts: false,
    });
  });

  it('follows every parameter, so a count read through a function counts', () => {
    const NESTED = testId('nested');
    expect(
      functionReads(NESTED, {
        ...functions,
        [NESTED]: {
          function: 'firstLetters',
          from: { value: functionName(LETTERS) },
          count: { value: functionName(COUNT) },
        },
      }),
    ).toEqual({ nodeOrder: true, counts: true });
  });

  it('says what a condition reads through its function rules', () => {
    const condition = {
      rules: [
        {
          type: 'function' as const,
          id: testId('rule'),
          options: { function: LETTERS, operator: 'EXISTS' as const },
        },
      ],
    };
    expect(conditionReads(condition, functions)).toEqual({
      edges: false,
      nodeOrder: true,
      counts: false,
    });
  });
});
