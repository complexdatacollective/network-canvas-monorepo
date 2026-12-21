import { describe, expect, it } from 'vitest';

import {
  collectDataFileColumns,
  commonColumnType,
  DataFileColumnsError,
  dataFileAssetIds,
  dataFileKindOf,
  headingNamesVariable,
  inferColumnType,
  matchColumnsToVariables,
  optionColumnTarget,
  readDataFileColumns,
} from '../dataFileColumns.ts';

/** The headings of a data file's columns, without their types. */
const readHeadings = async (
  file: Parameters<typeof readDataFileColumns>[0],
): Promise<string[]> =>
  (await readDataFileColumns(file)).map(({ heading }) => heading);

const TEXT = { type: 'text' };
const NUMBER = { type: 'number' };

/** What a column of numbers can be stored in, besides text. */
const NUMBERS = ['number', 'scalar'];
/** What a column of whole dates or months can be stored in, besides text. */
const DATES = ['datetime'];
/** What a column with no values can be stored in: anything. */
const ANYTHING = ['number', 'scalar', 'boolean', 'datetime'];

const cafe = `caf${String.fromCharCode(0xe9)}`;
const cafeDecomposed = `cafe${String.fromCharCode(0x301)}`;

describe('dataFileKindOf', () => {
  it('reads the kind from the extension, ignoring case', () => {
    expect(dataFileKindOf('people.csv')).toBe('csv');
    expect(dataFileKindOf('People.CSV')).toBe('csv');
    expect(dataFileKindOf('network.v2.json')).toBe('json');
  });

  it('gives nothing for a file that is not a data file', () => {
    expect(dataFileKindOf('photo.png')).toBeUndefined();
    expect(dataFileKindOf('csv')).toBeUndefined();
    expect(dataFileKindOf('notes.csv.txt')).toBeUndefined();
  });
});

