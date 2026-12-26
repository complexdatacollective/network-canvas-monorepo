import { describe, expect, it } from 'vitest';

import { testId } from '../../__tests__/testIds.ts';
import type { Protocol } from '../../schemas/index.ts';
import { collectEntityAttributeReferences } from '../collectEntityAttributeReferences.ts';
import { localized } from '../test-utils.ts';
import { validateEntityAttributeReferences } from '../validateEntityAttributeReferences.ts';

/**
 * #1392: prompt sort keys hold codebook variable ids, but are not GUARANTEED
 * to. They are collected (so "where is this variable used?" is complete and
 * the Codebook's delete gate agrees with it) and never existence-checked (so
 * a protocol that has always opened cannot newly fail to). See
 * `AttributeExistence`. A NameGeneratorRoster's card, sort and search
 * settings name attributes that its data file's columns are mapped to, and
 * are checked like any other reference.
 */

const NAME = 'name-variable-id';
const AGE = 'age-variable-id';
const ROSTER_ONLY = 'roster-only-variable-id';

const codebook = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [AGE]: { name: 'age', type: 'number' },
        [ROSTER_ONLY]: {
          name: 'abbreviated_name',
          type: 'text',
        },
      },
    },
  },
};

const subject = { entity: 'node', types: ['person'] };

const withStages = (stages: unknown[]) =>
  ({
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    name: 'p',
    codebook,
    stages,
  }) as unknown as Protocol<9>;

const ordinalBinWithSort = (property: string) =>
  ordinalBinWithRule({ property, direction: 'asc' });

const ordinalBinWithRule = (rule: Record<string, string>) =>
  withStages([
    {
      id: 's1',
      type: 'OrdinalBin',
      label: 'Bin',
      subject,
      prompts: [
        {
          id: 'p1',
          text: localized('prompt'),
          variable: AGE,
          color: 'ord-color-seq-1',
          binSortOrder: [rule],
        },
      ],
    },
  ]);

const rosterStage = (matchProperty: string) =>
  withStages([
    {
      id: 's1',
      type: 'NameGeneratorRoster',
      allAddedNotice: localized('There is nothing left to add from this list.'),
      label: 'Roster',
      subject,
      dataSource: 'roster_data',
      columnMapping: [
        { column: 'name', variable: NAME },
        { column: 'age', variable: AGE },
        { column: 'abbreviated_name', variable: ROSTER_ONLY },
      ],
      cardOptions: {
        additionalProperties: [{ label: localized('Age'), variable: AGE }],
      },
      sortOptions: {
        sortOrder: [{ property: NAME, direction: 'asc' }],
        sortableProperties: [{ label: localized('Name'), variable: NAME }],
      },
      searchOptions: { fuzziness: 0.4, matchProperties: [matchProperty] },
      prompts: [{ id: 'p1', text: localized('prompt') }],
      behaviours: {},
    },
  ]);

describe('prompt sort keys', () => {
  it('collects the sort property as a stage-subject reference, unchecked', () => {
    const hits = collectEntityAttributeReferences(ordinalBinWithSort(NAME));

    expect(hits).toContainEqual(
      expect.objectContaining({
        path: ['stages', 0, 'prompts', 0, 'binSortOrder', 0, 'property'],
        variableId: NAME,
        subject: { entity: 'node', type: 'person' },
        existence: 'unchecked',
      }),
    );
  });

  it('does not collect the function of a sort rule as a variable', () => {
    const variablesFor = (rule: Record<string, string>) =>
      collectEntityAttributeReferences(ordinalBinWithRule(rule)).map(
        (hit) => hit.variableId,
      );

    // The site collects a real id, and stays silent for a function — the
    // pair is the assertion. Checking only the absence of the function would
    // pass on an untagged site that collects nothing at all, which is exactly
    // the pre-#1392 source.
    expect(variablesFor({ property: NAME, direction: 'asc' })).toEqual([
      AGE,
      NAME,
    ]);
    expect(
      variablesFor({ function: testId('order'), direction: 'asc' }),
    ).toEqual([AGE]);
  });

  it('collects a stale sort key but does not report it', () => {
    const protocol = ordinalBinWithSort('a-stale-id');

    // Both halves matter, and neither is true by construction. Before #1392
    // the sort property was an untagged `z.string()`, so it produced no hit at
    // all — the reference was missing from the usage index AND, trivially,
    // from validation. Asserting only the empty issue list would therefore
    // pass on the broken source; the collection assertion is what makes this
    // a bug-catcher, and the empty issue list is what pins the decision to
    // collect these without existence-checking them.
    expect(collectEntityAttributeReferences(protocol)).toContainEqual(
      expect.objectContaining({
        path: ['stages', 0, 'prompts', 0, 'binSortOrder', 0, 'property'],
        variableId: 'a-stale-id',
        existence: 'unchecked',
      }),
    );
    expect(validateEntityAttributeReferences(protocol)).toEqual([]);
  });
});

