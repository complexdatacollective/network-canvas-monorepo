import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type EntityDefinition,
  type SortRule,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import createSorter, {
  type LegacyOrProtocolSortRule,
  processProtocolSortRule,
} from '../createSorter';

const PERSON_NODE_TYPE = testTypeId('person_node_type');
const VENUE_NODE_TYPE = testTypeId('venue_node_type');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const DATE = testVariableId('date');
const IS_ALIVE = testVariableId('isAlive');
const CATEGORY = testVariableId('category');
const ORDER = testVariableId('order');
const SCALE = testVariableId('scale');
const LAYOUT = testVariableId('layout');
const NAME_VARIABLE = testVariableId('name_variable');
const VENUE_VISIT_FREQ = testVariableId('venueVisitFreqVariable');
const LAYOUT_VARIABLE = testVariableId('layout_variable');
const LAYOUT_VARIABLE_MANUAL = testVariableId('layout_variable_manual');
const VENUE_LAYOUT_VARIABLE = testVariableId('venue_layout_variable');
const VENUE_LAYOUT_VARIABLE_MANUAL = testVariableId(
  'venue_layout_variable_manual',
);

it('it does not change order when rules are empty', () => {
  const mockItems = [
    {
      type: 'human',
      name: 'abigail',
    },
    {
      type: 'human',
      name: 'benjamin',
    },
    {
      type: 'human',
      name: 'carolyn',
    },
  ];

  const sorter = createSorter();
  expect(sorter(mockItems)).toMatchObject(mockItems);

  const sorter2 = createSorter([]);
  expect(sorter2(mockItems)).toMatchObject(mockItems);
});

it('it does not add any properties to items', () => {
  const mockItems = [
    {
      foo: 'bar',
    },
  ];

  const sorter = createSorter();
  expect(sorter(mockItems)[0]).toEqual(mockItems[0]);
});

describe('Types', () => {
  it('orders numerical values numerically', () => {
    const mockItems = [
      {
        age: 20,
      },
      {
        age: 30,
      },
      {
        // age: 10, - missing
      },
      {
        age: 10,
      },
    ];

    let sorter: ReturnType<typeof createSorter>;

    sorter = createSorter([
      {
        property: 'age',
        type: 'number',
        direction: 'asc',
      },
    ]);
    const result = sorter(mockItems);
    const resultAges = result.map((item) => item.age);

    expect(resultAges).toEqual([10, 20, 30, undefined]);

    sorter = createSorter([
      {
        property: 'age',
        type: 'number',
        direction: 'desc',
      },
    ]);
    const result2 = sorter(mockItems);
    const resultAges2 = result2.map((item) => item.age);

    expect(resultAges2).toEqual([30, 20, 10, undefined]);
  });

  it('orders date values', () => {
    const mockItems = [
      {
        type: 'human',
        birthdate: '1990-01-01',
      },
      {
        type: 'human',
        birthdate: '1980-01-01',
      },
      {
        type: 'human',
        birthdate: '1970-01-01',
      },
    ];

    let sorter: ReturnType<typeof createSorter>;

    sorter = createSorter([
      {
        property: 'birthdate',
        type: 'date',
        direction: 'asc',
      },
    ]);
    const result = sorter(mockItems);
    const resultBirthdates = result.map((item) => item.birthdate);

    expect(resultBirthdates).toEqual([
      '1970-01-01',
      '1980-01-01',
      '1990-01-01',
    ]);

    sorter = createSorter([
      {
        property: 'birthdate',
        type: 'date',
        direction: 'desc',
      },
    ]);

    const result2 = sorter(mockItems);
    const result2Birthdates = result2.map((item) => item.birthdate);
    expect(result2Birthdates).toEqual([
      '1990-01-01',
      '1980-01-01',
      '1970-01-01',
    ]);
  });

  it('puts missing and non-date values after the dates', () => {
    const mockItems = [
      { id: 'missing' },
      { id: 'text', birthdate: 'not a date' },
      { id: 'late', birthdate: '1990-01-01' },
      { id: 'early', birthdate: '1970-01-01' },
    ];

    const ascending = createSorter([
      { property: 'birthdate', type: 'date', direction: 'asc' },
    ])(mockItems);
    expect(ascending.slice(0, 2).map((item) => item.id)).toEqual([
      'early',
      'late',
    ]);

    const descending = createSorter([
      { property: 'birthdate', type: 'date', direction: 'desc' },
    ])(mockItems);
    expect(descending.slice(0, 2).map((item) => item.id)).toEqual([
      'late',
      'early',
    ]);
  });

  it('orders boolean values', () => {
    const mockItems = [
      {
        type: 'human',
        isAlive: true,
        name: 'abigail',
      },
      {
        type: 'human',
        isAlive: false,
        name: 'benjamin',
      },
      {
        type: 'human',
        isAlive: true,
        name: 'carolyn',
      },
    ];

    const sorter = createSorter([
      {
        property: 'isAlive',
        type: 'boolean',
        direction: 'asc',
      },
    ]);
    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual(['benjamin', 'abigail', 'carolyn']);

    const sorter2 = createSorter([
      {
        property: 'isAlive',
        type: 'boolean',
        direction: 'desc',
      },
    ]);
    const result2 = sorter2(mockItems);
    const resultNames2 = result2.map((item) => item.name);

    expect(resultNames2).toEqual(['abigail', 'carolyn', 'benjamin']);
  });

  describe('Hierarchy rules', () => {
    it('sorts numerical hierarchy', () => {
      const mockItems = [
        {
          ordinal: 1,
          name: 'abigail',
        },
        {
          ordinal: 2,
          name: 'benjamin',
        },
        {
          ordinal: 3,
          name: 'carolyn',
        },
        {
          ordinal: 4,
          name: 'daniel',
        },
        {
          ordinal: -1,
          name: 'eugine',
        },
      ];

      const sorter = createSorter([
        {
          property: 'ordinal',
          type: 'hierarchy',
          hierarchy: [4, 3, 2, 1, -1],
        },
      ]);

      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual([
        'daniel',
        'carolyn',
        'benjamin',
        'abigail',
        'eugine',
      ]);
    });

    it('multiple hierarchies', () => {
      const mockItems = [
        {
          type: 'human',
          name: 'abigail',
          ordinal: 1,
        },
        {
          type: 'animal',
          name: 'aardvark',
        },
        {
          type: 'human',
          name: 'benjamin',
          ordinal: 2,
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'plant',
          name: 'eucalyptus',
        },
        {
          type: 'animal',
          name: 'zebra',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
          hierarchy: ['human', 'animal'],
        },
        {
          property: 'ordinal',
          type: 'hierarchy',
          hierarchy: [2, 1],
        },
        {
          property: 'name',
          type: 'string',
          direction: 'asc',
        },
      ]);

      const result = sorter(mockItems).map((item) => item.name);

      expect(result).toEqual([
        'benjamin',
        'abigail',
        'aardvark',
        'cow',
        'zebra',
        'eucalyptus',
      ]);
    });

    it('handles missing hierarchy', () => {
      const mockItems = [
        {
          type: 'animal',
          name: 'zebra',
        },
        {
          type: 'human',
          name: 'abigail',
        },
        {
          type: 'human',
          name: 'benjamin',
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'plant',
          name: 'eucalyptus',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
        },
      ]);
      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual([
        'zebra',
        'abigail',
        'benjamin',
        'cow',
        'eucalyptus',
      ]);
    });

    it('sorts hierarchies ascending or descending', () => {
      const mockItems = [
        {
          type: 'animal',
          name: 'zebra',
        },
        {
          type: 'human',
          name: 'abigail',
        },
        {
          type: 'human',
          name: 'benjamin',
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'plant',
          name: 'eucalyptus',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
          hierarchy: ['human', 'animal'],
        },
      ]);
      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual([
        'abigail',
        'benjamin',
        'zebra',
        'cow',
        'eucalyptus',
      ]);

      const sorter2 = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
          direction: 'asc',
          hierarchy: ['human', 'animal'],
        },
      ]);
      const result2 = sorter2(mockItems).map((item) => item.name);
      expect(result2).toEqual([
        'zebra',
        'cow',
        'abigail',
        'benjamin',
        'eucalyptus',
      ]);
    });
  });
});

