import { describe, expect, it } from 'vitest';

import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { stageSortRulesOf } from '../sort-sites.ts';
import { completeProtocol } from './complete-localized-protocol.ts';
import { asSchema8Protocol } from './schema-8-protocol.ts';

type Fields = Record<string, unknown>;

const recordsIn = (value: unknown): Fields[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const stagesOf = (protocol: unknown, type: string) =>
  recordsIn(valueAtPath(protocol, ['stages'])).filter(
    (stage) => stage.type === type,
  );

const stageOf = (protocol: unknown, type: string): Fields => {
  const [stage] = stagesOf(protocol, type);
  if (stage === undefined) throw new Error(`No ${type} stage`);
  return stage;
};

/** The complete schema 8 protocol, with `change` made to its `type` stage. */
const schema8 = (type: string, change: (stage: Fields) => void) => {
  const document = asSchema8Protocol(completeProtocol());
  change(stageOf(document, type));
  return document;
};

const migrate = (document: unknown) =>
  migrateProtocol(document, 9, readableDataFiles(document));

/** Sorts by the existing order in both directions. */
const RULES = [
  { property: '*', direction: 'desc' },
  { property: '*', direction: 'asc' },
];

const inPrompts = (key: string) => (stage: Fields) => {
  for (const prompt of recordsIn(stage.prompts)) {
    prompt[key] = structuredClone(RULES);
  }
};

describe('sort rules by the existing order, in the 8 to 9 migration', () => {
  it.each([
    ['Sociogram', 'sortOrder', inPrompts('sortOrder')],
    ['OrdinalBin', 'bucketSortOrder', inPrompts('bucketSortOrder')],
    ['OrdinalBin', 'binSortOrder', inPrompts('binSortOrder')],
    ['CategoricalBin', 'bucketSortOrder', inPrompts('bucketSortOrder')],
    ['CategoricalBin', 'binSortOrder', inPrompts('binSortOrder')],
    ['OneToManyDyadCensus', 'bucketSortOrder', inPrompts('bucketSortOrder')],
    ['OneToManyDyadCensus', 'binSortOrder', inPrompts('binSortOrder')],
    [
      'NameGeneratorRoster',
      'sortOrder',
      (stage: Fields) => {
        stage.sortOptions = { sortOrder: structuredClone(RULES) };
      },
    ],
  ])(
    'each become a rule by the contextual attribute on a %s, in %s',
    (type, key, change) => {
      // `migrateProtocol` refuses a result that does not validate.
      const stage = stageOf(migrate(schema8(type, change)), type);
      const lists = stageSortRulesOf(stage).filter(
        ({ path }) => path.at(-1) === key,
      );
      expect(lists.length).toBeGreaterThan(0);
      for (const { rules } of lists) {
        expect(rules).toEqual(
          RULES.map(({ direction }) => ({
            id: expect.any(String),
            contextual: 'existingOrder',
            direction,
          })),
        );
      }
      expect(stage).not.toHaveProperty('functions');
    },
  );

  it('do not keep a key that a schema 8 stage happened to have', () => {
    const document = schema8('OrdinalBin', (stage) => {
      inPrompts('binSortOrder')(stage);
      stage.functions = { other: 'a value' };
    });
    stageOf(document, 'Information').functions = 'a value';

    const migrated = migrate(document);
    expect(ProtocolSchemaV9.safeParse(migrated).success).toBe(true);
    for (const type of ['OrdinalBin', 'Information']) {
      expect(stageOf(migrated, type)).not.toHaveProperty('functions');
    }
  });
});
