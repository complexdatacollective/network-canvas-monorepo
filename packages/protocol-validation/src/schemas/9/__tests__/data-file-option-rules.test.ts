import { describe, expect, it } from 'vitest';

import { readDataFileColumns } from '../../../utils/dataFileColumns.ts';
import { valueAt } from '../../../utils/protocolObjectIdRewrite.ts';
import { mapDataFileColumns } from '../data-file-column-migration.ts';

/**
 * Under schema 8 a side panel's rows stored a categorical attribute's value
 * as the data file wrote it, so a single option was stored on its own; in
 * schema 9 it is a list of that one option. `keepDataFileOptionRules`
 * rewrites the panel's rules so that it lists the same rows. What a
 * rewritten filter lists is checked against the interview in
 * `@codaco/network-query` (`migratedDataFileFilters.test.ts`); these tests
 * check the rules that it writes.
 */

const OPTIONS = ['friend', 'family', 'colleague'];

const protocolWith = (filter: unknown) => ({
  codebook: {
    node: {
      person: {
        name: 'Person',
        variables: {
          category: {
            name: 'Category',
            type: 'categorical',
            options: OPTIONS.map((value) => ({ label: value, value })),
          },
          age: { name: 'Age', type: 'number' },
        },
      },
    },
  },
  stages: [
    {
      type: 'NameGenerator',
      subject: { entity: 'node', type: 'person' },
      panels: [{ dataSource: 'file', filter }],
    },
  ],
});

const rule = (attribute: string, operator: string, value?: unknown) => ({
  id: `${attribute}-${operator}`,
  type: 'node',
  options: {
    type: 'person',
    attribute,
    operator,
    ...(value === undefined ? {} : { value }),
  },
});

/** A rule as the migration writes it, whatever id it is given. */
const written = (attribute: string, operator: string, value?: unknown) => ({
  ...rule(attribute, operator, value),
  id: expect.any(String),
});

const singleOptions = [
  { heading: 'Category', inferredType: { type: 'text' } },
  { heading: 'Age', inferredType: { type: 'number' } },
];

const migratedFilter = (filter: unknown, columns: unknown = singleOptions) => {
  const protocol = protocolWith(filter);
  mapDataFileColumns(protocol, { file: columns });
  return valueAt(protocol, ['stages', 0, 'panels', 0, 'filter']);
};

const olderThan30 = rule('age', 'GREATER_THAN', 30);

describe('rules about a categorical attribute that a data file gives as single options', () => {
  it('writes "includes" several options, on its own, as one rule for each option, any of which may match', () => {
    expect(
      migratedFilter({
        rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2))],
      }),
    ).toEqual({
      join: 'OR',
      rules: [
        written('category', 'INCLUDES', ['friend']),
        written('category', 'INCLUDES', ['family']),
      ],
    });
  });

  it('writes it, beside rules that may each match, as one rule for each option', () => {
    expect(
      migratedFilter({
        join: 'OR',
        rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2)), olderThan30],
      }),
    ).toEqual({
      join: 'OR',
      rules: [
        written('category', 'INCLUDES', ['friend']),
        written('category', 'INCLUDES', ['family']),
        olderThan30,
      ],
    });
  });

  it('writes it, beside rules that must all match, as "excludes" the other options and "has an answer"', () => {
    expect(
      migratedFilter({
        join: 'AND',
        rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2)), olderThan30],
      }),
    ).toEqual({
      join: 'AND',
      rules: [
        written('category', 'EXCLUDES', ['colleague']),
        written('category', 'EXISTS'),
        olderThan30,
      ],
    });
  });

  it('writes "includes" every option as "has an answer"', () => {
    expect(
      migratedFilter({ rules: [rule('category', 'INCLUDES', OPTIONS)] }),
    ).toEqual({ rules: [written('category', 'EXISTS')] });
  });

  it('writes "is exactly" a single option, which Architect never wrote for a categorical attribute, as "includes" it', () => {
    expect(
      migratedFilter({ rules: [rule('category', 'EXACTLY', 'friend')] }),
    ).toEqual({ rules: [written('category', 'INCLUDES', ['friend'])] });
  });

  it('removes a rule that matched every row, and a filter left with none', () => {
    expect(
      migratedFilter({
        join: 'AND',
        rules: [rule('category', 'NOT', ['friend']), olderThan30],
      }),
    ).toEqual({ join: 'AND', rules: [olderThan30] });
    expect(
      migratedFilter({ rules: [rule('category', 'OPTIONS_EQUALS', 0)] }),
    ).toBeUndefined();
  });

  it('removes a filter that needed any one of its rules to match, and had a rule that matched every row', () => {
    expect(
      migratedFilter({
        join: 'OR',
        rules: [rule('category', 'OPTIONS_LESS_THAN', 1), olderThan30],
      }),
    ).toBeUndefined();
  });

  it('removes a rule that matched no row', () => {
    expect(
      migratedFilter({
        join: 'OR',
        rules: [rule('category', 'EXACTLY', ['friend']), olderThan30],
      }),
    ).toEqual({ join: 'OR', rules: [olderThan30] });
    expect(
      migratedFilter({
        join: 'AND',
        rules: [rule('category', 'OPTIONS_GREATER_THAN', 0), olderThan30],
      }),
    ).toEqual({ join: 'AND', rules: [olderThan30] });
  });

  it.each([
    ['"includes" one option', rule('category', 'INCLUDES', ['friend'])],
    [
      '"includes" one option, not in a list',
      rule('category', 'INCLUDES', 'friend'),
    ],
    [
      '"excludes" several options',
      rule('category', 'EXCLUDES', OPTIONS.slice(0, 2)),
    ],
    ['"has an answer"', rule('category', 'EXISTS')],
    [
      '"is exactly" two options',
      rule('category', 'EXACTLY', OPTIONS.slice(0, 2)),
    ],
    [
      'a count that one option does not change',
      rule('category', 'OPTIONS_LESS_THAN', 2),
    ],
  ])('keeps a rule that matches the same rows: %s', (_name, kept) => {
    const filter = { join: 'AND', rules: [kept, olderThan30] };
    expect(migratedFilter(structuredClone(filter))).toEqual(filter);
  });

  it('keeps the rules about an attribute whose column contains lists, which schema 8 also read as lists', async () => {
    const filter = {
      rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2))],
    };
    const columns = await readDataFileColumns({
      content: 'Category,Age\n"[""friend"",""family""]",20\nfriend,40\n',
      kind: 'csv',
    });
    expect(columns[0]).toHaveProperty('containsLists', true);
    expect(migratedFilter(structuredClone(filter), columns)).toEqual(filter);
  });

  it('keeps the rules about an attribute that the columns of its options give, which schema 8 read as a list', () => {
    const filter = {
      rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2))],
    };
    expect(
      migratedFilter(structuredClone(filter), [
        { heading: 'Category_friend', inferredType: { type: 'text' } },
        { heading: 'Category_family', inferredType: { type: 'text' } },
      ]),
    ).toEqual(filter);
  });

  it('keeps the rules about an attribute whose column the file does not have, as no row has a value for it', () => {
    const filter = {
      rules: [rule('category', 'INCLUDES', OPTIONS.slice(0, 2))],
    };
    expect(migratedFilter(structuredClone(filter), [])).toEqual(filter);
  });
});