describe('readDataFileColumns', () => {
  it('gives the headings of a CSV file in file order, naming a blank heading by its position', async () => {
    await expect(
      readHeadings({
        content: 'surname,,age,name\nSmith,x,30,Ann\n',
        kind: 'csv',
      }),
    ).resolves.toEqual(['surname', 'field2', 'age', 'name']);
  });

  it('gives a repeated CSV heading once, where it first appears', async () => {
    await expect(
      readHeadings({ content: 'name,age,name\nA,1,B\n', kind: 'csv' }),
    ).resolves.toEqual(['name', 'age']);
  });

  it('leaves out a JSON attribute with a blank name', async () => {
    await expect(
      readHeadings({
        content: '{"nodes":[{"attributes":{"":"x","name":"Ann"}}]}',
        kind: 'json',
      }),
    ).resolves.toEqual(['name']);
  });

  it('gives the headings of a CSV file that has no rows', async () => {
    await expect(
      readHeadings({ content: 'name,age\n', kind: 'csv' }),
    ).resolves.toEqual(['name', 'age']);
  });

  it('gives the attribute names of the nodes of a JSON network in the order in which they first appear, and not those of its edges', async () => {
    const network = {
      nodes: [
        { attributes: { name: 'Ann', age: 30 } },
        { type: 'person' },
        { attributes: { nickname: 'Bo', name: 'Bob' } },
      ],
      edges: [{ attributes: { strength: 3 } }],
    };

    await expect(
      readHeadings({ content: JSON.stringify(network), kind: 'json' }),
    ).resolves.toEqual(['name', 'age', 'nickname']);
  });

  it('keeps a JSON attribute called __proto__ as a column', async () => {
    await expect(
      readHeadings({
        content: '{"nodes":[{"attributes":{"__proto__":"x"}}]}',
        kind: 'json',
      }),
    ).resolves.toEqual(['__proto__']);
  });

  it('gives no columns for a JSON network without nodes', async () => {
    await expect(
      readHeadings({ content: '{"edges":[]}', kind: 'json' }),
    ).resolves.toEqual([]);
  });

  it.each([
    ['not JSON', '{nodes'],
    ['not a network', '[]'],
    ['nodes that are not a list', '{"nodes":{}}'],
    ['a node that is not an object', '{"nodes":[1]}'],
    ['attributes that are not an object', '{"nodes":[{"attributes":[]}]}'],
  ])('rejects a JSON file with %s', async (_, content) => {
    const read = readDataFileColumns({ content, kind: 'json' });
    await expect(read).rejects.toBeInstanceOf(DataFileColumnsError);
    await expect(read).rejects.toMatchObject({ kind: 'json' });
  });

  it('gives each CSV column the type inferred from its values', async () => {
    await expect(
      readDataFileColumns({
        content: [
          'name,age,born,started,empty',
          'Ann,30,1990-04-02,2020-01,',
          'Bo,,1985-12-31,2021-11,',
          ',4.5,,,',
        ].join('\n'),
        kind: 'csv',
      }),
    ).resolves.toEqual([
      {
        heading: 'name',
        inferredType: TEXT,
        sampleValues: ['Ann', 'Bo'],
        storableTypes: [],
        optionValues: ['Ann', 'Bo'],
      },
      {
        heading: 'age',
        inferredType: NUMBER,
        sampleValues: ['30', '4.5'],
        storableTypes: NUMBERS,
        // A CSV cell is read as JSON for an option, as the interview reads it.
        optionValues: [30, 4.5],
      },
      {
        heading: 'born',
        inferredType: { type: 'datetime', resolution: 'full' },
        sampleValues: ['1990-04-02', '1985-12-31'],
        storableTypes: DATES,
        optionValues: ['1990-04-02', '1985-12-31'],
      },
      {
        heading: 'started',
        inferredType: { type: 'datetime', resolution: 'month' },
        sampleValues: ['2020-01', '2021-11'],
        storableTypes: DATES,
        optionValues: ['2020-01', '2021-11'],
      },
      {
        heading: 'empty',
        inferredType: TEXT,
        sampleValues: [],
        storableTypes: ANYTHING,
        optionValues: [],
      },
    ]);
  });

  it('gives each JSON column the type inferred from the values that the nodes have for it', async () => {
    const network = {
      nodes: [
        { attributes: { name: 'Ann', age: 30, code: '42' } },
        { attributes: { age: 31.5, code: '7', born: '1990-04-02' } },
        { attributes: { name: 'Bo', born: '1991-05-03' } },
      ],
    };

    await expect(
      readDataFileColumns({ content: JSON.stringify(network), kind: 'json' }),
    ).resolves.toEqual([
      {
        heading: 'name',
        inferredType: TEXT,
        sampleValues: ['Ann', 'Bo'],
        storableTypes: [],
        optionValues: ['Ann', 'Bo'],
      },
      {
        heading: 'age',
        inferredType: NUMBER,
        sampleValues: ['30', '31.5'],
        storableTypes: NUMBERS,
        optionValues: [30, 31.5],
      },
      // A JSON string is text even when it is spelled as a number.
      {
        heading: 'code',
        inferredType: TEXT,
        sampleValues: ['42', '7'],
        storableTypes: [],
        optionValues: ['42', '7'],
      },
      {
        heading: 'born',
        inferredType: { type: 'datetime', resolution: 'full' },
        sampleValues: ['1990-04-02', '1991-05-03'],
        storableTypes: DATES,
        optionValues: ['1990-04-02', '1991-05-03'],
      },
    ]);
  });

  it('gives the first three values of each column that are not empty, as text', async () => {
    const network = {
      nodes: [
        { attributes: { pets: ['cat', 'dog'], age: 3 } },
        { attributes: { pets: [], age: null } },
        { attributes: { pets: ['fish'], age: 5 } },
        { attributes: { pets: ['bird'], age: 7 } },
        { attributes: { pets: ['newt'], age: 9 } },
      ],
    };
    const columns = await readDataFileColumns({
      content: JSON.stringify(network),
      kind: 'json',
    });
    expect(columns.map(({ sampleValues }) => sampleValues)).toEqual([
      ['["cat","dog"]', '[]', '["fish"]'],
      ['3', '5', '7'],
    ]);
  });

  it('rejects a CSV file that cannot be read', async () => {
    const read = readDataFileColumns({ content: 'a,"b\n1,2', kind: 'csv' });
    await expect(read).rejects.toBeInstanceOf(DataFileColumnsError);
    await expect(read).rejects.toMatchObject({ kind: 'csv' });
  });

  // Schema 8 read a list as a list and any other value on its own, which
  // the 8→9 migration reads to keep the meaning of a side panel's rules.
  it.each([
    [
      'a CSV file',
      'csv' as const,
      'single,list\nfriend,"[""friend""]"\nfamily,family\n',
    ],
    [
      'a JSON network',
      'json' as const,
      JSON.stringify({
        nodes: [
          { attributes: { single: 'friend', list: ['friend'] } },
          { attributes: { single: 'family', list: 'family' } },
        ],
      }),
    ],
  ])('says which columns of %s contain lists', async (_kind, kind, content) => {
    const columns = await readDataFileColumns({ content, kind });
    expect(
      columns.map(({ heading, containsLists }) => [heading, containsLists]),
    ).toEqual([
      ['single', undefined],
      ['list', true],
    ]);
  });
});