describe('NameGeneratorRoster card, sort and search settings', () => {
  it('collects card, sort and search attributes as checked references', () => {
    const hits = collectEntityAttributeReferences(rosterStage(ROSTER_ONLY));
    const byPath = new Map(hits.map((hit) => [hit.path.join('.'), hit]));

    const settings = [
      ['stages.0.cardOptions.additionalProperties.0.variable', AGE],
      ['stages.0.sortOptions.sortableProperties.0.variable', NAME],
      ['stages.0.searchOptions.matchProperties.0', ROSTER_ONLY],
      ['stages.0.sortOptions.sortOrder.0.property', NAME],
    ] as const;
    for (const [path, variableId] of settings) {
      expect(byPath.get(path)).toMatchObject({
        variableId,
        subject: { entity: 'node', type: 'person' },
        existence: undefined,
      });
    }
  });

  it('reports a setting that names an attribute that does not exist', () => {
    const protocol = rosterStage('variableNotInRegistry');

    expect(
      validateEntityAttributeReferences(protocol).map(({ path }) => path),
    ).toEqual([['stages', 0, 'searchOptions', 'matchProperties', 0]]);
  });
});

describe('checked references are unaffected', () => {
  it('reports the stale prompt variable and only that, on a prompt whose sort key is equally stale', () => {
    // One prompt, two dangling references: a CHECKED one (the prompt's own
    // `variable`) and an UNCHECKED one (its sort key). Exercising both on the
    // same value proves `existence: 'unchecked'` is scoped to the site rather
    // than switching existence checking off wholesale — which is the failure
    // mode that would make the two tests above pass for the wrong reason.
    const protocol = withStages([
      {
        id: 's1',
        type: 'OrdinalBin',
        label: 'Bin',
        subject,
        prompts: [
          {
            id: 'p1',
            text: localized('prompt'),
            variable: 'a-stale-id',
            color: 'ord-color-seq-1',
            binSortOrder: [{ property: 'another-stale-id', direction: 'asc' }],
          },
        ],
      },
    ]);

    // Both sites are collected: usage detection is complete regardless of
    // whether the id resolves. (Fails on pre-#1392 source, where the sort key
    // was untagged.)
    expect(
      collectEntityAttributeReferences(protocol).map((hit) => ({
        path: hit.path,
        variableId: hit.variableId,
        existence: hit.existence,
      })),
    ).toEqual([
      {
        path: ['stages', 0, 'prompts', 0, 'variable'],
        variableId: 'a-stale-id',
        existence: undefined,
      },
      {
        path: ['stages', 0, 'prompts', 0, 'binSortOrder', 0, 'property'],
        variableId: 'another-stale-id',
        existence: 'unchecked',
      },
    ]);

    // Only the checked one is reported.
    const issues = validateEntityAttributeReferences(protocol);

    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(['stages', 0, 'prompts', 0, 'variable']);
  });
});
