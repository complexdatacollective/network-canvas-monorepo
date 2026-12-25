import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type FunctionUse,
  type Variable,
} from '@codaco/protocol-validation';
import {
  attributeName,
  functionName,
} from '@codaco/protocol-validation/testing';

import { resolveTextParts } from '../entityText.ts';
import { functionSubject } from '../functions.ts';
import { evaluateFunction } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { LogicSources } from '../sources.ts';
import { formattersIn, testId, testVariableId } from './textFixtures.ts';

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
          from: { value: attributeName('node', NICKNAME) },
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
    search: { value: attributeName('ego', EGO_TEXT) },
  };
  const counting: FunctionUse = {
    function: 'firstLetters',
    from: { value: attributeName('node', NAME) },
    count: { value: attributeName('ego', EGO_NUMBER) },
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

  it('finds nothing by an answer that is not decrypted yet', () => {
    const UNDEFINED = testVariableId('undefined');
    expect(
      valueOf(searchingFor, {
        attributes: {
          node: { [UNDEFINED]: 'found' },
          ego: { [EGO_TEXT]: [1, 2] },
        },
        // The name is the word that a value which is not there is written as.
        variablesFor: (role) =>
          role === 'node'
            ? { [UNDEFINED]: { name: 'undefined', type: 'text' } }
            : { [EGO_TEXT]: { name: 'which', type: 'text', encrypted: true } },
      }),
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

describe('calculations with numbers', () => {
  const A = testVariableId('a');
  const B = testVariableId('b');
  const numbers = {
    [A]: { name: 'a', type: 'number' },
    [B]: { name: 'b', type: 'scalar' },
  } as Record<string, Variable>;
  const a = { value: attributeName('node', A) };
  const b = { value: attributeName('node', B) };
  const given = (
    answers: Readonly<{ a?: unknown; b?: unknown }>,
    extra: Partial<LogicSources> = {},
  ) =>
    node(
      { [A]: answers.a, [B]: answers.b },
      { variablesFor: () => numbers, ...extra },
    );

  /** Each function of the two numbers `a` and `b`. */
  const uses = {
    add: { function: 'add', values: [a, b] },
    subtract: { function: 'subtract', from: a, subtract: b },
    multiply: { function: 'multiply', values: [a, b] },
    divide: { function: 'divide', dividend: a, divisor: b },
    average: { function: 'average', values: [a, b] },
  } satisfies Record<string, FunctionUse>;

  it.each([
    ['add', 8],
    ['subtract', 4],
    ['multiply', 12],
    ['divide', 3],
    ['average', 4],
  ] as const)('works out %s', (name, result) => {
    expect(evaluateFunction(uses[name], given({ a: 6, b: 2 }))).toEqual({
      missing: false,
      value: result,
      variable: { type: 'number' },
    });
  });

  it.each(['add', 'subtract', 'multiply', 'divide', 'average'] as const)(
    'has no result for %s where either number is missing or is not a number',
    (name) => {
      for (const answers of [{ a: 6 }, { b: 2 }, { a: 6, b: '2' }]) {
        expect(evaluateFunction(uses[name], given(answers)).missing).toBe(true);
      }
    },
  );

  it('works with every value of a list, and with fixed numbers', () => {
    const values = [a, { number: 10 }, b, { number: -1 }];
    const sources = given({ a: 6, b: 1 });
    expect(valueOf({ function: 'add', values }, sources)).toBe(16);
    expect(valueOf({ function: 'average', values }, sources)).toBe(4);
    expect(valueOf({ function: 'multiply', values }, sources)).toBe(-60);
  });

  it('keeps a result to 15 significant digits, and gives 0 no sign', () => {
    expect(valueOf(uses.add, given({ a: 0.1, b: 0.2 }))).toBe(0.3);
    expect(valueOf(uses.divide, given({ a: 1, b: 3 }))).toBe(0.333333333333333);
    expect(valueOf(uses.multiply, given({ a: -1, b: 0 }))).toBe(0);
  });

  it('has no result for a division by 0, nor for one that is too large', () => {
    expect(evaluateFunction(uses.divide, given({ a: 1, b: 0 })).missing).toBe(
      true,
    );
    expect(evaluateFunction(uses.divide, given({ a: 0, b: 0 })).missing).toBe(
      true,
    );
    expect(
      evaluateFunction(uses.multiply, given({ a: 1e200, b: 1e200 })).missing,
    ).toBe(true);
    // A finite result that rounding to 15 digits makes too large.
    expect(
      evaluateFunction(uses.add, given({ a: Number.MAX_VALUE, b: 0 })).missing,
    ).toBe(true);
  });

  it('takes the results of other functions', () => {
    const SUM = testId('sum');
    const sources = given({ a: 6, b: 2 }, { functions: { [SUM]: uses.add } });
    expect(
      valueOf(
        {
          function: 'divide',
          dividend: { value: functionName(SUM) },
          divisor: b,
        },
        sources,
      ),
    ).toBe(4);
  });
});

describe('Today’s date and Years since', () => {
  const BORN = testVariableId('born');
  const TODAY = testId('today');
  const today: FunctionUse = { function: 'today' };
  const sources = (born?: string, date: string | undefined = '2026-12-24') =>
    node(
      { [BORN]: born },
      {
        variablesFor: () =>
          ({ [BORN]: { name: 'born', type: 'datetime' } }) as Record<
            string,
            Variable
          >,
        functions: { [TODAY]: today },
        today: date,
      },
    );
  const age: FunctionUse = {
    function: 'yearsSince',
    date: { value: attributeName('node', BORN) },
  };

  it('gives the date that the place supplies, which text writes in its language', () => {
    expect(evaluateFunction(today, sources())).toEqual({
      missing: false,
      value: '2026-12-24',
      variable: { type: 'datetime' },
    });
    expect(evaluateFunction(today, node({})).missing).toBe(true);
    expect(
      resolveTextParts(
        `{${functionName(TODAY)}}`,
        'en',
        sources(),
        formattersIn('en'),
      ),
    ).toEqual([expect.objectContaining({ text: 'December 24, 2026' })]);
  });

  it('counts the years completed since a date, a month or a year', () => {
    expect(valueOf(age, sources('1990-12-24'))).toBe(36);
    expect(valueOf(age, sources('1990-12-25'))).toBe(35);
    expect(valueOf(age, sources('1990-12'))).toBe(36);
    expect(valueOf(age, sources('1990'))).toBe(36);
    expect(
      valueOf(
        { function: 'yearsSince', date: { date: '2000-01-01' } },
        sources(),
      ),
    ).toBe(26);
    expect(
      valueOf(
        { function: 'yearsSince', date: { value: functionName(TODAY) } },
        sources(),
      ),
    ).toBe(0);
  });

  it('has no result for a date after today, no date, or no date for today', () => {
    expect(evaluateFunction(age, sources('2026-12-25')).missing).toBe(true);
    expect(evaluateFunction(age, sources()).missing).toBe(true);
    expect(evaluateFunction(age, sources('1990-02-30')).missing).toBe(true);
    expect(
      evaluateFunction(age, { ...sources('1990'), today: undefined }).missing,
    ).toBe(true);
  });
});

describe('functionSubject', () => {
  const NUMBER = testId('number');
  const COUNT = testId('count');
  const NESTED = testId('nested');
  const EDGE = testId('edge');
  const sum = (...names: string[]): FunctionUse => ({
    function: 'add',
    values: names.map((value) => ({ value })),
  });

  it('is the node or the edge that a function reads, at any depth, else the whole network', () => {
    const functions = {
      [NUMBER]: { function: 'nodeNumber', about: 'node' },
      [COUNT]: { function: 'numberOfNodes', nodeType: 'person' },
      [NESTED]: sum(functionName(COUNT), functionName(NUMBER)),
      [EDGE]: sum(attributeName('edge', NAME_COUNT), functionName(COUNT)),
    } satisfies Record<string, FunctionUse>;
    expect(functionSubject(NUMBER, functions)).toBe('node');
    expect(functionSubject(NESTED, functions)).toBe('node');
    expect(functionSubject(EDGE, functions)).toBe('edge');
    expect(functionSubject(COUNT, functions)).toBe('whole');
  });
});
