import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  type FunctionParameterDefinition,
  type FunctionUse,
} from '@codaco/protocol-validation';

import { enIntl, esIntl } from '../../../testing/i18n.ts';
import {
  type FunctionPillData,
  functionIdOf,
  functionPillDataOf,
  functionValueName,
  pillDataFor,
  pillUses,
  type ValueDraft,
} from '../functionDraft.ts';
import {
  chosenInSlot,
  chosenValue,
  clearedSlot,
  losesValues,
  newPill,
  pastedPill,
  type PillDrawing,
  pillParts,
  pillSlots,
  pillText,
  slotKeyOf,
  typedIntoSlot,
  withAddedValue,
  withoutValueAt,
} from '../functionPill.ts';
import { pillLeaving } from '../functionProblems.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const FRIEND = testTypeId('friend');
const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('name'),
});
const FIND = testId('function/find');
const INITIALS = testId('function/initials');
const LETTERS = testId('function/letters');

const names = {
  valueName: (name: string) => (name === NAME ? 'Name' : name),
  nodeTypeName: (type: string) => (type === PERSON ? 'Person' : type),
  edgeTypeName: (type: string) => (type === FRIEND ? 'Friend' : type),
};

const drawing: PillDrawing = {
  intl: enIntl,
  names,
  valueSpec: (name) => ['span', {}, names.valueName(name)],
  entityTypeSpec: (entity, type) => [
    'span',
    { 'data-entity': entity },
    entity === 'node' ? names.nodeTypeName(type) : names.edgeTypeName(type),
  ],
  nestedFrame: () => ['span', {}, 0],
  ofEntity: (role, text) =>
    role === 'edgeFrom' ? `First node: ${text}` : text,
};

/** The pill's own use. */
const rootOf = (rootId: string, data: FunctionPillData) => {
  const use = data.uses[rootId];
  if (use === undefined) throw new Error('The pill has no use of its own.');
  return use;
};

describe('a new function’s pill', () => {
  it('starts with the initial values of its parameters', () => {
    const letters = newPill('firstLetters', 'ego', [PERSON]);
    expect(rootOf(letters.id, letters.data)).toEqual({
      function: 'firstLetters',
      role: 'ego',
      parameters: { count: { number: 1 } },
    });
    const find = newPill('findAttribute', 'node', [PERSON]);
    expect(rootOf(find.id, find.data)).toEqual({
      function: 'findAttribute',
      about: 'node',
      parameters: { search: { text: '' } },
    });
  });

  it('counts the only node type there is, and chooses none among several', () => {
    const one = newPill('numberOfNodes', undefined, [PERSON]);
    expect(rootOf(one.id, one.data).parameters).toEqual({ nodeType: PERSON });
    const two = newPill('numberOfNodes', undefined, [PERSON, PLACE]);
    expect(rootOf(two.id, two.data).parameters).toEqual({});
  });

  it('is a new use each time it is put in', () => {
    expect(newPill('nodeNumber', 'node', []).id).not.toBe(
      newPill('nodeNumber', 'node', []).id,
    );
  });
});