describe('dataFileAssetIds', () => {
  it('lists the data file of each roster stage and of each side panel that does not show the interview network, once each', () => {
    expect(
      dataFileAssetIds({
        stages: [
          { type: 'NameGeneratorRoster', dataSource: 'roster' },
          {
            type: 'NameGenerator',
            panels: [
              { dataSource: 'existing' },
              { dataSource: 'panelFile' },
              { dataSource: 'roster' },
            ],
          },
          { type: 'Sociogram', dataSource: 'ignored' },
        ],
      }),
    ).toEqual(['roster', 'panelFile']);
  });

  // The 5→6 migration turns both into a Name Generator Roster stage that
  // reads the same file, and removes their side panels.
  it('lists the data file of the two roster stages of schemas 1 to 5, without their side panels', () => {
    expect(
      dataFileAssetIds({
        stages: [
          {
            type: 'NameGeneratorList',
            dataSource: 'small',
            panels: [{ dataSource: 'removed' }],
          },
          { type: 'NameGeneratorAutoComplete', dataSource: 'large' },
        ],
      }),
    ).toEqual(['small', 'large']);
  });
});

describe('collectDataFileColumns', () => {
  const protocol = {
    assetManifest: {
      roster: { type: 'network', name: 'People list', source: 'abc.csv' },
      panelFile: { type: 'network', name: 'services.json', source: 'def.json' },
      missing: { type: 'network', name: 'gone.csv', source: 'gone.csv' },
      broken: { type: 'network', name: 'broken.json', source: 'broken.json' },
      unused: { type: 'network', name: 'unused.csv', source: 'unused.csv' },
    },
    stages: [
      { type: 'NameGeneratorRoster', dataSource: 'roster' },
      {
        type: 'NameGenerator',
        panels: [
          { dataSource: 'existing' },
          { dataSource: 'panelFile' },
          { dataSource: 'missing' },
        ],
      },
      { type: 'NameGeneratorQuickAdd', panels: [{ dataSource: 'broken' }] },
    ],
  };

  it('reads the data file of every roster stage and data-file panel, from a Blob or a string', async () => {
    const columns = await collectDataFileColumns(protocol, [
      {
        id: 'roster',
        name: 'People list',
        data: new Blob(['name,age\nAnn,30\n'], { type: 'text/csv' }),
      },
      {
        id: 'panelFile',
        name: 'services.json',
        data: '{"nodes":[{"attributes":{"service":"Clinic"}}]}',
      },
      { id: 'broken', name: 'broken.json', data: '{nodes' },
      { id: 'unused', name: 'unused.csv', data: 'unused\n' },
    ]);

    // The missing file and the unreadable one say why they give no columns,
    // and a file that no stage creates nodes from is not read.
    expect(columns).toEqual({
      missing: { failure: 'missing' },
      broken: { failure: 'unreadable' },
      roster: [
        {
          heading: 'name',
          inferredType: TEXT,
          sampleValues: ['Ann'],
          storableTypes: [],
          optionValues: ['Ann'],
        },
        {
          heading: 'age',
          inferredType: NUMBER,
          sampleValues: ['30'],
          storableTypes: NUMBERS,
          optionValues: [30],
        },
      ],
      panelFile: [
        {
          heading: 'service',
          inferredType: TEXT,
          sampleValues: ['Clinic'],
          storableTypes: [],
          optionValues: ['Clinic'],
        },
      ],
    });
  });

  it('reports a missing file whose manifest name another file shares as missing', async () => {
    const columns = await collectDataFileColumns(
      {
        assetManifest: {
          a: { type: 'network', name: 'Roster', source: 'a.csv' },
          b: { type: 'network', name: 'Roster', source: 'b.json' },
        },
        stages: [
          { type: 'NameGeneratorRoster', dataSource: 'a' },
          { type: 'NameGeneratorRoster', dataSource: 'b' },
        ],
      },
      [
        {
          id: 'b',
          name: 'Roster',
          data: '{"nodes":[{"attributes":{"fromB":1}}]}',
        },
      ],
    );

    expect(columns).toEqual({
      a: { failure: 'missing' },
      b: [
        {
          heading: 'fromB',
          inferredType: NUMBER,
          sampleValues: ['1'],
          storableTypes: NUMBERS,
          optionValues: [1],
        },
      ],
    });
  });

  it('reads a document with no manifest by the asset name', async () => {
    const columns = await collectDataFileColumns(
      { stages: [{ type: 'NameGeneratorRoster', dataSource: 'roster' }] },
      [{ id: 'roster', name: 'people.csv', data: 'name\nAnn\n' }],
    );

    expect(columns).toEqual({
      roster: [
        {
          heading: 'name',
          inferredType: TEXT,
          sampleValues: ['Ann'],
          storableTypes: [],
          optionValues: ['Ann'],
        },
      ],
    });
  });
});