describe('Categorical sorting', () => {
  it('sorts items based on categorical values', () => {
    const mockItems = [
      {
        category: ['cow'],
        name: 'alice',
      },
      {
        category: ['duck'],
        name: 'bob',
      },
      {
        category: ['lizard'],
        name: 'charlie',
      },
      {
        category: ['cow'],
        name: 'david',
      },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        hierarchy: ['duck', 'lizard', 'cow'],
      },
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['alice', 'david', 'charlie', 'bob']);
  });

  it('handles items with multiple categories', () => {
    const mockItems = [
      {
        category: ['duck', 'lizard'],
        name: 'alice',
      },
      {
        category: ['cow', 'duck'],
        name: 'bob',
      },
      {
        category: ['cow'],
        name: 'charlie',
      },
      {
        category: ['lizard'],
        name: 'david',
      },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        hierarchy: ['cow', 'duck', 'lizard'],
      },
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['david', 'alice', 'bob', 'charlie']);
  });

  it('handles missing categories', () => {
    const mockItems = [
      {
        name: 'alice',
      },
      {
        category: ['duck'],
        name: 'bob',
      },
      {
        category: ['lizard'],
        name: 'charlie',
      },
      {
        name: 'david',
      },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        hierarchy: ['lizard', 'duck', 'cow'],
      },
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['bob', 'charlie', 'alice', 'david']);
  });

  it('compares the full selection set, not only the first option', () => {
    // A and B share their first option ('a') but differ on the second.
    // Comparing only element [0] would treat them as equal; comparing the
    // full set must order A (whose best other option ranks higher) ahead.
    const mockItems = [
      {
        category: ['a', 'duck'],
        name: 'shared-first-low',
      },
      {
        category: ['a', 'cow'],
        name: 'shared-first-high',
      },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        direction: 'asc',
        hierarchy: ['cow', 'duck', 'a'],
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['shared-first-high', 'shared-first-low']);
  });

  it('sorts single-selection categorical values', () => {
    // Categorical attributes are stored as arrays; a single selection is a
    // one-element array (e.g. CategoricalBin membership).
    const mockItems = [
      { category: ['cow'], name: 'alice' },
      { category: ['duck'], name: 'bob' },
      { category: ['lizard'], name: 'charlie' },
      { category: ['cow'], name: 'david' },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        direction: 'asc',
        hierarchy: ['duck', 'lizard', 'cow'],
      },
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['bob', 'charlie', 'alice', 'david']);
  });

  it('sorts categorical option value 0 by its hierarchy index, not to the bottom', () => {
    const mockItems = [
      { category: [0], name: 'zeroValue' },
      { category: [1], name: 'oneValue' },
      { category: [2], name: 'twoValue' },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        direction: 'asc',
        hierarchy: [2, 1, 0],
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['twoValue', 'oneValue', 'zeroValue']);
  });

  it('sorts categorical option value false by its hierarchy index', () => {
    const mockItems = [
      { category: [false], name: 'falseValue' },
      { category: [true], name: 'trueValue' },
    ];

    const sorter = createSorter([
      {
        property: 'category',
        type: 'categorical',
        direction: 'asc',
        hierarchy: [false, true],
      },
    ]);

    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['falseValue', 'trueValue']);
  });
});

describe('Hierarchy sorting with falsy values', () => {
  it('sorts ordinal value 0 by its hierarchy index, not to the bottom', () => {
    const mockItems = [
      { ordinal: 0, name: 'zeroValue' },
      { ordinal: 1, name: 'oneValue' },
      { ordinal: 2, name: 'twoValue' },
    ];

    const sorter = createSorter([
      {
        property: 'ordinal',
        type: 'hierarchy',
        direction: 'desc',
        hierarchy: [2, 0, 1],
      },
    ]);

    // value 0 sits in the middle of the hierarchy. The old `!firstValue` guard
    // forced it to the end as "missing"; with an explicit null check it must
    // land in its hierarchy position.
    const result = sorter(mockItems).map((item) => item.name);
    expect(result).toEqual(['twoValue', 'zeroValue', 'oneValue']);
  });
});