describe('a slot of a function’s pill', () => {
  it('keeps what is typed as the literal that it is written as; a number keeps its digits', () => {
    const { id, data } = newPill('firstLetters', 'node', []);
    const typed = typedIntoSlot(id, data, slotKeyOf(id, 'count'), '1a2');
    expect(rootOf(id, typed).parameters.count).toEqual({ number: 12 });
    const cleared = typedIntoSlot(id, data, slotKeyOf(id, 'count'), 'x');
    expect(rootOf(id, cleared).parameters.count).toBeUndefined();
  });

  it('keeps what was typed when the text becomes a regular expression', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    const search = slotKeyOf(id, 'search');
    const typed = typedIntoSlot(id, data, search, '^name');
    const chosen = chosenInSlot(
      id,
      typed,
      search,
      { kind: 'literal', literal: 'pattern' },
      [],
    );
    expect(rootOf(id, chosen.data).parameters.search).toEqual({
      pattern: '^name',
    });
    expect(chosen.focus).toBe(search);
  });

  it('takes a function as a new use nested in the pill, whose first slot takes the keyboard', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    const search = slotKeyOf(id, 'search');
    const chosen = chosenInSlot(
      id,
      data,
      search,
      { kind: 'function', function: 'firstLetters', role: 'node' },
      [],
    );
    const nested = Object.keys(chosen.data.uses).find((use) => use !== id);
    if (nested === undefined) throw new Error('No nested use.');
    expect(rootOf(id, chosen.data).parameters.search).toEqual({
      value: functionValueName(nested),
    });
    expect(chosen.focus).toBe(slotKeyOf(nested, 'from'));

    // Cleared, the slot is text again, and the nested use goes with it.
    const cleared = clearedSlot(id, chosen.data, search);
    expect(Object.keys(cleared.uses)).toEqual([id]);
    expect(rootOf(id, cleared).parameters.search).toEqual({ text: '' });
  });

  it('is named for a screen reader with its parameter, its function and those it is in', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    const chosen = chosenInSlot(
      id,
      data,
      slotKeyOf(id, 'search'),
      { kind: 'function', function: 'firstLetters', role: 'node' },
      [],
    ).data;
    const labels = pillSlots(id, chosen, drawing).map((slot) => slot.label);
    expect(labels).toEqual([
      'Text to look for, Find attribute',
      'Text, First letters, in Text to look for, Find attribute. Press Enter or Alt+Down Arrow to choose it.',
      'How many letters, First letters, in Text to look for, Find attribute',
    ]);
  });

  it('names a chosen value and how to change it', () => {
    const { id, data } = newPill('initials', 'node', []);
    const chosen = chosenInSlot(
      id,
      data,
      slotKeyOf(id, 'from'),
      { kind: 'value', name: NAME },
      [],
    ).data;
    expect(pillSlots(id, chosen, drawing)[0]?.label).toBe(
      'Text, Initials: Name. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.',
    );
  });

  it('says what is wrong with its value, in the interface’s language', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    expect(pillSlots(id, data, drawing)[0]?.problem).toBe(
      'Enter the text to look for.',
    );
  });
});

describe('the edge type of Number of edges, which can be left out', () => {
  const edges = () => newPill('numberOfEdges', 'node', [PERSON]);
  const slotOf = (id: string) => slotKeyOf(id, 'edgeType');

  it('starts as any type, which is complete and is stored without a key', () => {
    const { id, data } = edges();
    expect(rootOf(id, data)).toEqual({
      function: 'numberOfEdges',
      about: 'node',
      parameters: {},
    });
    const [slot] = pillSlots(id, data, drawing);
    expect(slot).not.toHaveProperty('problem');
    expect(slot?.label).toBe(
      'Edge type, Number of edges: any type. Press Enter or Alt+Down Arrow to change it.',
    );
    expect(slot?.entry).toMatchObject({ display: null });
    expect(pillLeaving(id, data, {})).toEqual({ outcome: 'keep' });
    // `toStrictEqual`, so that a key that is `undefined` is a difference.
    expect(pillUses(id, data)).toStrictEqual({
      [id]: { function: 'numberOfEdges', about: 'node' },
    });
  });

  it('is an edge type once one is chosen, and any type again once it is not', () => {
    const { id, data } = edges();
    const choose = (from: FunctionPillData, type: string | undefined) =>
      chosenInSlot(id, from, slotOf(id), { kind: 'entityType', type }, []).data;
    const chosen = choose(data, FRIEND);
    expect(pillUses(id, chosen)).toStrictEqual({
      [id]: { function: 'numberOfEdges', about: 'node', edgeType: FRIEND },
    });
    const [slot] = pillSlots(id, chosen, drawing);
    expect(slot?.label).toBe(
      'Edge type, Number of edges: Friend. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.',
    );
    // Drawn as an edge type, though a node type's key is a string as well.
    expect(slot?.entry).toMatchObject({
      display: ['span', { 'data-entity': 'edge' }, 'Friend'],
    });

    const any = { [id]: { function: 'numberOfEdges', about: 'node' } };
    expect(pillUses(id, choose(chosen, undefined))).toStrictEqual(any);
    expect(pillUses(id, clearedSlot(id, chosen, slotOf(id)))).toStrictEqual(
      any,
    );
    // Nor is a key that is empty ever stored.
    expect(pillUses(id, choose(chosen, ''))).toStrictEqual(any);
  });
});

