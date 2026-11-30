import { describe, expect, it } from 'vitest';

import {
  collectDataFileColumns,
  DataFileColumnsError,
  dataFileKindOf,
  matchColumnsToVariables,
  readDataFileColumns,
} from '../dataFileColumns.ts';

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
      readDataFileColumns({
        content: 'surname,,age,name\nSmith,x,30,Ann\n',
        kind: 'csv',
      }),
    ).resolves.toEqual(['surname', 'field2', 'age', 'name']);
  });

  it('gives a repeated CSV heading once, where it first appears', async () => {
    await expect(
      readDataFileColumns({ content: 'name,age,name\nA,1,B\n', kind: 'csv' }),
    ).resolves.toEqual(['name', 'age']);
  });

  it('leaves out a JSON attribute with a blank name', async () => {
    await expect(
      readDataFileColumns({
        content: '{"nodes":[{"attributes":{"":"x","name":"Ann"}}]}',
        kind: 'json',
      }),
    ).resolves.toEqual(['name']);
  });

  it('gives the headings of a CSV file that has no rows', async () => {
    await expect(
      readDataFileColumns({ content: 'name,age\n', kind: 'csv' }),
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
      readDataFileColumns({ content: JSON.stringify(network), kind: 'json' }),
    ).resolves.toEqual(['name', 'age', 'nickname']);
  });

  it('keeps a JSON attribute called __proto__ as a column', async () => {
    await expect(
      readDataFileColumns({
        content: '{"nodes":[{"attributes":{"__proto__":"x"}}]}',
        kind: 'json',
      }),
    ).resolves.toEqual(['__proto__']);
  });

  it('gives no columns for a JSON network without nodes', async () => {
    await expect(
      readDataFileColumns({ content: '{"edges":[]}', kind: 'json' }),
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

  it('rejects a CSV file that cannot be read', async () => {
    const read = readDataFileColumns({ content: 'a,"b\n1,2', kind: 'csv' });
    await expect(read).rejects.toBeInstanceOf(DataFileColumnsError);
    await expect(read).rejects.toMatchObject({ kind: 'csv' });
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

    // The missing file and the unreadable one give no columns, and a file
    // that no stage creates nodes from is not read.
    expect(columns).toEqual({
      roster: ['name', 'age'],
      panelFile: ['service'],
    });
  });

  it('skips a missing file whose manifest name another file shares', async () => {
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

    expect(columns).toEqual({ b: ['fromB'] });
  });

  it('reads a document with no manifest by the asset name', async () => {
    const columns = await collectDataFileColumns(
      { stages: [{ type: 'NameGeneratorRoster', dataSource: 'roster' }] },
      [{ id: 'roster', name: 'people.csv', data: 'name\nAnn\n' }],
    );

    expect(columns).toEqual({ roster: ['name'] });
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