describe('Order direction', () => {
  it('orders ascending with "asc"', () => {
    const mockItems = [
      {
        name: 'abigail',
      },
      {
        name: 'benjamin',
      },
      {
        name: 'carolyn',
      },
    ];

    const sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual(['abigail', 'benjamin', 'carolyn']);
  });

  it('orders descending with "desc"', () => {
    const mockItems = [
      {
        name: 'abigail',
      },
      {
        name: 'benjamin',
      },
      {
        name: 'carolyn',
      },
    ];

    const sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'desc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual(['carolyn', 'benjamin', 'abigail']);
  });

  it('can order multiple properties and directions', () => {
    const mockItems = [
      {
        age: 20,
        name: 'benjamin',
      },
      {
        age: 20,
        name: 'carolyn',
      },
      {
        age: 20,
        name: 'abigail',
      },
      {
        age: 20,
        name: 'richard',
      },
      {
        age: 6,
        name: 'eugine',
      },
      {
        age: 4,
        name: 'timmy',
      },
    ];

    const sorter = createSorter([
      {
        property: 'age',
        type: 'number',
        direction: 'asc',
      },
      {
        property: 'name',
        type: 'string',
        direction: 'desc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual([
      'timmy',
      'eugine',
      'richard',
      'carolyn',
      'benjamin',
      'abigail',
    ]);
  });
});

describe('Missing attributes', () => {
  it('ignores missing property', () => {
    const mockItems = [
      {
        type: 'human',
        name: 'abigail',
      },
      {
        type: 'human',
        name: 'benjamin',
      },
    ];

    const sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'desc',
      },
      {
        property: 'missingAttribute',
        type: 'number',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual(['benjamin', 'abigail']);
  });

  it('handles missing property on some items', () => {
    let sorter: ReturnType<typeof createSorter>;

    const mockItems = [
      {
        type: 'human',
        name: 'abigail',
      },
      {
        type: 'human',
      },
      {
        type: 'human',
        name: 'benjamin',
      },
    ];

    sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const resultNamesAsc = sorter(mockItems).map((item) => item.name);
    expect(resultNamesAsc).toEqual(['abigail', 'benjamin', undefined]);

    sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'desc',
      },
    ]);

    const resultNamesDesc = sorter(mockItems).map((item) => item.name);
    expect(resultNamesDesc).toEqual(['benjamin', 'abigail', undefined]);
  });

  it('handles undefined and null property values', () => {
    let sorter: ReturnType<typeof createSorter>;
    const mockItems = [
      {
        id: 3,
        name: null,
      },
      {
        id: 4,
        name: undefined,
      },
      {
        id: 5,
      },
      {
        id: 1,
        name: 'abigail',
      },
      {
        id: 2,
        name: 'benjamin',
      },
    ];

    sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const resultIDsAsc = sorter(mockItems).map((item) => item.id);
    expect(resultIDsAsc).toEqual([1, 2, 3, 4, 5]);

    sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'desc',
      },
    ]);

    const resultIDsDesc = sorter(mockItems).map((item) => item.id);
    expect(resultIDsDesc).toEqual([2, 1, 3, 4, 5]);
  });

  it('handles nested missing properties', () => {
    const mockItems = [
      {
        id: 1,
      },
      {
        id: 2,
        address: {
          country: undefined,
        },
      },
      {
        id: 3,
        address: {
          country: null,
        },
      },
      {
        id: 4,
        address: {
          country: 'zimbabwe',
        },
      },
      {
        id: 5,
        address: {
          country: 'albania',
        },
      },
    ];

    const sorter = createSorter([
      {
        property: ['address', 'country'],
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultIDs = result.map((item) => item.id);

    expect(resultIDs).toEqual([5, 4, 1, 2, 3]);
  });
});

describe('Attribute path', () => {
  it('can sort by nested attributes', () => {
    const mockItems = [
      {
        type: 'human',
        name: {
          first: 'benjamin',
        },
      },
      {
        type: 'human',
        name: {
          first: 'abigail',
        },
      },
      {
        type: 'human',
        name: {
          first: 'carolyn',
        },
      },
    ];

    type MockItem = (typeof mockItems)[number];

    const sorter = createSorter<MockItem>([
      {
        property: ['name', 'first'],
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name.first);

    const sorter2 = createSorter<MockItem>([
      {
        property: ['name', 'first'],
        type: 'string',
        direction: 'desc',
      },
    ]);

    const result2 = sorter2(mockItems);
    const resultNames2 = result2.map((item) => item.name.first);

    expect(resultNames).toEqual(['abigail', 'benjamin', 'carolyn']);
    expect(resultNames2).toEqual(['carolyn', 'benjamin', 'abigail']);
  });

  it('can sort very deeply nested attributes', () => {
    const mockItems = [
      {
        type: 'human',
        name: {
          first: 'benjamin',
          middle: {
            initial: 'b',
          },
        },
      },
      {
        type: 'human',
        name: {
          first: 'abigail',
          middle: {
            initial: 'a',
          },
        },
      },
      {
        type: 'human',
        name: {
          first: 'carolyn',
          middle: {
            initial: 'c',
          },
        },
      },
    ];

    type MockItem = (typeof mockItems)[number];

    const sorter = createSorter<MockItem>([
      {
        type: 'string',
        property: ['name', 'middle', 'initial'],
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name.first);

    const sorter2 = createSorter<MockItem>([
      {
        type: 'string',
        property: ['name', 'middle', 'initial'],
        direction: 'desc',
      },
    ]);

    const result2 = sorter2(mockItems);
    const resultNames2 = result2.map((item) => item.name.first);

    expect(resultNames).toEqual(['abigail', 'benjamin', 'carolyn']);
    expect(resultNames2).toEqual(['carolyn', 'benjamin', 'abigail']);
  });
});

describe('Special cases', () => {
  it('handles strings with extended latin characters', () => {
    const mockItems = [
      { name: 'a' },
      { name: 'A' },
      { name: 'ä' },
      { name: 'á' },
      { name: 'â' },
    ];
    const sorter = createSorter([
      {
        property: 'name',
        direction: 'asc',
        type: 'string',
      },
    ]);

    const sorted = sorter(mockItems).map((item) => item.name);

    expect(sorted).toEqual(['a', 'A', 'á', 'â', 'ä']);
  });

  describe('Node type rules', () => {
    it('combines node type rules with other rules', () => {
      const mockItems = [
        {
          type: 'plant',
          name: 'eucalyptus',
        },
        {
          type: 'human',
          name: 'abigail',
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'human',
          name: 'benjamin',
        },
        {
          type: 'animal',
          name: 'zebra',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
          hierarchy: ['human', 'animal', 'plant'],
        },
        {
          property: 'name',
          type: 'string',
          direction: 'asc',
        },
      ]);
      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual([
        'abigail',
        'benjamin',
        'cow',
        'zebra',
        'eucalyptus',
      ]);
    });
    it('handles node type sort rules', () => {
      const mockItems = [
        {
          type: 'human',
          name: 'abigail',
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'human',
          name: 'benjamin',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          type: 'hierarchy',
          hierarchy: ['human', 'animal'],
        },
      ]);

      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual(['abigail', 'benjamin', 'cow']);
    });

    it('puts missing node types at the end of the list', () => {
      const mockItems = [
        {
          type: 'human',
          name: 'abigail',
        },
        {
          type: 'animal',
          name: 'cow',
        },
        {
          type: 'plant',
          name: 'flower',
        },
        {
          type: 'human',
          name: 'benjamin',
        },
        {
          type: 'animal',
          name: 'zebra',
        },
      ];

      const sorter = createSorter([
        {
          property: 'type',
          direction: 'desc',
          type: 'hierarchy',
          hierarchy: ['human', 'animal'],
        },
      ]);
      const result = sorter(mockItems).map((item) => item.name);
      expect(result).toEqual(['abigail', 'benjamin', 'cow', 'zebra', 'flower']);
    });
  });

  it('handles values of conflicting types', () => {
    const mockItems = [
      {
        type: 'human',
        name: 'abigail',
      },
      {
        type: 'human',
        name: 'benjamin',
      },
      {
        type: 'robot',
        name: 1,
      },
      {
        type: 'robot',
        name: 2,
      },
    ];

    const sorter = createSorter([
      {
        property: 'name',
        type: 'string',
        direction: 'asc',
      },
    ]);

    const result = sorter(mockItems);
    const resultNames = result.map((item) => item.name);

    expect(resultNames).toEqual(['abigail', 'benjamin', 1, 2]);
  });
});

describe('Missing values', () => {
  const sortedIds = (
    rules: Parameters<typeof createSorter>[0],
    items: Record<string, unknown>[],
  ) => createSorter(rules)(items).map((item) => item.id);

  // What one item has for each type, beside two items that have nothing.
  const answered: {
    type: NonNullable<Parameters<typeof createSorter>[0]>[number]['type'];
    value: unknown;
    hierarchy?: string[];
  }[] = [
    { type: 'string', value: 'text' },
    { type: 'number', value: 0 },
    { type: 'date', value: '2020-01-01' },
    { type: 'hierarchy', value: 'low', hierarchy: ['low', 'high'] },
    { type: 'categorical', value: ['low'], hierarchy: ['low', 'high'] },
    { type: 'order', value: 'low', hierarchy: ['low', 'high'] },
  ];

  describe.each(answered)('in a $type rule', ({ type, value, hierarchy }) => {
    it.each(['asc', 'desc'] as const)(
      'come last and leave the order to the next rule (%s)',
      (direction) => {
        const items = [
          { id: 'missing-3', next: 3 },
          { id: 'null-1', value: null, next: 1 },
          { id: 'answered', value, next: 4 },
          { id: 'missing-2', next: 2 },
        ];
        const rules = [
          { property: 'value', type, direction, hierarchy },
          {
            property: 'next',
            type: 'number' as const,
            direction: 'asc' as const,
          },
        ];
        expect(sortedIds(rules, items)).toEqual([
          'answered',
          'null-1',
          'missing-2',
          'missing-3',
        ]);
      },
    );
  });

  it('leave two values that a hierarchy does not list to the next rule', () => {
    const items = [
      { id: 'missing', next: 0 },
      { id: 'unlisted-2', value: 'gone', next: 2 },
      { id: 'unlisted-1', value: 'removed', next: 1 },
      { id: 'listed', value: 'low', next: 3 },
    ];
    expect(
      sortedIds(
        [
          { property: 'value', type: 'hierarchy', hierarchy: ['low'] },
          { property: 'next', type: 'number' },
        ],
        items,
      ),
    ).toEqual(['listed', 'unlisted-1', 'unlisted-2', 'missing']);
  });

  it('leave a Boolean that was never answered where it is: with false, or with true in descending order', () => {
    const items = [
      { id: 'yes', value: true },
      { id: 'unanswered' },
      { id: 'no', value: false },
    ];
    expect(sortedIds([{ property: 'value', type: 'boolean' }], items)).toEqual([
      'unanswered',
      'no',
      'yes',
    ]);
    expect(
      sortedIds(
        [{ property: 'value', type: 'boolean', direction: 'desc' }],
        items,
      ),
    ).toEqual(['yes', 'unanswered', 'no']);
  });

  it('leave a Boolean stored as null where it is: last, or first in descending order', () => {
    const items = [
      { id: 'null-2', value: null, next: 2 },
      { id: 'yes', value: true, next: 3 },
      { id: 'null-1', value: null, next: 1 },
      { id: 'no', value: false, next: 4 },
    ];
    const rules = (direction: 'asc' | 'desc') => [
      { property: 'value', type: 'boolean' as const, direction },
      { property: 'next', type: 'number' as const },
    ];
    expect(sortedIds(rules('asc'), items)).toEqual([
      'no',
      'yes',
      'null-1',
      'null-2',
    ]);
    expect(sortedIds(rules('desc'), items)).toEqual([
      'null-1',
      'null-2',
      'yes',
      'no',
    ]);
  });
});

describe('processProtocolSortRule', () => {
  it('ignores rules that already have a type', () => {
    const rule = {
      id: testId('sort-name'),
      property: asEntityAttributeReference(NAME),
      type: 'string',
      direction: 'asc',
    } as SortRule;
    expect(processProtocolSortRule({})(rule)).toEqual(rule);
  });

  it('ignores rules where the property is not in the codebook', () => {
    const rule = {
      property: NAME,
      direction: 'asc',
    } as SortRule;
    expect(processProtocolSortRule({})(rule)).toEqual({
      ...rule,
      type: 'string',
    });
  });

  it('is idempotent: re-processing an already-processed rule does not clobber its type', () => {
    const codebookVariables: EntityDefinition['variables'] = {
      [AGE]: { type: 'number', name: 'age' },
    };
    const process = processProtocolSortRule(codebookVariables);

    const rule = {
      property: AGE,
      direction: 'asc',
    } as SortRule;

    const once = process(rule);
    expect(once).toEqual({
      property: [entityAttributesProperty, AGE],
      type: 'number',
      direction: 'asc',
    });

    // The second pass receives a rule whose property is already the resolved
    // path (and which already carries a non-string type). It must not be
    // looked up afresh and clobbered to 'string'.
    const twice = process(once);
    expect(twice).toEqual(once);
  });

  describe('looks the property up as a variable key, not as a path', () => {
    const codebookVariables: EntityDefinition['variables'] = {
      [NAME]: { type: 'text', name: 'name' },
    };

    it.each([`${NAME}.type`, 'constructor', 'toString', '__proto__'])(
      'does not find a variable for %s',
      (property) => {
        const result = processProtocolSortRule(codebookVariables)({
          property,
          direction: 'asc',
        });

        expect(result).toEqual({ property, direction: 'asc', type: 'string' });
      },
    );
  });

  describe('manages property path', () => {
    it('adds entityAttributes property to the property path', () => {
      const rule = {
        property: NAME,
        direction: 'asc',
      } as SortRule;

      const codebookVariables: EntityDefinition['variables'] = {
        [NAME]: { type: 'text', name: 'name' },
      };
      const result = processProtocolSortRule(codebookVariables)(rule);
      expect(result.property).toEqual([entityAttributesProperty, NAME]);
    });

    it('does not modify rules where property equals type', () => {
      const rule = {
        property: 'type',
        direction: 'asc',
      } as SortRule;

      const codebookVariables: EntityDefinition['variables'] = {
        [NAME]: { type: 'text', name: 'name' },
      };
      const result = processProtocolSortRule(codebookVariables)(rule);
      expect(result.property).toEqual('type');
    });
  });

  describe('adds a type property to the rule based on the codebook variable type', () => {
    const codebookVariables: EntityDefinition['variables'] = {
      [NAME]: { type: 'text', name: 'name' },
      [AGE]: { type: 'number', name: 'age' },
      [DATE]: { type: 'datetime', name: 'date' },
      [IS_ALIVE]: { type: 'boolean', name: 'isAlive' },
      [CATEGORY]: {
        type: 'categorical',
        name: 'category',
        options: [
          {
            id: testId('createSorter option 1'),
            label: { en: 'One' },
            value: 'one',
          },
          {
            id: testId('createSorter option 2'),
            label: { en: 'Two' },
            value: 'two',
          },
        ],
      },
      [ORDER]: {
        name: 'order',
        type: 'ordinal',
        options: [
          {
            id: testId('createSorter option 3'),
            label: { en: 'One' },
            value: 'one',
          },
          {
            id: testId('createSorter option 4'),
            label: { en: 'Two' },
            value: 'two',
          },
        ],
      },
      [SCALE]: { type: 'scalar', name: 'scale' },
    };

    it('string', () => {
      const rule = {
        property: NAME,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'string',
      );
    });

    it('number', () => {
      const rule = {
        property: AGE,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'number',
      );
    });

    it('datetime', () => {
      const rule = {
        property: DATE,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'date',
      );
    });

    it('boolean', () => {
      const rule = {
        property: IS_ALIVE,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'boolean',
      );
    });

    it('categorical', () => {
      const rule = {
        property: CATEGORY,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'categorical',
      );
    });

    it('ordinal', () => {
      const rule = {
        property: ORDER,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'hierarchy',
      );
    });

    it('scalar', () => {
      const rule = {
        property: SCALE,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'number',
      );
    });

    it('layout', () => {
      const rule = {
        property: LAYOUT,
        direction: 'asc',
      } as SortRule;
      expect(processProtocolSortRule(codebookVariables)(rule).type).toEqual(
        'string',
      );
    });
  });

  it('processProtocolSortRule provides compatibility with existing rules', () => {
    const mockItems = [
      {
        type: PERSON_NODE_TYPE,
        stageId: 'namegen1a',
        _uid: '0e09311ce13248772645155bd78705e2636f8f15',
        itemType: 'NEW_NODE',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'Albert',
          '0ff25001-a2b8-46de-82a9-53143aa00d10': null,
          'c5fee926-855d-4419-b5bb-54e89010cea6': 49,
          '0e75ec18-2cb1-4606-9f18-034d28b07c19': 'Albert',
          'ae44b6ba-ad49-4ecf-bf38-b65decfce000': null,
          '94e2dee9-1c25-4b64-b8bb-4946465c3c07': null,
          'ec5b462e-a033-4cbc-8b73-82d90938ec82': null,
          '03b03617-46ae-41cb-9462-9acd8a17edd6': null,
          '1096204b-48fe-444c-b642-4ab211f7f57c': null,
          '23c5a7b9-b553-4ff1-b515-6a81999773d2': null,
          'e343a91f-628d-4175-870c-957beffa0152': null,
          'e343a91f-628d-4175-870c-957beffa0153': null,
          'e343a91f-628d-4175-870c-957beffa0154': null,
          'e343a91f-628d-4175-870c-957beffa0151': null,
          '4ccba4e2-a246-46ee-a3ff-1c70fb4c449c': null,
          [LAYOUT_VARIABLE]: null,
          [LAYOUT_VARIABLE_MANUAL]: null,
          'e13ca72d-aefe-4f48-841d-09f020e0e987': null,
          'd2d8091e-8170-42c1-9dc0-c0d54553b3e6': null,
          '04298634-eb5f-450a-84dd-95d2708e10c1': null,
          '490db003-3289-4969-b426-919cefb4cdf0': null,
          '9b56bc6d-6b20-4e38-9aab-4057e78e1130': null,
          '246c4d84-ebd7-41a6-8c1a-ef83938227ba': null,
          '979c9ad7-74cb-402d-8574-3f0a91c9174d': null,
          'e1dda563-f6f6-47b7-91cb-31b4c2fdb73a': null,
        },
        promptIDs: ['2wedwee'],
      },
      {
        type: PERSON_NODE_TYPE,
        stageId: 'namegen1a',
        _uid: '5b909d77cee1b8d8bcb44562f4c736aaf9bb3868',
        itemType: 'NEW_NODE',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'Benjamin',
          '0ff25001-a2b8-46de-82a9-53143aa00d10': null,
          'c5fee926-855d-4419-b5bb-54e89010cea6': 67,
          '0e75ec18-2cb1-4606-9f18-034d28b07c19': 'Benjamin',
          'ae44b6ba-ad49-4ecf-bf38-b65decfce000': null,
          '94e2dee9-1c25-4b64-b8bb-4946465c3c07': null,
          'ec5b462e-a033-4cbc-8b73-82d90938ec82': null,
          '03b03617-46ae-41cb-9462-9acd8a17edd6': null,
          '1096204b-48fe-444c-b642-4ab211f7f57c': null,
          '23c5a7b9-b553-4ff1-b515-6a81999773d2': null,
          'e343a91f-628d-4175-870c-957beffa0152': null,
          'e343a91f-628d-4175-870c-957beffa0153': null,
          'e343a91f-628d-4175-870c-957beffa0154': null,
          'e343a91f-628d-4175-870c-957beffa0151': null,
          '4ccba4e2-a246-46ee-a3ff-1c70fb4c449c': null,
          [LAYOUT_VARIABLE]: null,
          [LAYOUT_VARIABLE_MANUAL]: null,
          'e13ca72d-aefe-4f48-841d-09f020e0e987': null,
          'd2d8091e-8170-42c1-9dc0-c0d54553b3e6': null,
          '04298634-eb5f-450a-84dd-95d2708e10c1': null,
          '490db003-3289-4969-b426-919cefb4cdf0': null,
          '9b56bc6d-6b20-4e38-9aab-4057e78e1130': null,
          '246c4d84-ebd7-41a6-8c1a-ef83938227ba': null,
          '979c9ad7-74cb-402d-8574-3f0a91c9174d': null,
          'e1dda563-f6f6-47b7-91cb-31b4c2fdb73a': null,
        },
        promptIDs: ['2wedwee'],
      },
      {
        type: PERSON_NODE_TYPE,
        stageId: 'namegen1a',
        _uid: '41ecadb17067e2eecc58ce735d9036705db15900',
        itemType: 'NEW_NODE',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'Charlie',
          '0ff25001-a2b8-46de-82a9-53143aa00d10': null,
          'c5fee926-855d-4419-b5bb-54e89010cea6': 32,
          '0e75ec18-2cb1-4606-9f18-034d28b07c19': 'Charlie',
          'ae44b6ba-ad49-4ecf-bf38-b65decfce000': null,
          '94e2dee9-1c25-4b64-b8bb-4946465c3c07': null,
          'ec5b462e-a033-4cbc-8b73-82d90938ec82': null,
          '03b03617-46ae-41cb-9462-9acd8a17edd6': null,
          '1096204b-48fe-444c-b642-4ab211f7f57c': null,
          '23c5a7b9-b553-4ff1-b515-6a81999773d2': null,
          'e343a91f-628d-4175-870c-957beffa0152': null,
          'e343a91f-628d-4175-870c-957beffa0153': null,
          'e343a91f-628d-4175-870c-957beffa0154': null,
          'e343a91f-628d-4175-870c-957beffa0151': null,
          '4ccba4e2-a246-46ee-a3ff-1c70fb4c449c': null,
          [LAYOUT_VARIABLE]: null,
          [LAYOUT_VARIABLE_MANUAL]: null,
          'e13ca72d-aefe-4f48-841d-09f020e0e987': null,
          'd2d8091e-8170-42c1-9dc0-c0d54553b3e6': null,
          '04298634-eb5f-450a-84dd-95d2708e10c1': null,
          '490db003-3289-4969-b426-919cefb4cdf0': null,
          '9b56bc6d-6b20-4e38-9aab-4057e78e1130': null,
          '246c4d84-ebd7-41a6-8c1a-ef83938227ba': null,
          '979c9ad7-74cb-402d-8574-3f0a91c9174d': null,
          'e1dda563-f6f6-47b7-91cb-31b4c2fdb73a': null,
        },
        promptIDs: ['2wedwee'],
      },
      {
        type: VENUE_NODE_TYPE,
        stageId: 'namegen2',
        _uid: 'ea3bebf8-4c3b-419b-a998-05db3e2a936a',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'One',
          '7316d500-6c1e-4188-a531-b2ef587721e0': null,
          [VENUE_VISIT_FREQ]: 1,
          '55f1fbbe-2fe5-42a7-88fb-9a8e5e659d2f': true,
          '8a35cd77-7bc4-4c7e-b98a-673b6a21321f': null,
          '8ee3a187-d4be-458e-8abb-71efcc071949': null,
          '1e9ce62c-44c5-484d-9c26-0d20cc7d7238': null,
          '18fbc928-d027-42de-bc96-ff5c09bf4944': null,
          '67132d2b-c371-4c57-a5eb-6520083f9d22': null,
          'bdc60147-fe7a-4c3c-a164-e5b370f6a281': null,
          '931a7b23-e433-4e7e-8e13-48b72e5f0549': null,
          '0a5f7952-a9a7-4e87-9353-2d17a59284ee': null,
          [VENUE_LAYOUT_VARIABLE]: null,
          [VENUE_LAYOUT_VARIABLE_MANUAL]: null,
        },
        promptIDs: ['6cl'],
      },
      {
        type: VENUE_NODE_TYPE,
        stageId: 'namegen2',
        _uid: '3e7ee30a-9b6d-4e35-a721-9d8bec70b6e4',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'Two',
          '7316d500-6c1e-4188-a531-b2ef587721e0': null,
          [VENUE_VISIT_FREQ]: 3,
          '55f1fbbe-2fe5-42a7-88fb-9a8e5e659d2f': true,
          '8a35cd77-7bc4-4c7e-b98a-673b6a21321f': null,
          '8ee3a187-d4be-458e-8abb-71efcc071949': null,
          '1e9ce62c-44c5-484d-9c26-0d20cc7d7238': null,
          '18fbc928-d027-42de-bc96-ff5c09bf4944': null,
          '67132d2b-c371-4c57-a5eb-6520083f9d22': null,
          'bdc60147-fe7a-4c3c-a164-e5b370f6a281': null,
          '931a7b23-e433-4e7e-8e13-48b72e5f0549': null,
          '0a5f7952-a9a7-4e87-9353-2d17a59284ee': null,
          [VENUE_LAYOUT_VARIABLE]: null,
          [VENUE_LAYOUT_VARIABLE_MANUAL]: null,
        },
        promptIDs: ['6cl'],
      },
      {
        type: VENUE_NODE_TYPE,
        stageId: 'namegen2',
        _uid: '5fd6cb24-281c-46d0-af18-033c0fe85879',
        [entityAttributesProperty]: {
          [NAME_VARIABLE]: 'Three',
          '7316d500-6c1e-4188-a531-b2ef587721e0': null,
          [VENUE_VISIT_FREQ]: 4,
          '55f1fbbe-2fe5-42a7-88fb-9a8e5e659d2f': true,
          '8a35cd77-7bc4-4c7e-b98a-673b6a21321f': null,
          '8ee3a187-d4be-458e-8abb-71efcc071949': null,
          '1e9ce62c-44c5-484d-9c26-0d20cc7d7238': null,
          '18fbc928-d027-42de-bc96-ff5c09bf4944': null,
          '67132d2b-c371-4c57-a5eb-6520083f9d22': null,
          'bdc60147-fe7a-4c3c-a164-e5b370f6a281': null,
          '931a7b23-e433-4e7e-8e13-48b72e5f0549': null,
          '0a5f7952-a9a7-4e87-9353-2d17a59284ee': null,
          [VENUE_LAYOUT_VARIABLE]: null,
          [VENUE_LAYOUT_VARIABLE_MANUAL]: null,
        },
        promptIDs: ['6cl'],
      },
    ];

    type MockItem = (typeof mockItems)[number];

    const rules: LegacyOrProtocolSortRule[] = [
      {
        property: 'type',
        type: 'hierarchy',
        hierarchy: [VENUE_NODE_TYPE, PERSON_NODE_TYPE],
      },
      {
        property: VENUE_VISIT_FREQ,
        direction: 'desc',
      },
      {
        property: NAME_VARIABLE,
        direction: 'asc',
      },
    ];

    const codebookVariables: EntityDefinition['variables'] = {
      [NAME_VARIABLE]: {
        type: 'text',
        name: 'name_variable',
      },
      [VENUE_VISIT_FREQ]: {
        name: 'visitfreq',
        type: 'ordinal',
        options: [
          {
            id: testId('createSorter option 5'),
            label: { en: 'Every day' },
            value: 4,
          },
          {
            id: testId('createSorter option 6'),
            label: { en: 'Every other day' },
            value: 3,
          },
          {
            id: testId('createSorter option 7'),
            label: { en: 'Every week' },
            value: 2,
          },
          {
            id: testId('createSorter option 8'),
            label: { en: 'Sometimes' },
            value: 1,
          },
          {
            id: testId('createSorter option 9'),
            label: { en: 'Never' },
            value: -1,
          },
        ],
      },
    };

    const processedRules = rules.map(
      processProtocolSortRule(codebookVariables),
    );
    const sorter = createSorter<MockItem>(processedRules);

    const sorted = sorter(mockItems).map(
      (item) => item[entityAttributesProperty][NAME_VARIABLE],
    );
    expect(sorted).toEqual([
      'Three',
      'Two',
      'One',
      'Albert',
      'Benjamin',
      'Charlie',
    ]);
  });
});

