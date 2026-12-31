import { describe, expect, it } from 'vitest';

import {
  columnCanBeStoredIn,
  dataFileAnswer,
  dataFileColumnValues,
  dataFileOptionColumnsAnswer,
  dataFilePosition,
} from '../dataFileAnswers.ts';

const options = (...values: (string | number | boolean)[]) =>
  values.map((value) => ({ value }));

describe('dataFileAnswer', () => {
  it('reads a CSV cell as the type of its attribute', () => {
    expect(dataFileAnswer({ type: 'number' }, '36', 'csv')).toBe(36);
    expect(dataFileAnswer({ type: 'scalar' }, '0.5', 'csv')).toBe(0.5);
    expect(dataFileAnswer({ type: 'boolean' }, 'TRUE', 'csv')).toBe(true);
    expect(dataFileAnswer({ type: 'boolean' }, ' false ', 'csv')).toBe(false);
    expect(dataFileAnswer({ type: 'datetime' }, '1990-04-01', 'csv')).toBe(
      '1990-04-01',
    );
    expect(dataFileAnswer({ type: 'text' }, '42', 'csv')).toBe('42');
    expect(dataFileAnswer({ type: 'location' }, 'anything', 'csv')).toBe(
      'anything',
    );
  });

  it('gives no answer for a value that its attribute cannot store', () => {
    expect(dataFileAnswer({ type: 'number' }, 'Ama', 'csv')).toBeUndefined();
    expect(dataFileAnswer({ type: 'number' }, '0x10', 'csv')).toBeUndefined();
    expect(dataFileAnswer({ type: 'scalar' }, 'Ama', 'csv')).toBeUndefined();
    expect(dataFileAnswer({ type: 'boolean' }, 'yes', 'csv')).toBeUndefined();
    expect(
      dataFileAnswer({ type: 'datetime' }, '04/01/1990', 'csv'),
    ).toBeUndefined();
    expect(
      dataFileAnswer(
        { type: 'categorical', options: options('a') },
        'b',
        'csv',
      ),
    ).toBeUndefined();
    expect(
      dataFileAnswer(
        { type: 'categorical', options: options('a') },
        '["a","b"]',
        'csv',
      ),
    ).toBeUndefined();
  });

  it('gives no answer for a blank cell', () => {
    expect(dataFileAnswer({ type: 'text' }, '', 'csv')).toBeUndefined();
    expect(dataFileAnswer({ type: 'number' }, null, 'json')).toBeUndefined();
  });

  it("names the attribute's own option values, each once", () => {
    const target = { type: 'categorical', options: options('Yes', 1) };
    expect(dataFileAnswer(target, '["Yes ","1",1]', 'csv')).toEqual(['Yes', 1]);
    expect(dataFileAnswer(target, '[1]', 'csv')).toEqual([1]);
    expect(
      dataFileAnswer(
        { type: 'ordinal', options: options('high') },
        'high',
        'csv',
      ),
    ).toBe('high');
  });

  // During the interview, a categorical answer is the list of the options
  // that were chosen (CheckboxGroup, ToggleButtonGroup, CategoricalBin), and
  // an ordinal answer is the one option that was chosen (RadioGroup,
  // LikertScale, OrdinalBin). An answer read from a data file has the same
  // shape, so a rule reads it as it reads an answer given during the
  // interview.
  describe('gives an answer the shape that its type has during the interview', () => {
    const categorical = {
      type: 'categorical',
      options: options('a', 'b', 1),
    };
    const ordinal = { type: 'ordinal', options: options('low', 'high', 1) };

    it('reads one option in a cell as a list of that one option for a categorical attribute', () => {
      expect(dataFileAnswer(categorical, 'a', 'csv')).toEqual(['a']);
      expect(dataFileAnswer(categorical, '1', 'csv')).toEqual([1]);
      expect(dataFileAnswer(categorical, 'a', 'json')).toEqual(['a']);
      expect(dataFileAnswer(categorical, 1, 'json')).toEqual([1]);
      expect(dataFileAnswer(categorical, '["a","b"]', 'csv')).toEqual([
        'a',
        'b',
      ]);
      expect(dataFileAnswer(categorical, ['b'], 'json')).toEqual(['b']);
    });

    it('reads a list that names one option as that option for an ordinal attribute', () => {
      expect(dataFileAnswer(ordinal, '["low"]', 'csv')).toBe('low');
      expect(dataFileAnswer(ordinal, ['high'], 'json')).toBe('high');
      expect(dataFileAnswer(ordinal, '[1]', 'csv')).toBe(1);
      // Two spellings of one option name that option.
      expect(dataFileAnswer(ordinal, '["low","low "]', 'csv')).toBe('low');
      expect(dataFileAnswer(ordinal, 'low', 'csv')).toBe('low');
      expect(dataFileAnswer(ordinal, 'high', 'json')).toBe('high');
    });

    it('refuses, for an ordinal attribute, a list that names more than one option', () => {
      expect(dataFileAnswer(ordinal, '["low","high"]', 'csv')).toBeUndefined();
      expect(dataFileAnswer(ordinal, ['low', 'high'], 'json')).toBeUndefined();
      // An empty list names no option, so it is no answer.
      expect(dataFileAnswer(ordinal, '[]', 'csv')).toBeUndefined();
    });
  });

  it("keeps a JSON network's typed answers, and refuses one of the wrong type", () => {
    expect(dataFileAnswer({ type: 'number' }, 36, 'json')).toBe(36);
    expect(dataFileAnswer({ type: 'number' }, '36', 'json')).toBeUndefined();
    expect(dataFileAnswer({ type: 'boolean' }, false, 'json')).toBe(false);
    expect(dataFileAnswer({ type: 'boolean' }, 'true', 'json')).toBeUndefined();
    expect(
      columnCanBeStoredIn(dataFileColumnValues(['true', 'false'], 'json'), {
        type: 'boolean',
      }),
    ).toBe(false);
    expect(dataFileAnswer({ type: 'text' }, 42, 'json')).toBe(42);
  });
});