describe('the values of a function that takes several', () => {
  const sum = () => {
    const pill = newPill('add', undefined, [PERSON]);
    const slot = (index: number) => slotKeyOf(pill.id, 'values', index);
    const typed = ['1.25', '-3'].reduce(
      (data, text, index) => typedIntoSlot(pill.id, data, slot(index), text),
      pill.data,
    );
    return { ...pill, data: typed, slot };
  };
  const valuesOf = (rootId: string, data: FunctionPillData) =>
    rootOf(rootId, data).parameters.values;

  it('are slots of their own, as many as the function needs to begin with', () => {
    const { id, data } = newPill('average', undefined, [PERSON]);
    const labels = pillSlots(id, data, drawing).map((slot) => slot.label);
    expect(labels).toEqual(['Value 1, Average', 'Value 2, Average']);
  });

  it('can be decimals and negative numbers', () => {
    const { id, data } = sum();
    expect(valuesOf(id, data)).toEqual([{ number: 1.25 }, { number: -3 }]);
    expect(pillUses(id, data)).toEqual({
      [id]: { function: 'add', values: [{ number: 1.25 }, { number: -3 }] },
    });
    expect(pillText(enIntl, id, data, names, (_role, text) => text)).toBe(
      'Add (1.25, -3)',
    );
  });

  it('keep a number that is still being typed, which cannot be stored yet', () => {
    const { id, data, slot } = sum();
    const typing = typedIntoSlot(id, data, slot(1), '-');
    expect(pillUses(id, typing)).toBeUndefined();
    const typed = typedIntoSlot(id, typing, slot(1), '-0.5');
    expect(valuesOf(id, typed)).toEqual([{ number: 1.25 }, { number: -0.5 }]);
  });

  it('are added at the end, and deleted down to those that the function needs', () => {
    const { id, data, slot } = sum();
    const longer = typedIntoSlot(
      id,
      withAddedValue(data, id, 'values'),
      slot(2),
      '7',
    );
    expect(valuesOf(id, longer)).toEqual([
      { number: 1.25 },
      { number: -3 },
      { number: 7 },
    ]);
    const shorter = withoutValueAt(id, longer, slot(0));
    expect(valuesOf(id, shorter)).toEqual([{ number: -3 }, { number: 7 }]);
    expect(withoutValueAt(id, shorter, slot(0))).toBe(shorter);
  });

  it('take the functions nested in them with them, and rename those when pasted', () => {
    const { id, data, slot } = sum();
    const { data: nested } = chosenInSlot(
      id,
      withAddedValue(data, id, 'values'),
      slot(2),
      {
        kind: 'function',
        function: 'numberOfNodes',
        role: undefined,
      },
      [PERSON],
    );
    expect(Object.keys(nested.uses)).toHaveLength(2);

    const pasted = pastedPill(functionValueName(id), nested, {});
    const pastedId = functionIdOf(pasted.id) ?? '';
    const pastedData = functionPillDataOf(pasted.data);
    const stored =
      pastedData === undefined ? undefined : pillUses(pastedId, pastedData);
    const uses = Object.entries(stored ?? {});
    expect(uses).toHaveLength(2);
    expect(uses.map(([key]) => key)).not.toContain(id);
    const [count] =
      uses.find(([, use]) => use.function === 'numberOfNodes') ?? [];
    expect(stored?.[pastedId]).toEqual({
      function: 'add',
      values: [
        { number: 1.25 },
        { number: -3 },
        { value: functionValueName(count ?? '') },
      ],
    });

    expect(Object.keys(withoutValueAt(id, nested, slot(2)).uses)).toEqual([id]);
  });
});