describe('alphabetical order follows the locale it is given', () => {
  const items = [{ name: 'z' }, { name: 'ö' }, { name: 'a' }];
  const rules = [
    { property: 'name', direction: 'asc' as const, type: 'string' as const },
  ];
  const order = (locale: string) =>
    createSorter<{ name: string }>(rules, locale)(items).map((i) => i.name);

  it('puts ö after z in Swedish and between a and z in German', () => {
    expect(order('sv')).toEqual(['a', 'z', 'ö']);
    expect(order('de')).toEqual(['a', 'ö', 'z']);
  });
});

describe('Order rules', () => {
  const sortByOrder = (
    items: Record<string, unknown>[],
    hierarchy: (string | number)[],
  ) =>
    createSorter([{ property: 'value', type: 'order', hierarchy }])(items).map(
      (item) => item.id,
    );

  it('puts scalar values in the order listed, then unlisted and missing values', () => {
    const items = [
      { id: 'two', value: 2 },
      { id: 'missing' },
      { id: 'one', value: 1 },
      { id: 'null', value: null },
      { id: 'three', value: 3 },
    ];
    expect(sortByOrder(items, [3, 1])).toEqual([
      'three',
      'one',
      'two',
      'missing',
      'null',
    ]);
  });

  it('compares values as text', () => {
    const items = [
      { id: 'number', value: 1 },
      { id: 'text', value: '2' },
    ];
    expect(sortByOrder(items, ['2', '1'])).toEqual(['text', 'number']);
    expect(sortByOrder(items, [1, 2])).toEqual(['number', 'text']);
  });

  it('ranks a selection of values by its best-ranked listed value', () => {
    const items = [
      { id: 'unlisted', value: ['green'] },
      { id: 'red', value: ['red'] },
      { id: 'empty', value: [] },
      { id: 'red-and-blue', value: ['red', 'green', 'blue'] },
      { id: 'blue', value: ['blue'] },
    ];
    expect(sortByOrder(items, ['blue', 'red'])).toEqual([
      'red-and-blue',
      'blue',
      'red',
      'unlisted',
      'empty',
    ]);
  });
});