// JSON reads a number too large to be finite as Infinity.
describe('a number too large to be finite', () => {
  const target = {
    type: 'categorical',
    options: options('1e999', 'Infinity'),
  };

  it('is the text of its CSV cell, so it names the option written that way', () => {
    expect(dataFileAnswer(target, '1e999', 'csv')).toEqual(['1e999']);
    expect(dataFileAnswer(target, ' 1e999 ', 'csv')).toEqual(['1e999']);
    expect(
      dataFileAnswer(
        { type: 'ordinal', options: options('-1e999') },
        '-1e999',
        'csv',
      ),
    ).toBe('-1e999');

    const column = dataFileColumnValues(['1e999', '7'], 'csv');
    expect(column).toEqual({
      storableTypes: [],
      optionValues: ['1e999', 7],
    });
    expect(columnCanBeStoredIn(column, target)).toBe(false);
    expect(
      columnCanBeStoredIn(column, {
        type: 'categorical',
        options: options('1e999', 7),
      }),
    ).toBe(true);
  });

  it.each([
    ['a list in a CSV cell', '["a",1e999]', 'csv' as const],
    ['a JSON network', JSON.parse('1e999') as unknown, 'json' as const],
    [
      'a list in a JSON network',
      JSON.parse('["a",1e999]') as unknown,
      'json' as const,
    ],
  ])('is not an option value in %s', (_, value, kind) => {
    const withText = {
      type: 'categorical',
      options: options('a', '1e999', 'Infinity'),
    };
    expect(dataFileAnswer(withText, value, kind)).toBeUndefined();
    const column = dataFileColumnValues([value], kind);
    expect(column).toEqual({ storableTypes: [] });
    expect(columnCanBeStoredIn(column, withText)).toBe(false);
  });
});

