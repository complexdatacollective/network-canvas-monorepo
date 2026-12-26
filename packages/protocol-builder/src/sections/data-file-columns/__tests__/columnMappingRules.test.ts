import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { Variables } from '@codaco/protocol-validation';

import {
  automaticColumnMapping,
  columnsWithUnstorableValues,
  mappingForReplacedFile,
  missingColumns,
  readColumnMapping,
  withMappableTargets,
} from '../useColumnMapping.ts';

const variables: Variables = {
  'name-id': { name: 'name', type: 'text' },
  'age-id': { name: 'age', type: 'number' },
  'pupil-id': { name: 'pupil_id', type: 'text' },
  'secret-id': { name: 'secret', type: 'text', encrypted: true },
  'category-id': {
    name: 'Category',
    type: 'categorical',
    options: [
      {
        id: testId('columnMappingRules option friend'),
        label: { en: 'Friend' },
        value: 'friend',
      },
      {
        id: testId('columnMappingRules option one'),
        label: { en: 'One' },
        value: 1,
      },
    ],
  },
};

/** A column of text values, such as names. */
const textColumn = (heading: string) => ({
  heading,
  inferredType: { type: 'text' as const },
  sampleValues: [],
  storableTypes: [],
});

/** A column whose every value is true or false. */
const booleanColumn = (heading: string) => ({
  heading,
  inferredType: { type: 'text' as const },
  sampleValues: [],
  storableTypes: ['boolean' as const],
  optionValues: ['true', 'false'],
});

const textColumns = (...headings: string[]) => headings.map(textColumn);

describe('automaticColumnMapping', () => {
  it('stores each column whose heading is the name or the id of an attribute in that attribute, in the order of the columns', () => {
    expect(
      automaticColumnMapping(textColumns('age-id', 'other', 'name'), variables),
    ).toEqual([
      { column: 'age-id', variable: 'age-id' },
      { column: 'name', variable: 'name-id' },
    ]);
  });

  it('stores no column in an encrypted attribute, because a data file is not encrypted', () => {
    expect(
      automaticColumnMapping(textColumns('secret', 'secret-id'), variables),
    ).toEqual([]);
  });

  it('stores nothing when no column matches an attribute', () => {
    expect(
      automaticColumnMapping(textColumns('Name', 'nickname'), variables),
    ).toEqual([]);
    expect(automaticColumnMapping([], variables)).toEqual([]);
  });

  it('maps a true or false column headed <attribute>_<option value> to that option, as the network exporter writes it', () => {
    expect(
      automaticColumnMapping(
        [
          textColumn('name'),
          booleanColumn('Category_friend'),
          booleanColumn('category-id_1'),
        ],
        variables,
      ),
    ).toEqual([
      { column: 'name', variable: 'name-id' },
      { column: 'Category_friend', variable: 'category-id', option: 'friend' },
      { column: 'category-id_1', variable: 'category-id', option: 1 },
    ]);
  });

  it('maps no column to an option unless all of its values are true or false', () => {
    expect(
      automaticColumnMapping([textColumn('Category_friend')], variables),
    ).toEqual([]);
  });

  it('stores a column whose heading is the whole attribute, and maps no column to its options', () => {
    expect(
      automaticColumnMapping(
        [booleanColumn('Category_friend'), textColumn('Category')],
        variables,
      ),
    ).toEqual([{ column: 'Category', variable: 'category-id' }]);
  });

  it('maps only the first column for an option', () => {
    expect(
      automaticColumnMapping(
        [booleanColumn('Category_friend'), booleanColumn('category-id_friend')],
        variables,
      ),
    ).toEqual([
      { column: 'Category_friend', variable: 'category-id', option: 'friend' },
    ]);
  });

  it('maps no column to an option of an encrypted attribute', () => {
    expect(
      automaticColumnMapping([booleanColumn('Secret_yes')], {
        ...variables,
        'secret-category-id': {
          name: 'Secret',
          type: 'categorical',
          encrypted: true,
          options: [
            {
              id: testId('columnMappingRules option yes'),
              label: { en: 'Yes' },
              value: 'yes',
            },
          ],
        },
      }),
    ).toEqual([]);
  });
});