describe('Rules limited to a node type', () => {
  const items = [
    { id: 'zoe', type: 'person', name: 'Zoe' },
    { id: 'park', type: 'place', name: 'Park' },
    { id: 'amir', type: 'person', name: 'Amir' },
    { id: 'cafe', type: 'place', name: 'Cafe' },
  ];

  it('sorts only the nodes of its type, before every other node, in either direction', () => {
    const sortedIds = (direction: 'asc' | 'desc') =>
      createSorter([
        { property: 'name', type: 'string', direction, nodeType: 'place' },
      ])(items).map((item) => item.id);
    expect(sortedIds('asc')).toEqual(['cafe', 'park', 'zoe', 'amir']);
    expect(sortedIds('desc')).toEqual(['park', 'cafe', 'zoe', 'amir']);
  });

  it('leaves the other nodes to the later rules', () => {
    expect(
      createSorter([
        {
          property: 'name',
          type: 'string',
          direction: 'asc',
          nodeType: 'place',
        },
        {
          property: 'name',
          type: 'string',
          direction: 'asc',
          nodeType: 'person',
        },
      ])(items).map((item) => item.id),
    ).toEqual(['cafe', 'park', 'amir', 'zoe']);
  });
});

describe('processProtocolSortRule with an order of values', () => {
  const codebookVariables: EntityDefinition['variables'] = {
    [CATEGORY]: {
      type: 'categorical',
      name: 'category',
      component: 'CheckboxGroup',
      options: [
        { id: testId('order option a'), label: { en: 'A' }, value: 'a' },
        { id: testId('order option b'), label: { en: 'B' }, value: 'b' },
      ],
    },
  };

  it('sorts by the order the rule gives, not the order of the options', () => {
    expect(
      processProtocolSortRule(codebookVariables)({
        property: CATEGORY,
        order: ['b', 'a'],
      }),
    ).toEqual({
      property: [entityAttributesProperty, CATEGORY],
      type: 'order',
      hierarchy: ['b', 'a'],
    });
  });

  it('leaves the property as it is when it is not in the codebook', () => {
    expect(
      processProtocolSortRule(codebookVariables)({
        property: NAME,
        order: ['b'],
      }),
    ).toEqual({ property: NAME, type: 'order', hierarchy: ['b'] });
  });
});