describe('dataFilePosition', () => {
  it('reads a position from a CSV cell written as JSON, or from a JSON network', () => {
    expect(dataFilePosition('{"x":0.25,"y":0.5}', 'csv')).toEqual({
      x: 0.25,
      y: 0.5,
    });
    expect(dataFilePosition({ x: 1, y: 2 }, 'json')).toEqual({ x: 1, y: 2 });
  });

  it('gives no position for a value that is not one', () => {
    expect(dataFilePosition('Ama', 'csv')).toBeUndefined();
    expect(dataFilePosition('{"x":1}', 'csv')).toBeUndefined();
    expect(dataFilePosition('{"x":1,"y":2}', 'json')).toBeUndefined();
    expect(dataFilePosition('Ama', 'json')).toBeUndefined();
  });
});

describe('columnCanBeStoredIn', () => {
  const column = (values: unknown[], kind: 'csv' | 'json' = 'csv') =>
    dataFileColumnValues(values, kind);

  it('offers no layout to store a column of positions in, as a layout is not an attribute', () => {
    expect(column(['{"x":1,"y":2}', '{"x":0.5,"y":0}']).storableTypes).toEqual(
      [],
    );
  });

  it('stores any column in a text or location attribute', () => {
    const names = column(['Ama', 'B']);
    expect(columnCanBeStoredIn(names, { type: 'text' })).toBe(true);
    expect(columnCanBeStoredIn(names, { type: 'location' })).toBe(true);
  });

  it('stores a column only in an attribute that can store each of its values', () => {
    const names = column(['Ama', 'B', '']);
    for (const type of ['number', 'scalar', 'boolean', 'datetime']) {
      expect(columnCanBeStoredIn(names, { type })).toBe(false);
    }
    expect(
      columnCanBeStoredIn(column(['1', '', '2.5']), { type: 'number' }),
    ).toBe(true);
    expect(
      columnCanBeStoredIn(column(['true', 'False']), { type: 'boolean' }),
    ).toBe(true);
    expect(
      columnCanBeStoredIn(column(['2020-01-02', '2020-03']), {
        type: 'datetime',
      }),
    ).toBe(true);
    expect(
      columnCanBeStoredIn(column(['{"x":1,"y":2}']), { type: 'layout' }),
    ).toBe(true);
    expect(
      columnCanBeStoredIn(column([{ x: 1, y: 2 }], 'json'), { type: 'layout' }),
    ).toBe(true);
  });

  it('stores a column in a categorical or ordinal attribute when every value names an option', () => {
    const target = { type: 'categorical', options: options('cat', 'dog') };
    expect(columnCanBeStoredIn(column(['cat', '["cat","dog"]']), target)).toBe(
      true,
    );
    expect(columnCanBeStoredIn(column(['cat', 'Ama']), target)).toBe(false);
    expect(
      columnCanBeStoredIn(column(['high']), {
        type: 'ordinal',
        options: options('low', 'high'),
      }),
    ).toBe(true);
    expect(columnCanBeStoredIn(column([{ x: 1 }], 'json'), target)).toBe(false);
  });

  it('stores a column in an ordinal attribute only when no list names more than one option', () => {
    const ordinal = { type: 'ordinal', options: options('low', 'high') };
    const categorical = {
      type: 'categorical',
      options: options('low', 'high'),
    };
    const lists = column(['low', '["high"]', '["low","high"]']);
    expect(lists.optionGroups).toEqual([['low', 'high']]);
    expect(columnCanBeStoredIn(lists, ordinal)).toBe(false);
    expect(columnCanBeStoredIn(lists, categorical)).toBe(true);
    expect(
      columnCanBeStoredIn(column([['low', 'high']], 'json'), ordinal),
    ).toBe(false);

    // A list that names one option, even by two spellings, is that option.
    const single = column(['low', '["high"]', '["low","low "]']);
    expect(columnCanBeStoredIn(single, ordinal)).toBe(true);
    expect(column(['low', '["high"]']).optionGroups).toBeUndefined();

    // Two lists that share an option are read as one group.
    expect(column(['["low","low "]', '["low ","high"]']).optionGroups).toEqual([
      ['low', 'low ', 'high'],
    ]);
  });

  it('agrees with dataFileAnswer about which values an ordinal attribute stores', () => {
    const ordinal = { type: 'ordinal', options: options('low', 'high') };
    const cells = ['low', '["high"]', '["low","low "]', '["low","high"]', '[]'];
    for (const cell of cells) {
      const answer = dataFileAnswer(ordinal, cell, 'csv');
      const stored = columnCanBeStoredIn(column([cell]), ordinal);
      // An empty list is no answer, as an empty cell is, so a column of them
      // can be stored.
      expect(stored).toBe(answer !== undefined || cell === '[]');
    }
  });

  it('refuses a categorical attribute for a column with more values than any attribute has options', () => {
    const many = column(Array.from({ length: 501 }, (_, index) => `v${index}`));
    expect(many.optionValues).toBeUndefined();
    expect(
      columnCanBeStoredIn(many, {
        type: 'categorical',
        options: options('v0'),
      }),
    ).toBe(false);
  });

  it('stores a column with no values in any attribute', () => {
    const empty = column(['', '  ']);
    for (const type of ['number', 'boolean', 'datetime', 'layout']) {
      expect(columnCanBeStoredIn(empty, { type })).toBe(true);
    }
    expect(
      columnCanBeStoredIn(empty, {
        type: 'categorical',
        options: options('a'),
      }),
    ).toBe(true);
  });
});

