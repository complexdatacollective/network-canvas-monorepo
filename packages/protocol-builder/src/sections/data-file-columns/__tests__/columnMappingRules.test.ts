import { describe, expect, it } from 'vitest';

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
};

describe('automaticColumnMapping', () => {
  it('stores each column whose heading is the name or the id of an attribute in that attribute, in the order of the columns', () => {
    expect(
      automaticColumnMapping(['age-id', 'other', 'name'], variables),
    ).toEqual([
      { column: 'age-id', variable: 'age-id' },
      { column: 'name', variable: 'name-id' },
    ]);
  });

  it('stores no column in an encrypted attribute, because a data file is not encrypted', () => {
    expect(automaticColumnMapping(['secret', 'secret-id'], variables)).toEqual(
      [],
    );
  });

  it('stores nothing when no column matches an attribute', () => {
    expect(automaticColumnMapping(['Name', 'nickname'], variables)).toEqual([]);
    expect(automaticColumnMapping([], variables)).toEqual([]);
  });
});

describe('mappingForReplacedFile', () => {
  it('keeps the attributes that the researcher chose, and maps the new file’s other columns automatically', () => {
    expect(
      mappingForReplacedFile(
        [{ column: 'student_id', variable: 'pupil-id' }],
        ['name', 'student_id', 'age'],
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
        ['name', 'nickname'],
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
        ['full_name', 'name'],
        variables,
      ),
    ).toEqual([{ column: 'full_name', variable: 'name-id' }]);
  });

  it('drops an entry whose attribute was deleted or encrypted', () => {
    expect(
      mappingForReplacedFile(
        [
          { column: 'gone', variable: 'deleted-id' },
          { column: 'secret', variable: 'secret-id' },
        ],
        ['gone', 'secret'],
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
});

describe('columnsWithUnstorableValues', () => {
  const column = (
    heading: string,
    storableTypes: readonly (
      | 'number'
      | 'scalar'
      | 'boolean'
      | 'datetime'
      | 'layout'
    )[],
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