describe('processProtocolSortRule with dynamic attributes and functions', () => {
  const GROUP = testId('dynamic group');
  const NEXT_AGE = testId('dynamic next age');
  const INITIALS = testId('function initials');
  const process = processProtocolSortRule(
    { [AGE]: { type: 'number', name: 'age' } },
    {
      dynamicAttributes: {
        [NEXT_AGE]: { name: 'next age', type: 'number', value: { number: 1 } },
        [GROUP]: {
          name: 'group',
          type: 'categorical',
          options: [
            { id: testId('group a'), label: { en: 'A' }, value: 'a' },
            { id: testId('group b'), label: { en: 'B' }, value: 'b' },
          ],
          value: { cases: [], otherwise: { option: testId('group a') } },
        },
      },
      functions: {
        [INITIALS]: {
          function: 'initials',
          from: { value: attributeName('node', NAME) },
        },
      },
    },
  );

  it('compares a dynamic attribute as an attribute of its type, by the value that is worked out', () => {
    expect(process({ property: NEXT_AGE, direction: 'desc' })).toEqual({
      property: [entityAttributesProperty, NEXT_AGE],
      type: 'number',
      direction: 'desc',
      workedOut: { kind: 'dynamicAttribute', id: NEXT_AGE },
    });
    expect(process({ property: GROUP, direction: 'asc' })).toEqual({
      property: [entityAttributesProperty, GROUP],
      type: 'categorical',
      direction: 'asc',
      hierarchy: ['a', 'b'],
      workedOut: { kind: 'dynamicAttribute', id: GROUP },
    });
    expect(process({ property: GROUP, order: ['b', 'a'] })).toEqual({
      property: [entityAttributesProperty, GROUP],
      type: 'order',
      hierarchy: ['b', 'a'],
      workedOut: { kind: 'dynamicAttribute', id: GROUP },
    });
  });

  it('compares the result of a function by its type', () => {
    expect(process({ function: INITIALS, direction: 'asc' })).toEqual({
      property: [entityAttributesProperty, INITIALS],
      type: 'string',
      direction: 'asc',
      workedOut: { kind: 'function', id: INITIALS },
    });
  });

  it('leaves the rules about attributes as they are', () => {
    expect(process({ property: AGE, direction: 'asc' })).toEqual({
      property: [entityAttributesProperty, AGE],
      type: 'number',
      direction: 'asc',
    });
  });
});