describe('a column mapped to one option of a categorical attribute', () => {
  const category = {
    type: 'categorical',
    options: options('friend', 'family', 1),
  };
  const column = (values: unknown[], kind: 'csv' | 'json' = 'csv') =>
    dataFileColumnValues(values, kind);

  it('selects the option of each column that is true, in the order of the options, each once', () => {
    expect(
      dataFileOptionColumnsAnswer(
        category,
        [
          { option: 'family', value: 'TRUE' },
          { option: 'friend', value: ' true ' },
          { option: 'family', value: 'true' },
          { option: '1', value: 'false' },
        ],
        'csv',
      ),
    ).toEqual(['friend', 'family']);
  });

  it("gives the attribute's own option value, compared as option values are", () => {
    expect(
      dataFileOptionColumnsAnswer(
        category,
        [{ option: '1', value: 'true' }],
        'csv',
      ),
    ).toEqual([1]);
  });

  it('gives no answer when no column is true, as an empty list of options is no answer', () => {
    expect(
      dataFileOptionColumnsAnswer(
        category,
        [
          { option: 'friend', value: 'false' },
          { option: 'family', value: '' },
          { option: 1, value: 'yes' },
        ],
        'csv',
      ),
    ).toBeUndefined();
  });

  it('reads a JSON network’s Booleans, and not text that says true', () => {
    expect(
      dataFileOptionColumnsAnswer(
        category,
        [
          { option: 'friend', value: true },
          { option: 'family', value: 'true' },
        ],
        'json',
      ),
    ).toEqual(['friend']);
  });

  it('selects nothing for an option that the attribute does not have, or for an attribute that is not categorical', () => {
    expect(
      dataFileOptionColumnsAnswer(
        category,
        [{ option: 'enemy', value: 'true' }],
        'csv',
      ),
    ).toBeUndefined();
    expect(
      dataFileOptionColumnsAnswer(
        { type: 'ordinal', options: options('friend') },
        [{ option: 'friend', value: 'true' }],
        'csv',
      ),
    ).toBeUndefined();
  });

  it('can store only a column whose every value is true or false, in an option that a categorical attribute has', () => {
    const flags = column(['true', 'FALSE', '']);
    expect(columnCanBeStoredIn(flags, category, 'friend')).toBe(true);
    expect(columnCanBeStoredIn(flags, category, '1')).toBe(true);
    expect(
      columnCanBeStoredIn(column(['true', 'yes']), category, 'friend'),
    ).toBe(false);
    expect(columnCanBeStoredIn(flags, category, 'enemy')).toBe(false);
    expect(
      columnCanBeStoredIn(
        flags,
        { type: 'ordinal', options: options('friend') },
        'friend',
      ),
    ).toBe(false);
    expect(
      columnCanBeStoredIn(column([true, false], 'json'), category, 'friend'),
    ).toBe(true);
    expect(
      columnCanBeStoredIn(column(['true'], 'json'), category, 'friend'),
    ).toBe(false);
  });
});