describe('a function that replaces another', () => {
  const NUMBER: FunctionParameterDefinition = {
    key: 'value',
    label: 'Value',
    literals: ['number'],
    values: 'number',
    effect: 'subject',
  };
  const sum: ValueDraft = {
    uses: {
      [FIND]: {
        function: 'add',
        parameters: { values: [{ number: 1 }, { value: NAME }] },
      },
    },
    value: { value: functionValueName(FIND) },
  };
  const become = (kind: 'average' | 'today' | 'numberOfNodes') =>
    chosenValue(
      NUMBER,
      sum,
      { kind: 'function', function: kind, role: undefined },
      [PERSON, PLACE],
    );

  it('keeps the values that both take', () => {
    const average = become('average');
    expect(Object.values(average.uses)).toEqual([
      expect.objectContaining({
        function: 'average',
        parameters: { values: [{ number: 1 }, { value: NAME }] },
      }),
    ]);
    expect(losesValues(sum, average)).toBe(false);
  });

  it('loses the others, which is asked about first', () => {
    expect(losesValues(sum, become('numberOfNodes'))).toBe(true);
    expect(losesValues(sum, { uses: {}, value: { number: 3 } })).toBe(true);
    // A function in which nothing has been set has nothing to lose.
    expect(losesValues(become('numberOfNodes'), sum)).toBe(false);
  });
});

describe('a date in a function’s pill', () => {
  const typedDate = (text: string) => {
    const { id, data } = newPill('yearsSince', undefined, [PERSON]);
    return { id, data: typedIntoSlot(id, data, slotKeyOf(id, 'date'), text) };
  };
  const problemOf = ({ id, data }: ReturnType<typeof typedDate>) =>
    pillSlots(id, data, drawing)[0]?.problem;

  it('is stored once it is a date', () => {
    const { id, data } = typedDate('1990-12-31');
    expect(pillUses(id, data)).toEqual({
      [id]: { function: 'yearsSince', date: { date: '1990-12-31' } },
    });
  });

  it.each([
    ['', 'Enter a date or choose a value.'],
    [
      '1990-02-31',
      'Enter a date that exists, as year-month-day, such as 1990-12-31.',
    ],
    [
      '1990',
      'Enter a date that exists, as year-month-day, such as 1990-12-31.',
    ],
  ])('is refused as “%s”', (text, problem) => {
    const typed = typedDate(text);
    expect(pillUses(typed.id, typed.data)).toBeUndefined();
    expect(problemOf(typed)).toBe(problem);
  });
});

describe('the words of a function’s pill', () => {
  it('put the parameters in brackets, said of one of two nodes', () => {
    const { id, data } = newPill('findAttribute', 'edgeFrom', []);
    expect(pillParts(id, data, drawing)).toEqual([
      'First node: ',
      'Find attribute (',
      { slot: slotKeyOf(id, 'search') },
      ')',
    ]);
  });

  // Spanish writes "e" for "y" before an /i/ sound, so the words between
  // two slots are chosen by what the second slot shows.
  it('join the parameters by the words that their slots show', () => {
    const CHILDREN = testVariableId('children');
    const data: FunctionPillData = {
      uses: {
        [LETTERS]: {
          function: 'firstLetters',
          parameters: { from: { value: NAME }, count: { value: CHILDREN } },
        },
      },
    };
    const spanish = (shown: string): PillDrawing => ({
      ...drawing,
      intl: esIntl,
      names: {
        ...names,
        valueName: (name) => (name === NAME ? 'Nombre' : shown),
      },
    });
    // The words between the two slots.
    const between = (shown: string) => {
      const parts = pillParts(LETTERS, data, spanish(shown));
      const first = parts.findIndex((part) => typeof part !== 'string');
      return parts[first + 1];
    };

    expect(between('Hijos')).toBe(' e ');
    expect(between('Ingresos')).toBe(' e ');
    expect(between('Edad')).toBe(' y ');
  });

  it('name a nested function by its own words where the pill cannot be edited', () => {
    const data: FunctionPillData = {
      uses: {
        [INITIALS]: {
          function: 'initials',
          parameters: { from: { value: functionValueName(LETTERS) } },
        },
        [LETTERS]: {
          function: 'firstLetters',
          parameters: { from: { value: NAME }, count: { number: 2 } },
        },
      },
    };
    expect(pillText(enIntl, INITIALS, data, names, drawing.ofEntity)).toBe(
      'Initials (First letters (Name, 2))',
    );
  });
});

