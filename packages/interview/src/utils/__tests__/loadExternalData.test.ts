import { hash } from 'ohash';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isUsableExternalAttributeName } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import loadExternalData, { applyColumnMapping } from '../loadExternalData';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const AGE = testVariableId('age');
const CAFE = testVariableId('cafe');
const DOTTED = testVariableId('dotted');
const NAME = testVariableId('name');
const PROTO = testVariableId('proto');

const NAME_AND_AGE = [
  { column: 'name', variable: NAME },
  { column: 'age', variable: AGE },
];

describe('applyColumnMapping primary-key salt', () => {
  it('gives byte-identical rows distinct primary keys when salted by index', () => {
    const row: Partial<NcNode> = {
      [entityAttributesProperty]: { name: 'Alice', age: '30' },
    };

    const replacer = applyColumnMapping(NAME_AND_AGE, PERSON);

    // Two byte-identical rows at different data-file positions.
    const first = replacer(row, 0);
    const second = replacer(row, 1);

    expect(first[entityPrimaryKeyProperty]).not.toBe(
      second[entityPrimaryKeyProperty],
    );
  });

  it('produces a stable primary key for the same row at the same index', () => {
    const row: Partial<NcNode> = {
      [entityAttributesProperty]: { name: 'Bob', age: '42' },
    };

    const replacer = applyColumnMapping(NAME_AND_AGE, PERSON);

    const a = replacer(row, 3);
    const b = replacer(row, 3);

    expect(a[entityPrimaryKeyProperty]).toBe(b[entityPrimaryKeyProperty]);
  });

  it('prefixes the primary key with the stage subject type', () => {
    const row: Partial<NcNode> = {
      [entityAttributesProperty]: { name: 'Carol', age: '50' },
    };

    const replacer = applyColumnMapping(NAME_AND_AGE, PERSON);

    const node = replacer(row, 0);

    expect(node[entityPrimaryKeyProperty]).toMatch(new RegExp(`^${PERSON}_`));
  });

  it('gives the same row parsed under two subject types different primary keys', () => {
    const row: Partial<NcNode> = {
      [entityAttributesProperty]: { name: 'Dana', age: '29' },
    };

    // Same asset row, same index, parsed for two different node types (e.g.
    // one roster shared by a person stage and a place stage) — this is the
    // invariant the subject-type prefix exists to guarantee.
    const asPerson = applyColumnMapping(NAME_AND_AGE, PERSON)(row, 0);
    const asPlace = applyColumnMapping(NAME_AND_AGE, PLACE)(row, 0);

    expect(asPerson[entityPrimaryKeyProperty]).not.toBe(
      asPlace[entityPrimaryKeyProperty],
    );
  });

  it('gives a row the same primary key whatever the mapping stores', () => {
    const row: Partial<NcNode> = {
      [entityAttributesProperty]: { name: 'Erin', age: '33' },
    };

    // Editing the mapping must not turn a row into a different node.
    const both = applyColumnMapping(NAME_AND_AGE, PERSON)(row, 2);
    const nameOnly = applyColumnMapping(
      [{ column: 'name', variable: NAME }],
      PERSON,
    )(row, 2);
    const none = applyColumnMapping([], PERSON)(row, 2);

    expect(nameOnly[entityPrimaryKeyProperty]).toBe(
      both[entityPrimaryKeyProperty],
    );
    expect(none[entityPrimaryKeyProperty]).toBe(both[entityPrimaryKeyProperty]);
  });
});

