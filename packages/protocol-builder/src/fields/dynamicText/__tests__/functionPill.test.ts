import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  type FunctionUse,
} from '@codaco/protocol-validation';

import { enIntl, esIntl } from '../../../testing/i18n.ts';
import { functionUseText } from '../functionCatalog.ts';
import {
  chosenInSlot,
  clearedSlot,
  type FunctionPillData,
  functionValueName,
  newPill,
  pastedPill,
  type PillDrawing,
  pillDataFor,
  pillLeaving,
  pillParts,
  pillSlots,
  pillText,
  pillUses,
  slotKeyOf,
  typedIntoSlot,
} from '../functionPill.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('name'),
});
const FIND = testId('function/find');
const LETTERS = testId('function/letters');

const names = {
  valueName: (name: string) => (name === NAME ? 'Name' : name),
  nodeTypeName: (type: string) => (type === PERSON ? 'Person' : type),
};

const drawing: PillDrawing = {
  intl: enIntl,
  names,
  valueSpec: (name) => ['span', {}, names.valueName(name)],
  nodeTypeSpec: (type) => ['span', {}, names.nodeTypeName(type)],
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
      'Attribute, First letters, in Text to look for, Find attribute. Press Enter or Alt+Down Arrow to choose it.',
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
      'Attribute, Initials: Name. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.',
    );
  });

  it('says what is wrong with its value, in the interface’s language', () => {
    const { id, data } = newPill('findAttribute', 'node', []);
    expect(pillSlots(id, data, drawing)[0]?.problem).toBe(
      'Enter the text to look for.',
    );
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
        [FIND]: {
          function: 'findAttribute',
          about: 'node',
          parameters: { search: { value: functionValueName(LETTERS) } },
        },
        [LETTERS]: {
          function: 'firstLetters',
          parameters: { from: { value: NAME }, count: { number: 2 } },
        },
      },
    };
    expect(
      pillText(FIND, data, names, drawing.ofEntity, (use, useNames) =>
        functionUseText(enIntl, use, useNames),
      ),
    ).toBe('Find attribute (First letters (Name, 2))');
  });
});

describe('the uses of a function’s pill', () => {
  const stored: Readonly<Record<string, FunctionUse>> = {
    [FIND]: {
      function: 'findAttribute',
      about: 'node',
      search: { value: functionValueName(LETTERS) },
    },
    [LETTERS]: {
      function: 'firstLetters',
      from: { value: NAME },
      count: { number: 2 },
    },
  };

  it('are read from the owner with every use nested in them, and written back the same', () => {
    const data = pillDataFor(FIND, stored);
    if (data === undefined) throw new Error('No pill.');
    expect(Object.keys(data.uses).toSorted()).toEqual(
      [FIND, LETTERS].toSorted(),
    );
    expect(pillUses(FIND, data)).toEqual(stored);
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
    const data = pillDataFor(FIND, stored);
    if (data === undefined) throw new Error('No pill.');
    const broken = typedIntoSlot(FIND, data, slotKeyOf(LETTERS, 'count'), '');
    expect(pillLeaving(FIND, broken, stored)).toEqual({
      outcome: 'revert',
      data,
      announcement:
        'Find attribute was put back to its last parameters, because the number of letters must be a whole number from 1 to 100.',
    });
    expect(pillLeaving(FIND, data, stored)).toEqual({ outcome: 'keep' });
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
        [FIND]: {
          function: 'findAttribute',
          about: 'node',
          parameters: { search: { value: functionValueName(LETTERS) } },
        },
        [LETTERS]: {
          function: 'firstLetters',
          parameters: { from: { value: NAME }, count: { number: 2 } },
        },
      },
    };
    const pasted = pastedPill(functionValueName(FIND), data, {});
    expect(pasted.id).not.toBe(functionValueName(FIND));
    const uses = (pasted.data as FunctionPillData).uses;
    expect(Object.keys(uses)).toHaveLength(2);
    expect(Object.keys(uses)).not.toContain(FIND);
    expect(Object.keys(uses)).not.toContain(LETTERS);
  });

  it('arrives as it is where it is not valid, to be reported', () => {
    expect(pastedPill(functionValueName(FIND), { uses: {} }, {})).toEqual({
      id: functionValueName(FIND),
      data: { uses: {} },
    });
  });
});