describe('mappingForReplacedFile', () => {
  it('keeps the attributes that the researcher chose, and maps the new file’s other columns automatically', () => {
    expect(
      mappingForReplacedFile(
        [{ column: 'student_id', variable: 'pupil-id' }],
        textColumns('name', 'student_id', 'age'),
        variables,
      ),
    ).toEqual([
      { column: 'name', variable: 'name-id' },
      { column: 'student_id', variable: 'pupil-id' },
      { column: 'age', variable: 'age-id' },
    ]);
  });

  it('keeps an entry whose column the new file does not have, after the columns of the file', () => {
    expect(
      mappingForReplacedFile(
        [
          { column: 'age', variable: 'age-id' },
          { column: 'name', variable: 'name-id' },
        ],
        textColumns('name', 'nickname'),
        variables,
      ),
    ).toEqual([
      { column: 'name', variable: 'name-id' },
      { column: 'age', variable: 'age-id' },
    ]);
  });

  it('maps no new column to an attribute that a kept entry already uses', () => {
    expect(
      mappingForReplacedFile(
        [{ column: 'full_name', variable: 'name-id' }],
        textColumns('full_name', 'name'),
        variables,
      ),
    ).toEqual([{ column: 'full_name', variable: 'name-id' }]);
  });

  it('maps no new column to an attribute whose options kept entries use, but maps its other options', () => {
    expect(
      mappingForReplacedFile(
        [{ column: 'is_friend', variable: 'category-id', option: 'friend' }],
        [
          textColumn('Category'),
          booleanColumn('is_friend'),
          booleanColumn('Category_friend'),
          booleanColumn('Category_1'),
        ],
        variables,
      ),
    ).toEqual([
      { column: 'is_friend', variable: 'category-id', option: 'friend' },
      { column: 'Category_1', variable: 'category-id', option: 1 },
    ]);
  });

  it('maps no new column to an option of an attribute that a kept entry stores whole', () => {
    expect(
      mappingForReplacedFile(
        [{ column: 'kind', variable: 'category-id' }],
        [textColumn('kind'), booleanColumn('Category_friend')],
        variables,
      ),
    ).toEqual([{ column: 'kind', variable: 'category-id' }]);
  });

  it('drops an entry whose attribute was deleted or encrypted', () => {
    expect(
      mappingForReplacedFile(
        [
          { column: 'gone', variable: 'deleted-id' },
          { column: 'secret', variable: 'secret-id' },
        ],
        textColumns('gone', 'secret'),
        variables,
      ),
    ).toEqual([]);
  });
});

describe('withMappableTargets', () => {
  it('keeps every entry whose attribute can store a column, including one whose column is missing', () => {
    const mapping = [
      { column: 'age', variable: 'age-id' },
      { column: 'gone', variable: 'name-id' },
      { column: 'secret', variable: 'secret-id' },
      { column: 'other', variable: 'deleted-id' },
    ];
    expect(withMappableTargets(mapping, variables)).toEqual([
      { column: 'age', variable: 'age-id' },
      { column: 'gone', variable: 'name-id' },
    ]);
  });
});

describe('withMappableTargets with options', () => {
  it('keeps a column mapped to an option, and drops one whose option the attribute no longer has', () => {
    const mapping = [
      { column: 'is_friend', variable: 'category-id', option: 'friend' },
      { column: 'is_one', variable: 'category-id', option: '1' },
      { column: 'is_enemy', variable: 'category-id', option: 'enemy' },
      { column: 'is_old', variable: 'age-id', option: 'old' },
    ];
    expect(withMappableTargets(mapping, variables)).toEqual([
      { column: 'is_friend', variable: 'category-id', option: 'friend' },
      { column: 'is_one', variable: 'category-id', option: '1' },
    ]);
  });
});

describe('missingColumns', () => {
  it('names the columns that the mapping has and the file does not', () => {
    expect(
      missingColumns(
        [
          { column: 'name', variable: 'name-id' },
          { column: 'age', variable: 'age-id' },
        ],
        ['name', 'nickname'],
      ),
    ).toEqual(['age']);
  });
});

describe('readColumnMapping', () => {
  it('reads a stored mapping, and no mapping at all as none', () => {
    expect(
      readColumnMapping([
        { column: 'name', variable: 'name-id' },
        { column: 1 },
      ]),
    ).toEqual([{ column: 'name', variable: 'name-id' }]);
    expect(readColumnMapping(undefined)).toBeUndefined();
  });

  it('keeps the option that a column is mapped to', () => {
    expect(
      readColumnMapping([
        { column: 'is_friend', variable: 'category-id', option: 'friend' },
        { column: 'is_one', variable: 'category-id', option: 1 },
        { column: 'other', variable: 'category-id', option: true },
      ]),
    ).toEqual([
      { column: 'is_friend', variable: 'category-id', option: 'friend' },
      { column: 'is_one', variable: 'category-id', option: 1 },
      { column: 'other', variable: 'category-id' },
    ]);
  });
});

describe('columnsWithUnstorableValues', () => {
  const column = (
    heading: string,
    storableTypes: readonly ('number' | 'scalar' | 'boolean' | 'datetime')[],
    optionValues?: readonly string[],
  ) => ({
    heading,
    inferredType: { type: 'text' as const },
    sampleValues: [],
    storableTypes,
    ...(optionValues === undefined ? {} : { optionValues }),
  });

  it('names each column whose attribute cannot store all of its values', () => {
    expect(
      columnsWithUnstorableValues(
        [
          { column: 'nickname', variable: 'age-id' },
          { column: 'years', variable: 'age-id' },
          { column: 'name', variable: 'name-id' },
        ],
        [
          column('nickname', [], ['Ama', 'B']),
          column('years', ['number', 'scalar']),
          column('name', []),
        ],
        variables,
      ),
    ).toEqual(['nickname']);
  });

  it('names a column mapped to an option unless all of its values are true or false', () => {
    expect(
      columnsWithUnstorableValues(
        [
          { column: 'is_friend', variable: 'category-id', option: 'friend' },
          { column: 'friendly', variable: 'category-id', option: 'friend' },
        ],
        [column('is_friend', ['boolean']), column('friendly', [], ['friend'])],
        variables,
      ),
    ).toEqual(['friendly']);
  });

  it('leaves out an entry whose column or attribute does not exist', () => {
    expect(
      columnsWithUnstorableValues(
        [
          { column: 'gone', variable: 'age-id' },
          { column: 'nickname', variable: 'deleted-id' },
        ],
        [column('nickname', [])],
        variables,
      ),
    ).toEqual([]);
  });
});