describe('loadExternalData CSV-vs-JSON selection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses CSV when the filename has a .csv extension', async () => {
    const csvText = 'name,age\nAlice,30\nBob,42\n';
    const response = new Response(csvText);
    vi.spyOn(response, 'json').mockRejectedValue(
      new Error('should not call json() for CSV'),
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    const { nodes } = await loadExternalData('classmates.csv', 'stub://url');

    expect(nodes).toHaveLength(2);
    expect(nodes[0]?.[entityAttributesProperty]).toEqual({
      name: 'Alice',
      age: '30',
    });
  });

  it('keeps CSV headings as written for the column mapping', async () => {
    const csvText = 'Full Name,profile.name\nAlice,friend\n';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(csvText));

    const { nodes } = await loadExternalData('classmates.csv', 'stub://url');

    expect(nodes[0]?.[entityAttributesProperty]).toEqual({
      'Full Name': 'Alice',
      'profile.name': 'friend',
    });
  });

  it('parses JSON when the filename has a .json extension', async () => {
    const jsonPayload = {
      nodes: [{ [entityAttributesProperty]: { name: 'Carol' } }],
    };
    const response = new Response(JSON.stringify(jsonPayload));
    vi.spyOn(response, 'text').mockRejectedValue(
      new Error('should not call text() for JSON'),
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    const { nodes } = await loadExternalData('classmates.json', 'stub://url');

    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.[entityAttributesProperty]).toEqual({ name: 'Carol' });
  });

  it('rejects an unsuccessful response instead of parsing its body', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('name\nAlice\n', { status: 404 }),
    );

    await expect(
      loadExternalData('classmates.csv', 'stub://url'),
    ).rejects.toThrow('(404)');
  });

  it('preserves valid unknown JSON attributes and omits legacy nullish entries', async () => {
    const jsonPayload = {
      nodes: [
        {
          sourceId: 'legacy-1',
          [entityAttributesProperty]: {
            unknownScalar: 42,
            unknownCategorical: ['friend', 2, true],
            unknownLayout: { x: 10, y: 20 },
            legacyNull: null,
          },
        },
      ],
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(jsonPayload)),
    );

    const { nodes } = await loadExternalData('classmates.json', 'stub://url');
    const [node] = nodes;

    if (!node) {
      throw new Error('Expected one parsed external node.');
    }

    expect(node).toEqual({
      sourceId: 'legacy-1',
      [entityAttributesProperty]: {
        unknownScalar: 42,
        unknownCategorical: ['friend', 2, true],
        unknownLayout: { x: 10, y: 20 },
      },
    });
    expect(
      applyColumnMapping(NAME_AND_AGE, PERSON)(node, 0)[
        entityPrimaryKeyProperty
      ],
    ).toBe(`${PERSON}_${hash({ node, index: 0 })}`);
  });

  it('omits legacy own-undefined JSON attribute entries', async () => {
    const jsonPayload = {
      nodes: [
        {
          [entityAttributesProperty]: {
            name: 'Carol',
            legacyUndefined: undefined,
          },
        },
      ],
    };
    const response = new Response();
    vi.spyOn(response, 'json').mockResolvedValue(jsonPayload);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);

    const { nodes } = await loadExternalData('classmates.json', 'stub://url');

    expect(nodes[0]?.[entityAttributesProperty]).toEqual({ name: 'Carol' });
  });

  it('rejects a JSON node containing an invalid defined attribute value', async () => {
    const jsonPayload = {
      nodes: [
        {
          [entityAttributesProperty]: {
            name: 'Carol',
            profile: { unexpected: 'object' },
          },
        },
      ],
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(jsonPayload)),
    );

    await expect(
      loadExternalData('classmates.json', 'stub://url'),
    ).rejects.toThrow();
  });
});