describe('the uses of a function’s pill', () => {
  const stored: Readonly<Record<string, FunctionUse>> = {
    [INITIALS]: {
      function: 'initials',
      from: { value: functionValueName(LETTERS) },
    },
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: NAME },
      count: { number: 2 },
    },
  };

  it('are read from the owner with every use nested in them, and written back the same', () => {
    const data = pillDataFor(INITIALS, stored);
    if (data === undefined) throw new Error('No pill.');
    expect(Object.keys(data.uses).toSorted()).toEqual(
      [INITIALS, LETTERS].toSorted(),
    );
    expect(pillUses(INITIALS, data)).toEqual(stored);
  });

  it('are not ready to store while a parameter is refused', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    expect(pillUses(id, data)).toBeUndefined();
    const typed = typedIntoSlot(id, data, slotKeyOf(id, 'search'), 'name');
    expect(pillUses(id, typed)).toEqual({
      [id]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
    });
  });

  it('are taken back when they are left incomplete just after they were put in', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    expect(pillLeaving(id, data, {})).toEqual({
      outcome: 'takeBack',
      announcement:
        'Find attribute was removed, because it needs some text to look for.',
    });
  });

  it('go back to the owner’s when they are left incomplete', () => {
    const data = pillDataFor(INITIALS, stored);
    if (data === undefined) throw new Error('No pill.');
    const broken = typedIntoSlot(
      INITIALS,
      data,
      slotKeyOf(LETTERS, 'count'),
      '',
    );
    expect(pillLeaving(INITIALS, broken, stored)).toEqual({
      outcome: 'revert',
      data,
      announcement:
        'Initials was put back to its last parameters, because the number of letters must be a whole number from 1 to 100.',
    });
    expect(pillLeaving(INITIALS, data, stored)).toEqual({ outcome: 'keep' });
  });
});

describe('a pasted function’s pill', () => {
  const stored: Readonly<Record<string, FunctionUse>> = {
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: NAME },
      count: { number: 2 },
    },
  };

  it('is the same use where the owner declares it, with the owner’s parameters', () => {
    expect(
      pastedPill(functionValueName(LETTERS), { uses: {} }, stored),
    ).toEqual({
      id: functionValueName(LETTERS),
      data: pillDataFor(LETTERS, stored),
    });
  });

  it('is a new use, with new ids for those nested in it, where the owner does not', () => {
    const data: FunctionPillData = {
      uses: {
        [INITIALS]: {
          function: 'initials',
          parameters: { from: { value: functionValueName(LETTERS) } },
        },
        [LETTERS]: {
          function: 'firstLetters',
          parameters: { from: { value: NAME }, count: { number: 2 } },
        },
      },
    };
    const pasted = pastedPill(functionValueName(INITIALS), data, {});
    expect(pasted.id).not.toBe(functionValueName(INITIALS));
    const uses = (pasted.data as FunctionPillData).uses;
    expect(Object.keys(uses)).toHaveLength(2);
    expect(Object.keys(uses)).not.toContain(INITIALS);
    expect(Object.keys(uses)).not.toContain(LETTERS);
  });

  it('arrives as it is where it is not valid, to be reported', () => {
    expect(pastedPill(functionValueName(INITIALS), { uses: {} }, {})).toEqual({
      id: functionValueName(INITIALS),
      data: { uses: {} },
    });
  });
});
