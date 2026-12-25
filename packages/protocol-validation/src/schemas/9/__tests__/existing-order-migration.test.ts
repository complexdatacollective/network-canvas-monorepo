import { describe, expect, it } from 'vitest';

import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { testId } from '../../../__tests__/testIds.ts';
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
    'each become a use of the function on a %s, in %s',
    (type, key, change) => {
      // `migrateProtocol` refuses a result that does not validate.
      const migrated = migrate(schema8(type, change));
      const stage = stageOf(migrated, type);
      const functions = isRecord(stage.functions) ? stage.functions : {};
      const lists = stageSortRulesOf(stage).filter(
        ({ path }) => path.at(-1) === key,
      );
      expect(lists.length).toBeGreaterThan(0);

      const named: unknown[] = [];
      for (const { rules } of lists) {
        expect(rules).toHaveLength(2);
        rules.forEach((rule, index) => {
          if (!isRecord(rule)) throw new Error('A rule is not a record');
          named.push(rule.function);
          expect(rule).toEqual({
            id: expect.any(String),
            function: expect.any(String),
            direction: RULES[index]?.direction,
          });
          expect(functions[String(rule.function)]).toEqual({
            function: 'existingOrder',
            about: 'node',
          });
        });
      }
      // Each rule has a use of its own, and there is no other.
      expect(new Set(named)).toEqual(new Set(Object.keys(functions)));
      expect(new Set(named).size).toBe(named.length);
    },
  );

  it('give each part of a Sociogram that is split only the functions of its own rules', () => {
    const document = schema8('Sociogram', (stage) => {
      const [first] = recordsIn(stage.prompts);
      const promptOn = (id: string, layoutVariable: string) => ({
        ...structuredClone(first),
        id: testId(id),
        layout: { layoutVariable },
        sortOrder: structuredClone(RULES.slice(0, 1)),
      });
      stage.prompts = [
        promptOn('one', 'layoutPosition'),
        promptOn('two', 'elsewhere'),
      ];
    });
    const variables = valueAtPath(document, [
      'codebook',
      'node',
      'person',
      'variables',
    ]);
    if (!isRecord(variables)) throw new Error('No variables');
    variables.elsewhere = { name: 'elsewhere', type: 'layout' };

    const parts = stagesOf(migrate(document), 'Sociogram');
    expect(parts).toHaveLength(2);
    for (const part of parts) {
      const named = stageSortRulesOf(part).flatMap(({ rules }) =>
        recordsIn(rules).map((rule) => rule.function),
      );
      expect(named).toHaveLength(1);
      expect(
        Object.keys(isRecord(part.functions) ? part.functions : {}),
      ).toEqual(named);
    }
  });

  it('do not mix with a key that a schema 8 stage happened to have', () => {
    const stray = testId('stray');
    const document = schema8('OrdinalBin', (stage) => {
      inPrompts('binSortOrder')(stage);
      stage.functions = { [stray]: { function: 'today' }, other: 'a value' };
    });
    stageOf(document, 'Information').functions = 'a value';

    const migrated = migrate(document);
    expect(ProtocolSchemaV9.safeParse(migrated).success).toBe(true);
    const functions = stageOf(migrated, 'OrdinalBin').functions;
    expect(
      Object.values(isRecord(functions) ? functions : {}).map((use) =>
        isRecord(use) ? use.function : undefined,
      ),
    ).toEqual(
      Object.keys(isRecord(functions) ? functions : {}).map(
        () => 'existingOrder',
      ),
    );
    expect(functions).not.toHaveProperty(stray);
    expect(stageOf(migrated, 'Information')).not.toHaveProperty('functions');
  });

  it('leave a stage that has none without functions', () => {
    const migrated = migrate(schema8('OrdinalBin', () => undefined));
    expect(stageOf(migrated, 'OrdinalBin')).not.toHaveProperty('functions');
  });
});