describe('loadExternalData column and attribute names', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const loadCsv = async (csvText: string) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(csvText));
    const { nodes } = await loadExternalData('roster.csv', 'stub://url');
    return nodes.map((node) => node[entityAttributesProperty]);
  };

  it('keeps a header containing dots as a single flat key', async () => {
    const [attributes] = await loadCsv('a.b,a.c,a\n1,2,3\n');

    expect(attributes).toEqual({ 'a.b': '1', 'a.c': '2', 'a': '3' });
  });

  it('keeps a header containing brackets as written', async () => {
    const [attributes] = await loadCsv('list[0],x[y]\n1,2\n');

    expect(attributes).toEqual({ 'list[0]': '1', 'x[y]': '2' });
  });

  it('keeps headers in any script, with spaces and punctuation, as written', async () => {
    const [attributes] = await loadCsv(
      '"Full name",年龄,"Who? (really)"\nAda,36,yes\n',
    );

    expect(attributes).toEqual({
      'Full name': 'Ada',
      '年龄': '36',
      'Who? (really)': 'yes',
    });
  });

  it('keeps the spelling of a header, without normalising it', async () => {
    const decomposed = 'Café';
    const [attributes] = await loadCsv(`${decomposed}\nespresso\n`);

    expect(Object.keys(attributes ?? {})).toEqual([decomposed]);
  });

  it('keeps a column named __proto__ as an attribute rather than as a prototype', async () => {
    const [attributes] = await loadCsv(
      '__proto__,constructor,name\none,two,Ada\n',
    );

    expect(attributes).toBeDefined();
    expect(Object.getPrototypeOf(attributes)).toBe(Object.prototype);
    expect(Object.hasOwn(attributes ?? {}, '__proto__')).toBe(true);
    expect(
      Object.getOwnPropertyDescriptor(attributes, '__proto__')?.value,
    ).toBe('one');
    expect(attributes?.constructor).toBe('two');
    expect(attributes?.name).toBe('Ada');
  });

  it('names a blank header field<n> and does not read blank lines as rows', async () => {
    const attributes = await loadCsv('a,,c\n1,2,3\n\n4,5,6\n\n');

    expect(attributes).toEqual([
      { a: '1', field2: '2', c: '3' },
      { a: '4', field2: '5', c: '6' },
    ]);
  });

  it('keeps a JSON attribute named __proto__ as an attribute rather than as a prototype', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        `{"nodes":[{"${entityAttributesProperty}":{"__proto__":"one","name":"Ada"}}]}`,
      ),
    );

    const { nodes } = await loadExternalData('roster.json', 'stub://url');
    const attributes = nodes[0]?.[entityAttributesProperty];

    expect(Object.getPrototypeOf(attributes)).toBe(Object.prototype);
    expect(
      Object.getOwnPropertyDescriptor(attributes, '__proto__')?.value,
    ).toBe('one');
    expect(attributes?.name).toBe('Ada');
  });
});

describe('applyColumnMapping columns', () => {
  const map = (
    mapping: { column: string; variable: string }[],
    attributes: Record<string, string>,
  ) =>
    applyColumnMapping(mapping, PERSON)(
      { [entityAttributesProperty]: attributes },
      0,
    )[entityAttributesProperty];

  it('stores each mapped column under its attribute, whatever the heading contains', () => {
    expect(
      map(
        [
          { column: 'Full name', variable: NAME },
          { column: '年龄', variable: AGE },
          { column: 'a.b', variable: DOTTED },
        ],
        { 'Full name': 'Ada', '年龄': '36', 'a.b': 'dotted' },
      ),
    ).toEqual({ [NAME]: 'Ada', [AGE]: '36', [DOTTED]: 'dotted' });
  });

  it('stores no column that the mapping does not name', () => {
    expect(
      map([{ column: 'name', variable: NAME }], {
        name: 'Ada',
        nickname: 'Addie',
        [AGE]: '36',
      }),
    ).toEqual({ [NAME]: 'Ada' });
  });

  it('stores no column at all without a mapping', () => {
    expect(map([], { name: 'Ada', age: '36' })).toEqual({});
  });

  it('stores nothing for a mapped column that a row does not have', () => {
    expect(map(NAME_AND_AGE, { name: 'Ada' })).toEqual({ [NAME]: 'Ada' });
  });

  it('matches a column by its exact spelling only', () => {
    const decomposed = 'Cafe\u0301';

    expect(
      map([{ column: 'Café', variable: CAFE }], { [decomposed]: 'espresso' }),
    ).toEqual({});
  });

  it('reads a column named __proto__ or constructor as a column', () => {
    const attributes = map(
      [
        { column: '__proto__', variable: PROTO },
        { column: 'constructor', variable: NAME },
      ],
      Object.fromEntries([
        ['__proto__', 'one'],
        ['constructor', 'two'],
      ]),
    );

    expect(attributes).toEqual({ [PROTO]: 'one', [NAME]: 'two' });
    expect(Object.getPrototypeOf(attributes)).toBe(Object.prototype);
  });

  it('does not read a column named constructor from the prototype of a row without it', () => {
    expect(map([{ column: 'constructor', variable: NAME }], {})).toEqual({});
  });

  it('refuses two columns mapped to one attribute, naming both', () => {
    expect(() =>
      applyColumnMapping(
        [
          { column: 'Café', variable: CAFE },
          { column: 'cafe', variable: CAFE },
        ],
        PERSON,
      ),
    ).toThrow(
      `The data file columns ${JSON.stringify('Café')} and ${JSON.stringify('cafe')} are both mapped to the attribute ${JSON.stringify(CAFE)}.`,
    );
  });
});