describe('inferColumnType', () => {
  it.each([
    ['whole numbers', ['1', '42', '-7']],
    ['decimals and exponents', ['-3.5', '.5', '2.', '1e3', '+4E-2']],
    ['numbers with surrounding spaces', [' 12 ', '3']],
  ])('gives number for CSV text that is all %s', (_, values) => {
    expect(inferColumnType(values, 'csv')).toEqual(NUMBER);
  });

  it.each([
    ['letters after digits', ['12abc']],
    ['hexadecimal', ['0x10']],
    ['Infinity', ['Infinity']],
    ['a number too large to be finite', ['1e999']],
    ['a mixture of numbers and words', ['12', 'twelve']],
  ])('gives text for CSV text with %s', (_, values) => {
    expect(inferColumnType(values, 'csv')).toEqual(TEXT);
  });

  it('gives number for JSON numbers, and text for JSON strings spelled as numbers', () => {
    expect(inferColumnType([1, 2.5, -3], 'json')).toEqual(NUMBER);
    expect(inferColumnType(['42'], 'json')).toEqual(TEXT);
    expect(inferColumnType([1, '2'], 'json')).toEqual(TEXT);
  });

  it('ignores empty values', () => {
    expect(inferColumnType(['', '3', '  ', '4'], 'csv')).toEqual(NUMBER);
    expect(inferColumnType([null, 3, undefined], 'json')).toEqual(NUMBER);
  });

  it('gives text for a column with only empty values, or none', () => {
    expect(inferColumnType(['', ' '], 'csv')).toEqual(TEXT);
    expect(inferColumnType([], 'csv')).toEqual(TEXT);
  });

  it('gives datetime at the resolution of the values for whole dates or months', () => {
    expect(inferColumnType(['2020-01-31', '', '1999-12-01'], 'csv')).toEqual({
      type: 'datetime',
      resolution: 'full',
    });
    expect(inferColumnType(['2020-01', '1999-12'], 'json')).toEqual({
      type: 'datetime',
      resolution: 'month',
    });
  });

  it('gives text for dates at different resolutions, impossible dates, or dates mixed with other values', () => {
    expect(inferColumnType(['2020-01-31', '2020-02'], 'csv')).toEqual(TEXT);
    expect(inferColumnType(['2020-02-31'], 'csv')).toEqual(TEXT);
    expect(inferColumnType(['2020-13'], 'csv')).toEqual(TEXT);
    expect(inferColumnType(['2020-01-31', 'soon'], 'csv')).toEqual(TEXT);
  });

  it('gives number for a column of years, because a year is a number', () => {
    expect(inferColumnType(['1990', '2001'], 'csv')).toEqual(NUMBER);
  });
});

describe('commonColumnType', () => {
  // Columns that each have a value that is not empty, one of each type that
  // `inferColumnType` gives, and one that is text because it mixes types.
  const columns: Record<string, string[]> = {
    numbers: ['42', '', '-3.5'],
    years: ['1990'],
    dates: ['2020-01-31'],
    months: ['2020-02'],
    words: ['unknown'],
    mixed: ['42', '2020-01-31'],
  };
  const pairs = Object.entries(columns).flatMap((first) =>
    Object.entries(columns).map((second) => [first, second] as const),
  );

  it('gives the type that `inferColumnType` gives the values of both columns together', () => {
    expect(pairs).toHaveLength(36);
    for (const [[firstName, first], [secondName, second]] of pairs) {
      expect(
        commonColumnType(
          inferColumnType(first, 'csv'),
          inferColumnType(second, 'csv'),
        ),
        `${firstName} and ${secondName}`,
      ).toEqual(inferColumnType([...first, ...second], 'csv'));
    }
  });

  it('gives text when one column has only empty values', () => {
    expect(
      commonColumnType(
        inferColumnType(['', ' '], 'csv'),
        inferColumnType(['42'], 'csv'),
      ),
    ).toEqual(TEXT);
  });
});

