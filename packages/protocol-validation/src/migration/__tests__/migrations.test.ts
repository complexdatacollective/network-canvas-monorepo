import { describe, expect, it } from 'vitest';

import { readableDataFiles } from '../../__tests__/dataFiles.ts';
import { parseIssues } from '../../__tests__/schemaIssues.ts';
import { withOriginalCodebookKeys } from '../../__tests__/testIds.ts';
import migrationV1toV2 from '../../schemas/2/migration.ts';
import migrationV2toV3 from '../../schemas/3/migration.ts';
import migrationV4toV5 from '../../schemas/5/migration.ts';
import migrationV6toV7 from '../../schemas/7/migration.ts';
import { V8OutputSchema } from '../../schemas/8/__tests__/v8-output-schema.ts';
import {
  CURRENT_SCHEMA_VERSION,
  VersionedProtocolSchema,
} from '../../schemas/index.ts';
import {
  MigrationResourceError,
  MigrationStepError,
  SchemaVersionDetectionError,
} from '../errors.ts';
import { MigrationChain, type ProtocolDocument } from '../index.ts';
import {
  detectSchemaVersion,
  getMigrationInfo,
  migrateProtocol,
  protocolMigrator,
} from '../migrate-protocol.ts';

describe('Protocol Migrations', () => {
  describe('detectSchemaVersion', () => {
    it('detects version 7', () => {
      const doc = { schemaVersion: 7 };
      expect(detectSchemaVersion(doc)).toBe(7);
    });

    it('detects version 8', () => {
      const doc = { schemaVersion: 8 };
      expect(detectSchemaVersion(doc)).toBe(8);
    });

    it('detects version 9', () => {
      const doc = { schemaVersion: 9 };
      expect(detectSchemaVersion(doc)).toBe(9);
    });

    it('detects versions 1 through 6', () => {
      for (const v of [1, 2, 3, 4, 5, 6]) {
        const doc = { schemaVersion: v };
        expect(detectSchemaVersion(doc)).toBe(v);
      }
    });

    it('coerces string schemaVersion for v1', () => {
      const doc = { schemaVersion: '1' };
      expect(detectSchemaVersion(doc)).toBe(1);
    });

    it('throws error for unknown versions', () => {
      const doc = { schemaVersion: 0 };
      expect(() => detectSchemaVersion(doc)).toThrow(
        SchemaVersionDetectionError,
      );
    });

    it('throws error for missing version', () => {
      const doc = {};
      expect(() => detectSchemaVersion(doc)).toThrow(
        SchemaVersionDetectionError,
      );
    });
  });

  describe('getMigrationInfo', () => {
    it('provides migration path from v7 to v8', () => {
      const info = getMigrationInfo(7, 8);
      expect(info.canMigrate).toBe(true);
      expect(info.path).toEqual([7, 8]);
      expect(info.stepsRequired).toBe(1);
    });

    it('indicates no migration needed for same version', () => {
      const info = getMigrationInfo(8, 8);
      expect(info.canMigrate).toBe(true);
      expect(info.path).toEqual([8]);
      expect(info.stepsRequired).toBe(0);
    });

    it('cannot migrate backwards', () => {
      const info = getMigrationInfo(8, 7);
      expect(info.canMigrate).toBe(false);
      expect(info.path).toEqual([]);
    });

    it('lists the columns of data files and the files that the host has as optional dependencies of the 8 to 9 step, beside the required ones', () => {
      expect(getMigrationInfo(8, 9)).toMatchObject({
        dependencies: [],
        optionalDependencies: ['dataFileColumns', 'suppliedAssetIds'],
      });
      expect(getMigrationInfo(7, 9)).toMatchObject({
        dependencies: ['name'],
        optionalDependencies: ['dataFileColumns', 'suppliedAssetIds'],
      });
      expect(getMigrationInfo(7, 8).optionalDependencies).toEqual([]);
    });
  });

  describe('optional dependencies', () => {
    type Seen = { required?: unknown; optional?: unknown };
    const chainSeeing = (seen: Seen[]) =>
      new MigrationChain()
        .register({
          from: 7,
          to: 8,
          dependencies: { required: '' },
          optionalDependencies: { optional: '' },
          migrate: (document, { required, optional }) => {
            seen.push({ required, optional });
            return { ...document, schemaVersion: 8 } as ProtocolDocument<8>;
          },
        })
        .register({
          from: 8,
          to: 9,
          dependencies: {},
          optionalDependencies: { required: '' },
          migrate: (document) => ({ ...document, schemaVersion: 9 }),
        });
    const v7 = { schemaVersion: 7 } as ProtocolDocument<7>;

    it('are given to the step when the host supplies them', () => {
      const seen: Seen[] = [];
      chainSeeing(seen).migrate(v7, 9, { required: 'r', optional: 'o' });
      expect(seen).toEqual([{ required: 'r', optional: 'o' }]);
    });

    it('do not refuse a migration when they are absent', () => {
      const seen: Seen[] = [];
      chainSeeing(seen).migrate(v7, 9, { required: 'r' });
      expect(seen).toEqual([{ required: 'r', optional: undefined }]);
    });

    it('are not listed when another step of the path requires the same name', () => {
      const chain = chainSeeing([]);
      expect(chain.getDependencies(7, 9)).toEqual(['required']);
      expect(chain.getOptionalDependencies(7, 9)).toEqual(['optional']);
      expect(chain.getOptionalDependencies(8, 9)).toEqual(['required']);
      expect(() => chain.migrate(v7, 9, { optional: 'o' })).toThrow(
        'Missing required migration dependencies: required',
      );
    });
  });

  describe('migrateProtocol', () => {
    const v7Doc = {
      schemaVersion: 7,
      description: 'Test protocol v7',
      lastModified: '2024-01-01T00:00:00.000Z',
      codebook: {},
      stages: [],
    };

    const v8Doc = {
      name: 'Test Protocol V8',
      schemaVersion: 8,
      description: 'Test protocol v8',
      lastModified: '2024-01-01T00:00:00.000Z',
      codebook: {},
      stages: [],
      experiments: undefined,
    };

    it('migrates from v7 to the current version', () => {
      const migrated = migrateProtocol(v7Doc, undefined, {
        name: 'Test Protocol',
      });
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(migrated.experiments).toEqual({});
    });

    it('preserves existing data during migration', () => {
      const migrated = migrateProtocol(v7Doc, undefined, {
        name: 'Test Protocol',
      });
      expect(migrated.description).toBe('Test protocol v7');
      expect(migrated.lastModified).toBe('2024-01-01T00:00:00.000Z');
    });

    it('throws error for unknown version', () => {
      const invalidDoc = { schemaVersion: 0 };
      expect(() => migrateProtocol(invalidDoc)).toThrow(
        SchemaVersionDetectionError,
      );
    });

    it('refuses a schema 8 protocol whose roster data file is not given, naming the stage and the file', () => {
      const document = {
        ...v8Doc,
        codebook: {
          node: {
            person: {
              name: 'Person',
              color: 'node-color-seq-1',
              variables: {},
            },
          },
        },
        assetManifest: {
          classmates: {
            id: 'classmates',
            type: 'network',
            name: 'classmates.csv',
            source: 'classmates.csv',
          },
        },
        stages: [
          {
            id: 'roster',
            type: 'NameGeneratorRoster',
            label: 'Classmates',
            subject: { entity: 'node', type: 'person' },
            dataSource: 'classmates',
            prompts: [{ id: 'p1', text: 'Who?' }],
          },
        ],
      };
      expect(() => migrateProtocol(document, 9)).toThrow(
        expect.objectContaining({
          name: 'MigrationResourceError',
          problem: {
            kind: 'missing',
            file: 'classmates.csv',
            place: { kind: 'stage', stage: 'Classmates' },
          },
        }),
      );
    });

    it('throws error when trying to downgrade', () => {
      expect(() => migrateProtocol({ ...v8Doc, schemaVersion: 8 }, 7)).toThrow(
        'Nonsensical migration path',
      );
    });
  });

  describe('ProtocolMigrator', () => {
    const v7Doc = {
      schemaVersion: 7,
      description: 'Cached test',
      codebook: {},
      stages: [],
    };

    it('caches migration results', async () => {
      const result1 = await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test1',
        dependencies: { name: 'Test Protocol' },
      });
      const result2 = await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test1',
        dependencies: { name: 'Test Protocol' },
      });

      expect(result1).toBe(result2); // Same reference means cached
    });

    it('can clear cache', async () => {
      await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test2',
        dependencies: { name: 'Test Protocol' },
      });

      protocolMigrator.clearCache('test2');

      const result = await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test2',
        dependencies: { name: 'Test Protocol' },
      });

      expect(result.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    });

    it('can clear all cache', async () => {
      await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test3',
        dependencies: { name: 'Test Protocol' },
      });
      await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test4',
        dependencies: { name: 'Test Protocol' },
      });

      protocolMigrator.clearCache();

      // Both should require new migration
      const result3 = await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test3',
        dependencies: { name: 'Test Protocol' },
      });
      const result4 = await protocolMigrator.migrate(v7Doc, {
        cacheKey: 'test4',
        dependencies: { name: 'Test Protocol' },
      });

      expect(result3.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(result4.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(result3).not.toBe(result4); // Different instances
    });
  });

  describe('MigrationChain', () => {
    it('throws error when registering duplicate migration', () => {
      const chain = new MigrationChain();
      const migration = {
        from: 7 as const,
        to: 8 as const,
        dependencies: {},
        migrate: (doc: ProtocolDocument<7>) =>
          ({
            ...doc,
            schemaVersion: 8 as const,
          }) as unknown as ProtocolDocument<8>,
      };

      chain.register(migration);
      expect(() => chain.register(migration)).toThrow(
        'Migration from version 7 already registered',
      );
    });

    // A host tells the researcher how to correct their data file, and reports
    // any other failure of a step as a defect.
    it('passes on a refusal because of a data file as it is, and wraps any other failure of a step', () => {
      const refusal = new MigrationResourceError({
        kind: 'missing',
        file: 'roster.csv',
        place: { kind: 'stage', stage: 'Roster' },
      });
      const failure = new TypeError('a defect');
      const chainThrowing = (error: Error) =>
        new MigrationChain().register({
          from: 8,
          to: 9,
          dependencies: {},
          migrate: () => {
            throw error;
          },
        });
      const v8 = { schemaVersion: 8 } as ProtocolDocument<8>;

      expect(() => chainThrowing(refusal).migrate(v8, 9, {})).toThrow(refusal);
      expect(() => chainThrowing(failure).migrate(v8, 9, {})).toThrow(
        MigrationStepError,
      );
    });

    it('returns empty path for invalid migration', () => {
      const chain = new MigrationChain();
      const path = chain.getMigrationPath(7, 8);
      expect(path).toEqual([]);
    });
  });

  describe('VersionedProtocolSchema', () => {
    it('rejects invalid schema version', () => {
      const invalidDoc = {
        schemaVersion: 10,
        description: 'Test',
        codebook: {},
        stages: [],
      };
      const result = VersionedProtocolSchema.safeParse(invalidDoc);
      expect(parseIssues(result)).toEqual([
        { path: 'schemaVersion', code: 'invalid_union' },
      ]);
    });
  });

  describe('Edge cases', () => {
    it('handles missing optional fields during migration', () => {
      const minimalV7Doc = {
        schemaVersion: 7,
        codebook: {},
        stages: [],
      };
      const migrated = migrateProtocol(minimalV7Doc, undefined, {
        name: 'Test Protocol',
      });
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(migrated.experiments).toEqual({});
    });

    it('throws error when missing required dependencies', () => {
      const v7Doc = {
        schemaVersion: 7,
        codebook: {},
        stages: [],
      };
      expect(() => migrateProtocol(v7Doc)).toThrow(
        'Missing required migration dependencies: name',
      );
    });
  });

  describe('full migration chain', () => {
    it('migrates a v1 protocol to the current version', () => {
      const v1Protocol = {
        schemaVersion: 1,
        codebook: {
          node: {
            person: {
              name: 'Person',
              color: 'node-color-seq-1',
              variables: {
                name: { name: 'name', type: 'text' },
              },
            },
          },
          edge: {},
          ego: {},
        },
        stages: [],
      };

      const migrated = migrateProtocol(v1Protocol, undefined, {
        name: 'Test Protocol',
      });
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(migrated.experiments).toEqual({});
      expect(migrated.name).toBe('Test Protocol');
    });

    it('migrates a v3 protocol with dirty names to the current version', () => {
      const v3Protocol = {
        schemaVersion: 3,
        codebook: {
          node: {
            person: {
              name: 'My Type',
              color: 'node-color-seq-1',
              variables: {
                var1: { name: ' first\tname ', type: 'text' },
                var2: { name: '名前', type: 'text' },
              },
            },
          },
          edge: {},
          ego: {},
        },
        stages: [],
      };

      const migrated = withOriginalCodebookKeys(
        migrateProtocol(v3Protocol, undefined, { name: 'Test Protocol' }),
        v3Protocol,
      );
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      const person = migrated.codebook.node?.person;
      expect(person?.name).toBe('My Type');
      expect(person?.variables?.var1?.name).toBe('first name');
      expect(person?.variables?.var2?.name).toBe('名前');
    });

    it('holds a v3 protocol migrated to schema 8 to the older name rule', () => {
      const v3Protocol = {
        schemaVersion: 3,
        codebook: {
          node: {
            person: {
              name: 'My Type',
              color: 'node-color-seq-1',
              variables: {
                var1: { name: 'First name', type: 'text' },
                var2: { name: '名前', type: 'text' },
                var3: {
                  name: 'closeness',
                  type: 'categorical',
                  options: [
                    { label: 'Close friend', value: 'close friend' },
                    { label: 'Colleague', value: 'colleague' },
                  ],
                },
              },
            },
          },
          edge: {},
          ego: {},
        },
        stages: [],
      };

      const migrated = migrateProtocol(v3Protocol, 8, {
        name: 'Test Protocol',
      });
      expect(migrated.schemaVersion).toBe(8);
      const person = V8OutputSchema.parse(migrated).codebook.node?.person;
      expect(person?.name).toBe('My_Type');
      expect(person?.variables?.var1?.name).toBe('First_name');
      expect(person?.variables?.var2?.name).toBe('var2');
      const closeness = person?.variables?.var3;
      expect(
        closeness && 'options' in closeness ? closeness.options : undefined,
      ).toEqual([
        // The 8 to 9 migration (which `V8OutputSchema` runs) derives each
        // option's id from its variable's place and its value, so the ids
        // are the same each time.
        {
          id: '3b91bba6-5f30-5f16-8a98-e1f8007adf21',
          label: { en: 'Close friend' },
          value: 'close_friend',
        },
        {
          id: '4a5a8b7b-bdfe-5931-8cb7-0baba2130383',
          label: { en: 'Colleague' },
          value: 'colleague',
        },
      ]);
    });

    it('migrates a v5 protocol with old NameGenerator types to the current version', () => {
      const v5Protocol = {
        schemaVersion: 5,
        codebook: {
          node: {
            person: {
              name: 'Person',
              color: 'node-color-seq-1',
              variables: {
                name: { name: 'name', type: 'text' },
              },
            },
          },
          edge: {},
          ego: {},
        },
        assetManifest: {
          rosterData: {
            id: 'rosterData',
            type: 'network',
            name: 'roster.csv',
            source: 'roster.csv',
          },
        },
        stages: [
          {
            id: 'stage1',
            type: 'NameGeneratorAutoComplete',
            label: 'Test',
            subject: { entity: 'node', type: 'person' },
            prompts: [{ id: 'p1', text: 'Test' }],
            panels: [],
            dataSource: 'rosterData',
          },
        ],
      };

      const migrated = migrateProtocol(v5Protocol, undefined, {
        name: 'Test Protocol',
        ...readableDataFiles(v5Protocol),
      });
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      // NameGeneratorAutoComplete should have been converted to NameGeneratorRoster by v5→v6
      const stage = migrated.stages[0];
      expect(stage).toBeDefined();
      if (stage) {
        expect(stage.type).toBe('NameGeneratorRoster');
      }
    });

    it('reports correct migration path from v1 to v8', () => {
      const info = getMigrationInfo(1, 8);
      expect(info.canMigrate).toBe(true);
      expect(info.path).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(info.stepsRequired).toBe(7);
    });

    it('reports migration notes for all steps that have them', () => {
      const info = getMigrationInfo(1, 8);
      expect(info.notes.length).toBeGreaterThan(0);
      const versionsWithNotes = info.notes.map((n) => n.version);
      expect(versionsWithNotes).toContain(4);
      expect(versionsWithNotes).toContain(6);
      expect(versionsWithNotes).toContain(8);
    });

    it('migrates a v1 protocol with string schemaVersion to the current version', () => {
      const v1Protocol = {
        schemaVersion: '1',
        codebook: {
          node: {},
          edge: {},
          ego: {},
        },
        stages: [],
      };

      const migrated = migrateProtocol(v1Protocol, undefined, {
        name: 'Test Protocol',
      });
      expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    });
  });

  describe('no-op migrations', () => {
    it('v1→v2: bumps version', () => {
      const result = migrationV1toV2.migrate(
        { schemaVersion: 1 as const } as ProtocolDocument<1>,
        {},
      );
      expect(result.schemaVersion).toBe(2);
    });

    it('v2→v3: bumps version', () => {
      const result = migrationV2toV3.migrate(
        { schemaVersion: 2 as const } as ProtocolDocument<2>,
        {},
      );
      expect(result.schemaVersion).toBe(3);
    });

    it('v4→v5: bumps version', () => {
      const result = migrationV4toV5.migrate(
        { schemaVersion: 4 as const } as ProtocolDocument<4>,
        {},
      );
      expect(result.schemaVersion).toBe(5);
    });

    it('v6→v7: bumps version', () => {
      const result = migrationV6toV7.migrate(
        { schemaVersion: 6 as const } as ProtocolDocument<6>,
        {},
      );
      expect(result.schemaVersion).toBe(7);
    });
  });
});
