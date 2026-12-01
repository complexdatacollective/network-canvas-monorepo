import { describe, expect, it } from 'vitest';

import type { Variables } from '@codaco/protocol-validation';

import {
  automaticColumnMapping,
  mappingFits,
} from '../useAutomaticColumnMapping.ts';

const variables: Variables = {
  'name-id': { name: 'name', type: 'text' },
  'age-id': { name: 'age', type: 'number' },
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

describe('mappingFits', () => {
  const columns = ['name', 'age'];

  it('accepts a mapping whose columns are in the file and whose attributes belong to the type', () => {
    expect(
      mappingFits([{ column: 'age', variable: 'age-id' }], columns, variables),
    ).toBe(true);
    expect(mappingFits([], columns, variables)).toBe(true);
  });

  it('refuses a mapping that names a column the file does not have', () => {
    expect(
      mappingFits(
        [{ column: 'nickname', variable: 'name-id' }],
        columns,
        variables,
      ),
    ).toBe(false);
  });

  it('refuses a mapping that names an attribute the type does not have, or an encrypted one', () => {
    expect(
      mappingFits(
        [{ column: 'name', variable: 'other-id' }],
        columns,
        variables,
      ),
    ).toBe(false);
    expect(
      mappingFits(
        [{ column: 'name', variable: 'secret-id' }],
        columns,
        variables,
      ),
    ).toBe(false);
  });

  it('refuses no mapping at all, and a malformed one', () => {
    expect(mappingFits(undefined, columns, variables)).toBe(false);
    expect(mappingFits([{ column: 'name' }], columns, variables)).toBe(false);
  });
});