describe('matchColumnsToVariables', () => {
  const variables = {
    'name-id': { name: 'name' },
    'cafe-id': { name: cafe },
    'age-id': { name: 'age' },
    'location-id': { name: 'home' },
  };

  it('matches a column spelled as an attribute id, and a column spelled as an attribute name', () => {
    expect(
      matchColumnsToVariables(['age-id', 'name', 'other'], variables),
    ).toEqual({ 'age-id': 'age-id', 'name': 'name-id' });
  });

  it('compares names in NFC', () => {
    expect(matchColumnsToVariables([cafeDecomposed], variables)).toEqual({
      [cafeDecomposed]: 'cafe-id',
    });
  });

  it('matches nothing else, including parts of an attribute and other cases', () => {
    expect(
      matchColumnsToVariables(
        ['home_x', 'home_y', 'name_yes', 'Name'],
        variables,
      ),
    ).toEqual({});
  });

  it('matches each attribute from one column only, preferring a match by id', () => {
    expect(
      matchColumnsToVariables(
        ['name', 'name-id', cafe, cafeDecomposed],
        variables,
      ),
    ).toEqual({ 'name-id': 'name-id', [cafe]: 'cafe-id' });
  });

  it('treats __proto__ as an ordinary column', () => {
    const matched = matchColumnsToVariables(['__proto__'], {
      p: { name: '__proto__' },
    });

    expect(Object.hasOwn(matched, '__proto__')).toBe(true);
    expect(matched.__proto__).toBe('p');
  });
});

describe('headingNamesVariable', () => {
  it('is true for a heading spelled as the id, or as the name in NFC, and false otherwise', () => {
    expect(headingNamesVariable('age-id', 'age-id', { name: 'age' })).toBe(
      true,
    );
    expect(
      headingNamesVariable(cafeDecomposed, 'cafe-id', { name: cafe }),
    ).toBe(true);
    expect(headingNamesVariable('Age', 'age-id', { name: 'age' })).toBe(false);
    expect(headingNamesVariable('age', 'age-id', undefined)).toBe(false);
  });
});

describe('optionColumnTarget', () => {
  const variables = {
    'cat-id': {
      name: 'Category',
      type: 'categorical',
      options: [{ value: 'friend' }, { value: 'family' }, { value: 1 }],
    },
    'kin-id': {
      name: 'Close_kin',
      type: 'categorical',
      options: [{ value: 'best_friend' }, { value: 'cousin' }],
    },
    'cafe-id': { name: cafe, type: 'categorical', options: [{ value: cafe }] },
    'flag-id': {
      name: 'Flag',
      type: 'categorical',
      options: [{ value: true }, { value: 'up' }],
    },
    'name-id': { name: 'Name', type: 'text' },
  };

  it('reads <name>_<value> and <id>_<value> as that option', () => {
    expect(optionColumnTarget('Category_friend', variables)).toEqual({
      variable: 'cat-id',
      option: 'friend',
    });
    expect(optionColumnTarget('cat-id_family', variables)).toEqual({
      variable: 'cat-id',
      option: 'family',
    });
  });

  it("gives the attribute's own option value, so a number stays a number", () => {
    expect(optionColumnTarget('Category_1', variables)).toEqual({
      variable: 'cat-id',
      option: 1,
    });
  });

  it('tries every underscore, as a name and a value may both contain one', () => {
    expect(optionColumnTarget('Close_kin_best_friend', variables)).toEqual({
      variable: 'kin-id',
      option: 'best_friend',
    });
  });

  it('compares the name and the value in NFC', () => {
    expect(
      optionColumnTarget(`${cafeDecomposed}_${cafeDecomposed}`, variables),
    ).toEqual({ variable: 'cafe-id', option: cafe });
  });

  it('reads nothing for a value that is not an option, another letter case, a Boolean option, an attribute without options, or no underscore', () => {
    for (const heading of [
      'Category_enemy',
      'category_friend',
      'Flag_true',
      'Name_friend',
      'Category',
      'Category_',
      '_friend',
    ]) {
      expect(optionColumnTarget(heading, variables), heading).toBeUndefined();
    }
  });

  it('considers only the attributes that it is given', () => {
    const { 'cat-id': _omitted, ...others } = variables;
    expect(optionColumnTarget('Category_friend', others)).toBeUndefined();
  });
});