describe('applyColumnMapping columns mapped to options', () => {
  const CATEGORY = 'category-id';
  const variables = {
    [CATEGORY]: {
      name: 'Category',
      type: 'categorical' as const,
      options: [
        {
          id: testId('loadExternalData option friend'),
          label: { en: 'Friend' },
          value: 'friend',
        },
        {
          id: testId('loadExternalData option family'),
          label: { en: 'Family' },
          value: 'family',
        },
      ],
    },
  };
  const optionMapping = [
    { column: 'Category_family', variable: CATEGORY, option: 'family' },
    { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
  ];
  const read = (
    attributes: Record<string, string | boolean>,
    kind: 'csv' | 'json' = 'csv',
    mapping = optionMapping,
  ) =>
    applyColumnMapping(mapping, PERSON, { variables, kind })(
      { [entityAttributesProperty]: attributes },
      0,
    )[entityAttributesProperty];

  it('stores the options whose columns are true, in the order of the options', () => {
    expect(read({ Category_family: 'TRUE', Category_friend: 'true' })).toEqual({
      [CATEGORY]: ['friend', 'family'],
    });
    expect(read({ Category_family: 'false', Category_friend: 'True' })).toEqual(
      { [CATEGORY]: ['friend'] },
    );
  });

  it('stores nothing when no column is true', () => {
    expect(read({ Category_family: 'false', Category_friend: '' })).toEqual({});
  });

  it("reads a JSON network's Booleans", () => {
    expect(
      read({ Category_family: true, Category_friend: 'true' }, 'json'),
    ).toEqual({ [CATEGORY]: ['family'] });
  });

  it('reads no option column as a position', () => {
    expect(
      applyColumnMapping(
        [{ column: 'Spot_x', variable: CATEGORY, option: 'friend' }],
        PERSON,
        {
          variables,
          kind: 'csv',
          layouts: { spot: { name: 'Spot' } },
        },
      )({ [entityAttributesProperty]: { Spot_x: 'true' } }, 0)[
        entityAttributesProperty
      ],
    ).toEqual({ [CATEGORY]: ['friend'] });
  });

  it.each([
    [
      'a column mapped to the attribute and one mapped to its option',
      [
        { column: 'Category', variable: CATEGORY },
        { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
      ],
      `the attribute ${JSON.stringify(CATEGORY)} and its options`,
    ],
    [
      'two columns mapped to one option',
      [
        { column: 'Category_friend', variable: CATEGORY, option: 'friend' },
        { column: 'Friend', variable: CATEGORY, option: 'friend' },
      ],
      `the option ${JSON.stringify('friend')} of the attribute ${JSON.stringify(CATEGORY)}`,
    ],
  ])('refuses %s', (_case, mapping, target) => {
    const [first, second] = mapping;
    expect(() => applyColumnMapping(mapping, PERSON, { variables })).toThrow(
      `The data file columns ${JSON.stringify(first?.column)} and ${JSON.stringify(second?.column)} are both mapped to ${target}.`,
    );
  });
});

// Architect and the protocol builder import a roster only when every heading
// passes isUsableExternalAttributeName. These follow a heading from that check
// to the attribute that the mapping stores it in.
describe('a roster heading, from import to the attribute it fills', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const cafe = `Caf${String.fromCharCode(0xe9)}`;

  const fill = async (
    csvText: string,
    mapping: { column: string; variable: string }[],
  ) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(csvText));
    const { nodes } = await loadExternalData('roster.csv', 'stub://url');
    return nodes.map(
      (node, index) =>
        applyColumnMapping(mapping, PERSON)(node, index)[
          entityAttributesProperty
        ],
    );
  };

  it('fills no attribute from a quoted heading with a space at the end, which import refuses', async () => {
    expect(isUsableExternalAttributeName(`${cafe} `)).toBe(false);

    expect(
      await fill(`"${cafe} "\nespresso\n`, [{ column: cafe, variable: CAFE }]),
    ).toEqual([{}]);
  });

  it('fills the attribute from an unquoted heading with spaces round it, which every reader trims', async () => {
    expect(
      await fill(` ${cafe} \nespresso\n`, [{ column: cafe, variable: CAFE }]),
    ).toEqual([{ [CAFE]: 'espresso' }]);
  });
});
